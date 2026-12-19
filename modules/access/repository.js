export class AccountRepository {
  constructor(pool){this.pool=pool}
  async list() {
    const r=await this.pool.query('SELECT name,password_hash FROM farm.account_credentials')
    return r.rows
  }
  async savePassword(name,passwordHash,actor=name) {
    await this.pool.query(
      `WITH saved AS (
        INSERT INTO farm.account_credentials(name,password_hash,updated_at)
        VALUES($1,$2,now())
        ON CONFLICT(name) DO UPDATE SET password_hash=EXCLUDED.password_hash,updated_at=now()
        RETURNING name
      )
      INSERT INTO farm.audit(actor,printer,action,result,source)
      SELECT $3,NULL,'CHANGE_PASSWORD','OK','Dashboard' FROM saved`,
      [name,passwordHash,actor])
  }
}
