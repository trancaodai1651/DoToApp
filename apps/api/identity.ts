import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { audit, transaction, type Database } from './db.js';
import { RuleError } from './fault.js';
import { role, type Role } from '../../packages/contracts/index.js';

const derive: (secret:string,salt:string,length:number)=>Promise<Buffer> = promisify(scrypt);
const loginName = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._@-]{1,79}$/);
export const credentials = z.object({ login: loginName, password: z.string().min(1).max(256) }).strict();
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const lifetimeSeconds = 12 * 3600;

export type SessionClient = 'web' | 'desktop';

export type User = { login: string; role: Role };

export const passwordChange=z.object({
  current:z.string().min(1).max(256),
  password:z.string().min(14).max(256),
}).strict().refine(value=>value.password!==value.current,'Mật khẩu mới phải khác mật khẩu hiện tại.');

export async function setAccount(pool: Database, login: unknown, password: unknown, access: unknown) {
  const account = loginName.parse(login);
  const secret = z.string().min(14).max(256).parse(password);
  const permission = role.parse(access);
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(secret, salt, 64)).toString('hex');
  await transaction(pool, async client => {
    await client.query(`INSERT INTO accounts(login,password_hash,role) VALUES ($1,$2,$3)
      ON CONFLICT (login) DO UPDATE SET password_hash=EXCLUDED.password_hash,role=EXCLUDED.role,active=true`,
    [account, salt + ':' + hash, permission]);
    await client.query('DELETE FROM sessions WHERE login=$1', [account]);
    await audit(client, 'local-account-cli', 'ACCOUNT_SET', account, { role: permission });
  });
}

export class Identity {
  constructor(private readonly pool: Database) {}

  async login(input: z.infer<typeof credentials>, source: string, channel: SessionClient = 'web') {
    await transaction(this.pool, async client => {
      // Fixed ordering prevents lock inversions across simultaneous login attempts.
      for (const [bucket, limit] of [['ip:' + digest(source), 80], ['login:' + digest(input.login), 12]] as const) {
        const { rows } = await client.query<{ attempts: number }>(`
          INSERT INTO login_limits(bucket,attempts,window_at) VALUES ($1,1,now())
          ON CONFLICT (bucket) DO UPDATE SET
            attempts=CASE WHEN login_limits.window_at < now()-interval '15 minutes' THEN 1 ELSE login_limits.attempts+1 END,
            window_at=CASE WHEN login_limits.window_at < now()-interval '15 minutes' THEN now() ELSE login_limits.window_at END
          RETURNING attempts`, [bucket]);
        if (rows[0]!.attempts > limit) throw new RuleError('Vượt giới hạn đăng nhập. Thử lại sau.', 429);
      }
    });
    const { rows } = await this.pool.query<User & { password_hash: string }>(
      'SELECT login,role,password_hash FROM accounts WHERE login=$1 AND active', [input.login]);
    const account = rows[0];
    const [salt, expected] = (account?.password_hash ?? '00000000000000000000000000000000:' + '0'.repeat(128)).split(':');
    const actual = await derive(input.password, salt!, 64);
    if (!timingSafeEqual(actual, Buffer.from(expected!, 'hex')) || !account)
      throw new RuleError('Thông tin đăng nhập không hợp lệ.', 401);
    const token = randomBytes(32).toString('base64url');
    await transaction(this.pool, async client => {
      const session = await client.query(`WITH account AS MATERIALIZED (
        SELECT login FROM accounts WHERE login=$2 AND active AND password_hash=$4 FOR SHARE
      ) INSERT INTO sessions(token_hash,login,expires_at,client)
        SELECT $1,login,now()+make_interval(secs=>$3),$5 FROM account`,
      [digest(token), account.login, lifetimeSeconds, account.password_hash, channel]);
      if (!session.rowCount) throw new RuleError('Phiên không còn hợp lệ.', 401);
      await client.query('DELETE FROM login_limits WHERE bucket=$1', ['login:' + digest(input.login)]);
      await audit(client, account.login, 'LOGIN', account.login);
    });
    return { token, lifetimeSeconds, user: { login: account.login, role: account.role } };
  }

  async user(token: string | undefined, allowed: Role[] = ['ADMIN','OPERATOR','VIEWER'], channel?: SessionClient): Promise<User> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new RuleError('Bạn cần đăng nhập.', 401);
    const { rows } = await this.pool.query<User>(`SELECT a.login,a.role FROM sessions s JOIN accounts a USING(login)
      WHERE s.token_hash=$1 AND s.expires_at>now() AND a.active AND ($2::text IS NULL OR s.client=$2)`, [digest(token),channel??null]);
    const user = rows[0];
    if (!user) throw new RuleError('Phiên đã hết hạn.', 401);
    if (!allowed.includes(user.role)) throw new RuleError('Tài khoản thiếu quyền.', 403);
    return user;
  }

  async logout(token: string, actor: string) {
    await transaction(this.pool, async client => {
      await client.query('DELETE FROM sessions WHERE token_hash=$1', [digest(token)]);
      await audit(client, actor, 'LOGOUT', actor);
    });
  }

  async changePassword(user:User,input:z.infer<typeof passwordChange>) {
    const key='password:'+digest(user.login);
    const {rows:[limit]}=await this.pool.query<{attempts:number}>(`
      INSERT INTO login_limits(bucket,attempts,window_at) VALUES($1,1,now())
      ON CONFLICT(bucket) DO UPDATE SET
        attempts=CASE WHEN login_limits.window_at<now()-interval '15 minutes' THEN 1 ELSE login_limits.attempts+1 END,
        window_at=CASE WHEN login_limits.window_at<now()-interval '15 minutes' THEN now() ELSE login_limits.window_at END
      RETURNING attempts`,[key]);
    if (!limit||limit.attempts>8) throw new RuleError('Vượt giới hạn xác thực lại. Thử lại sau.',429);
    const {rows:[account]}=await this.pool.query<{password_hash:string}>(
      'SELECT password_hash FROM accounts WHERE login=$1 AND active',[user.login]);
    if (!account) throw new RuleError('Tài khoản không hoạt động.',401);
    const [salt,expected]=account.password_hash.split(':');
    const actual=await derive(input.current,salt!,64);
    if (!timingSafeEqual(actual,Buffer.from(expected!,'hex'))) throw new RuleError('Mật khẩu hiện tại chưa đúng.',403);
    const freshSalt=randomBytes(16).toString('hex');
    const hash=(await derive(input.password,freshSalt,64)).toString('hex');
    await transaction(this.pool,async client=>{
      const update=await client.query(`UPDATE accounts SET password_hash=$1
        WHERE login=$2 AND active AND password_hash=$3`,[freshSalt+':'+hash,user.login,account.password_hash]);
      if (!update.rowCount) throw new RuleError('Phiên đăng nhập đã thay đổi.',409);
      await client.query('DELETE FROM sessions WHERE login=$1',[user.login]);
      await client.query('DELETE FROM login_limits WHERE bucket=$1',[key]);
      await audit(client,user.login,'PASSWORD_CHANGED',user.login);
    });
  }
}
