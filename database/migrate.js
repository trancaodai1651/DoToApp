import pg from 'pg'
import {readFileSync} from 'node:fs'
if(!process.env.DATABASE_URL) throw Error('DATABASE_URL required')
const client=new pg.Client({connectionString:process.env.DATABASE_URL})
await client.connect()
try {
  for(const file of ['001.sql','002.sql','003.sql','004.sql','005.sql','006.sql','007.sql','008.sql','009.sql'])await client.query(readFileSync(new URL(file,import.meta.url),'utf8'))
}
finally {await client.end()}
