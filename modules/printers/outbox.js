import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
export class Outbox {
  constructor(path){
    const db=this.db=new DatabaseSync(path)
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS pending(seq INTEGER PRIMARY KEY, uuid TEXT UNIQUE, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS current(id TEXT PRIMARY KEY, payload TEXT NOT NULL)')
    this.write=db.prepare('INSERT INTO pending(uuid,payload) VALUES(?,?)')
    this.upsert=db.prepare('INSERT OR REPLACE INTO current(id,payload) VALUES(?,?)')
    this.drop=db.prepare('DELETE FROM pending WHERE uuid=?')
    this.size=db.prepare('SELECT COUNT(*) AS n FROM pending')
    this.read=db.prepare('SELECT uuid,payload FROM pending ORDER BY seq LIMIT 100')
  }
  transaction(fn){
    this.db.exec('BEGIN IMMEDIATE')
    try{fn();this.db.exec('COMMIT')}catch(e){this.db.exec('ROLLBACK');throw e}
  }
  add(point){
    const payload=JSON.stringify(point)
    this.transaction(()=>{this.write.run(randomUUID(),payload);this.upsert.run(point.id,payload)})
  }
  count(){return this.size.get().n}
  batch(){return this.read.all().map(r=>({uuid:r.uuid,point:JSON.parse(r.payload)}))}
  ack(ids){this.transaction(()=>{for(const id of ids)this.drop.run(id)})}
  close(){this.db.close()}
}
