// Isolated HTTP/MJPEG fixture. No upstream requests and no control API.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const frame=readFileSync('/fixture.jpg')
let streams=0,unexpected=0,polls=0
createServer(async(req,res)=>{
  if(req.url==='/metrics'&&req.method==='GET')return res.end(JSON.stringify({streams,unexpected,polls}))
  if(req.method!=='POST'||!['/detail','/gcodeList'].includes(req.url)){unexpected++;res.writeHead(404);return res.end()}
  let data=''
  for await(const b of req)data+=b
  const body=JSON.parse(data)
  if(body.serialNumber!=='LABFIXTURE'||body.checkCode!==process.env.LAB_CODE){res.writeHead(403);return res.end()}
  res.setHeader('Content-Type','application/json')
  if(req.url==='/gcodeList'){
    return res.end(JSON.stringify({code:0,gcodeListDetail:[
      {gcodeFileName:'other.gcode',totalFilamentWeight:15},
      {gcodeFileName:'fixture.gcode',totalFilamentWeight:90.5}
    ]}))
  }
  polls++
  res.end(JSON.stringify({code:0,detail:{serialNumber:'LABFIXTURE',status:'printing',printProgress:0.32,
    printFileName:'fixture.gcode',estimatedTime:120,printLayer:8,targetPrintLayer:25,nozzleTemps:[210,28,29,30],
    platTemp:65,cumulativePrintTime:75}}))
}).listen(8898)
createServer((req,res)=>{
  if(req.url!=='/?action=stream'||req.method!=='GET'){unexpected++;res.writeHead(404);return res.end()}
  streams++
  res.writeHead(200,{'Content-Type':'multipart/x-mixed-replace; boundary=sample'})
  const send=()=>{
    res.write('--sample\r\nContent-Type: image/jpeg\r\nContent-Length: '+frame.length+'\r\n\r\n')
    res.write(frame.subarray(0,1))
    res.write(frame.subarray(1))
    res.write('\r\n')
  }
  const interval=setInterval(send,350)
  res.on('close',()=>clearInterval(interval))
  send()
}).listen(8080)
