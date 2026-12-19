import pg from 'pg'
import {readFileSync} from 'node:fs'
if(!process.env.DATABASE_URL) throw Error('DATABASE_URL required')
const client=new pg.Client({connectionString:process.env.DATABASE_URL})
await client.connect()
try {await client.query(readFileSync(new URL('./001.sql',import.meta.url),'utf8'))}
finally {await client.end()}
