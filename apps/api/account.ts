import { readFileSync } from 'node:fs';
import { database } from './db.js';
import { setAccount } from './identity.js';

const [login, permission] = process.argv.slice(2);
const password = process.env.DOTO_ACCOUNT_PASSWORD ?? (process.stdin.isTTY ? undefined : readFileSync(0, 'utf8').trimEnd());
if (!login || !password || !permission) {
  console.error('Cách dùng: pnpm account <tài khoản> <ADMIN|OPERATOR|VIEWER>. Truyền mật khẩu qua stdin hoặc DOTO_ACCOUNT_PASSWORD.');
  process.exit(1);
}
const pool = database();
try {
  await setAccount(pool, login, password, permission);
  console.log('Tài khoản đã cập nhật và các phiên cũ đã bị thu hồi.');
} finally {
  await pool.end();
}
