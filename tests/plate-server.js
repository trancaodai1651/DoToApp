import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const paths=['tests/plate.html','tests/simulator.js','modules/printers/model.js','modules/printers/objects.js']
const assets=new Map(paths.map(path=>['/'+path,readFileSync(new URL('../'+path,import.meta.url))]))
createServer((req,res)=>{
  if(req.method!=='GET'||!assets.has(req.url)){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'text/javascript':'text/html; charset=utf-8','X-Frame-Options':'DENY'})
  res.end(assets.get(req.url))
}).listen(19772,'127.0.0.1',()=>console.log('http://127.0.0.1:19772/tests/plate.html'))
