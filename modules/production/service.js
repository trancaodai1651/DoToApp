import {quantity,sku,cost} from './model.js'
export class Production {
  constructor(pool){this.pool=pool}
  async summary(){
    const read=async sql=>(await this.pool.query(sql)).rows
    return {
      spools:await read('SELECT *,remaining_g<=low_g AS low FROM farm.spools ORDER BY sku'),
      products:await read(`SELECT sku,sum(good) AS good,sum(failed) AS failed,sum(skipped) AS skipped,
        sum(skipped+failed) AS replace,sum(cost) AS total,round(sum(cost)/nullif(sum(good),0)) AS unit,
        coalesce(sum(good) FILTER (WHERE (created AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date),0) AS today
        FROM farm.batches GROUP BY sku ORDER BY sku`),
      tasks:await read("SELECT id,printer,task,to_char(due,'YYYY-MM-DD') AS due FROM farm.maintenance WHERE finished IS NULL ORDER BY due")}
  }
  async record(user,b) {
    const db=await this.pool.connect()
    try {
      await db.query('BEGIN')
      let result={ok:true}
      if(b.kind==='spool'){
        if(!quantity(b.grams)||quantity(b.low)>b.grams)throw Error('SPOOL_WEIGHT')
        await db.query('INSERT INTO farm.spools(sku,material,initial_g,remaining_g,price,low_g) VALUES($1,$2,$3,$3,$4,$5)',[sku(b.sku),sku(b.material),b.grams,quantity(b.price,1000000000),b.low])
      }else if(b.kind==='batch'){
        const spool=(await db.query('SELECT * FROM farm.spools WHERE sku=$1 FOR UPDATE',[sku(b.spool)])).rows[0]
        if(!spool) throw Error('NO_SPOOL')
        result=cost(b,spool)
        const details=Object.fromEntries(['electricity','depreciation','labor','parts','packaging','rejects'].map(k=>[k,b[k]??0]))
        await db.query('INSERT INTO farm.batches(id,sku,spool,grams,good,failed,skipped,cost,details) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [b.id,sku(b.sku),b.spool,b.grams,b.good,b.failed,b.skipped,result.total,details])
        await db.query('UPDATE farm.spools SET remaining_g=$1 WHERE sku=$2',[result.remaining,b.spool])
      }else if(b.kind==='schedule'){
        if(typeof b.task!=='string'||!b.task.trim()||b.task.length>140||!/^\d{4}-\d{2}-\d{2}$/.test(b.due))throw Error('BAD_TASK')
        await db.query('INSERT INTO farm.maintenance(id,printer,task,due) VALUES($1,$2,$3,$4)',[b.id,b.printer,b.task,b.due])
      }else if(b.kind==='finish'){
        const r=await db.query('UPDATE farm.maintenance SET finished=now(),expense=$1 WHERE id=$2 AND finished IS NULL',[quantity(b.expense,1000000000),b.id])
        if(!r.rowCount)throw Error('NO_PENDING_TASK')
      }else throw Error('UNKNOWN_OPERATION')
      await db.query("INSERT INTO farm.audit(actor,action,result,source,job) VALUES($1,$2,'OK','Dashboard',$3)",[user.name,b.kind,b.kind==='spool'?b.sku:b.id])
      await db.query('COMMIT')
      return result
    }catch(e){await db.query('ROLLBACK');throw e}
    finally{db.release()}
  }
}
