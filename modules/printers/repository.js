export class PrinterRepository {
  constructor(pool){this.pool=pool}
  async register(devices) {
    for(const d of devices) await this.pool.query(
      'INSERT INTO farm.printers(id,name,model,group_name) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [d.id,d.name,d.model,d.group||''])
  }
  async enrolled() {
    const r=await this.pool.query(
      'SELECT id,name,model,group_name AS "group",camera_enabled AS camera,lan_config_enc FROM farm.printers WHERE dashboard_managed AND enabled')
    return r.rows
  }
  async enroll(d,actor) {
    const r=await this.pool.query(
      `WITH added AS (
        INSERT INTO farm.printers(id,name,model,group_name,enabled,dashboard_managed,camera_enabled,lan_config_enc)
        VALUES($1,$2,$3,$4,true,true,$5,NULL)
        ON CONFLICT(id) DO UPDATE
          SET name=EXCLUDED.name,model=EXCLUDED.model,group_name=EXCLUDED.group_name,enabled=true,camera_enabled=EXCLUDED.camera_enabled,lan_config_enc=NULL
          WHERE farm.printers.dashboard_managed AND NOT farm.printers.enabled
        RETURNING id,name,model,group_name AS "group",camera_enabled AS camera,lan_config_enc
      ), logged AS (
        INSERT INTO farm.audit(actor,printer,action,result,source)
        SELECT $6,id,'ENROLL_PRINTER','OK','Dashboard' FROM added
      )
      SELECT id,name,model,"group",camera,lan_config_enc FROM added`,
      [d.id,d.name,d.model,d.group,d.camera,actor])
    if(r.rowCount===1)return r.rows[0]
    const existing=await this.pool.query(
      'SELECT id,name,model,group_name AS "group",camera_enabled AS camera,lan_config_enc FROM farm.printers WHERE id=$1 AND dashboard_managed AND enabled',
      [d.id])
    return existing.rows[0]
  }
  async create(d,actor) {
    const r=await this.pool.query(
      `WITH saved AS (
        INSERT INTO farm.printers(id,name,model,group_name,enabled,dashboard_managed,camera_enabled,lan_config_enc)
        VALUES($1,$2,$3,$4,true,true,$5,$6)
        ON CONFLICT(id) DO UPDATE
          SET name=EXCLUDED.name,model=EXCLUDED.model,group_name=EXCLUDED.group_name,enabled=true,camera_enabled=EXCLUDED.camera_enabled,lan_config_enc=EXCLUDED.lan_config_enc
          WHERE farm.printers.dashboard_managed AND NOT farm.printers.enabled
        RETURNING id,name,model,group_name AS "group",camera_enabled AS camera,lan_config_enc
      ), logged AS (
        INSERT INTO farm.audit(actor,printer,action,result,source)
        SELECT $7,id,'CREATE_PRINTER','OK','Dashboard' FROM saved
      )
      SELECT id,name,model,"group",camera,lan_config_enc FROM saved`,
      [d.id,d.name,d.model,d.group,d.camera,d.lan_config_enc||null,actor])
    return r.rows[0]
  }
  async update(d,actor) {
    const r=await this.pool.query(
      `WITH updated AS (
        UPDATE farm.printers
        SET name=$2,group_name=$3,camera_enabled=$4,lan_config_enc=$5
        WHERE id=$1 AND dashboard_managed AND enabled
        RETURNING id,name,model,group_name AS "group",camera_enabled AS camera,lan_config_enc
      ), logged AS (
        INSERT INTO farm.audit(actor,printer,action,result,source)
        SELECT $6,id,'UPDATE_PRINTER','OK','Dashboard' FROM updated
      )
      SELECT id,name,model,"group",camera,lan_config_enc FROM updated`,
      [d.id,d.name,d.group,d.camera,d.lan_config_enc??null,actor])
    return r.rows[0]
  }
  async remove(id,actor) {
    const r=await this.pool.query(
      `WITH archived AS (
        UPDATE farm.printers
        SET enabled=false
        WHERE id=$1 AND dashboard_managed AND enabled
        RETURNING id
      ), revoked AS (
        DELETE FROM farm.orca_hosts WHERE printer IN (SELECT id FROM archived)
      ), logged AS (
        INSERT INTO farm.audit(actor,printer,action,result,source)
        SELECT $2,id,'REMOVE_PRINTER','OK','Dashboard' FROM archived
      )
      SELECT id FROM archived`,
      [id,actor])
    return r.rowCount===1
  }
  async isArchived(id) {
    const {rowCount}=await this.pool.query('SELECT 1 FROM farm.printers WHERE id=$1 AND dashboard_managed AND NOT enabled',[id])
    return rowCount===1
  }
  async save(id,p) {
    const r=await this.pool.query(
      'INSERT INTO farm.events(event_id,printer,observed,payload) VALUES($1,$2,to_timestamp($3::double precision/1000),$4) ON CONFLICT(event_id) DO NOTHING',
      [id,p.id,p.at,p])
    return r.rowCount===1
  }
  async latestForPrinters(ids) {
    const {rows}=await this.pool.query(
      'SELECT event.payload FROM unnest($1::text[]) AS p(id) CROSS JOIN LATERAL '+
      '(SELECT payload FROM farm.events WHERE printer=p.id ORDER BY observed DESC,seq DESC LIMIT 1) AS event',
      [ids])
    return rows.map(row=>row.payload)
  }
  async latest(id,limit=1) {
    const r=await this.pool.query('SELECT payload FROM farm.events WHERE printer=$1 ORDER BY observed DESC,seq DESC LIMIT $2',[id,limit])
    return r.rows.map(x=>x.payload)
  }
  async screenPrintEvents(since,limit) {
    const {rows}=await this.pool.query(
      "SELECT seq,printer,observed,payload->>'state' AS state,payload->>'job' AS job "+
      "FROM farm.events WHERE seq>$1 ORDER BY seq LIMIT $2",[since,limit])
    return rows
  }
  audit(actor,printer,job,action,before,after,result,source='Dashboard'){
    return this.pool.query('INSERT INTO farm.audit(actor,printer,job,action,previous,following,result,source) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [actor,printer,job,action,before,after,result,source])
  }
}
