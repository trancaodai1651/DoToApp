import {loadConfig} from '../packages/config.js'
const edge=process.argv[2]==='edge'
const cfg=loadConfig(edge)
const url=new URL('/screen-status',edge?cfg.central:'http://127.0.0.1:8771')
const response=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+cfg.key},
  redirect:'error',signal:AbortSignal.timeout(5000)})
if(!response.ok)throw Error('Screen status unavailable')
const {at,printers}=await response.json()
if(!Number.isFinite(at)||!Array.isArray(printers))throw Error('Invalid status')
// The authenticated route builds the display-only projection in screenSnapshot.
process.stdout.write(JSON.stringify({at,printers}))
