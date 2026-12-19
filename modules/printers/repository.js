export class PrinterRepository {
  constructor(pool){this.pool=pool}
  async register(devices) {
    for(const d of devices) await this.pool.query(
      'INSERT INTO farm.printers(id,name,model,group_name) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [d.id,d.name,d.model,d.group||''])
  }
  async enrolled() {
    const r=await this.pool.query(
      'SELECT id,name,model,group_name AS "group",camera_enabled AS camera FROM farm.printers WHERE dashboard_managed AND enabled')
    return r.rows
  }
  async enroll(d,actor) {
    const r=await this.pool.query(
      `WITH added AS (
        INSERT INTO farm.printers(id,name,model,group_name,dashboard_managed,camera_enabled)
        VALUES($1,$2,$3,$4,true,$5) ON CONFLICT DO NOTHING RETURNING id
      )
      INSERT INTO farm.audit(actor,printer,action,result,source)
      SELECT $6,id,'ENROLL_PRINTER','OK','Dashboard' FROM added`,
      [d.id,d.name,d.model,d.group,d.camera,actor])
    if(r.rowCount===1)return d
    const existing=await this.pool.query(
      'SELECT id,name,model,group_name AS "group",camera_enabled AS camera FROM farm.printers WHERE id=$1 AND dashboard_managed AND enabled',
      [d.id])
    return existing.rows[0]
  }
  async save(id,p) {
    const r=await this.pool.query(
      'INSERT INTO farm.events(event_id,printer,observed,payload) VALUES($1,$2,to_timestamp($3::double precision/1000),$4) ON CONFLICT(event_id) DO NOTHING',
      [id,p.id,p.at,p])
    return r.rowCount===1
  }
  async latest(id,limit=1) {
    const r=await this.pool.query('SELECT payload FROM farm.events WHERE printer=$1 ORDER BY observed DESC,seq DESC LIMIT $2',[id,limit])
    return r.rows.map(x=>x.payload)
  }
  audit(actor,printer,job,action,before,after,result,source='Dashboard'){
    return this.pool.query('INSERT INTO farm.audit(actor,printer,job,action,previous,following,result,source) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [actor,printer,job,action,before,after,result,source])
  }
}
