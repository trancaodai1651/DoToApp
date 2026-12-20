import {MAX_PRESETS,restore,snapshot} from './orca-presets.js'
import {createServer} from 'node:http'
import {connect} from 'node:net'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {writeFile,mkdir,access,readdir,open} from 'node:fs/promises'
import {constants} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {body,safe,send} from './http.js'

// One tenant per container lifetime. Docker discards the tmpfs on exit.
const home='/tmp/Studio', limit=96*1024*1024
const config=home+'/.config/OrcaSlicer'
const env={...process.env,HOME:home,DISPLAY:':99',XDG_RUNTIME_DIR:home+'/runtime',
  LIBGL_ALWAYS_SOFTWARE:'1',GDK_BACKEND:'x11',WEBKIT_DISABLE_DMABUF_RENDERER:'1'}
let ticket,ready=false,activity=Date.now(),connections=0
const exit=()=>process.exit(0)
function launch(command,args){
  const child=spawn(command,args,{cwd:home,env,stdio:'ignore'})
  child.on('error',exit)
  child.on('exit',exit)
}
const validName=name=>/^[^/\\\x00-\x1f]{1,180}\.(3mf|stl|gcode|json|zip)$/i.test(name)
const server=createServer(safe(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/health')return send(res,200,{busy:!!ticket})
  const start=/^\/start\/(stl|3mf|blank)$/.exec(req.url)
  if(req.method==='POST'&&start){
    if(ticket)return send(res,409,{})
    ticket=randomUUID()
    activity=Date.now()
    setTimeout(exit,4*3600000).unref()
    try{
      const length=Number(req.headers['x-preset-bytes']||0)
      if(!Number.isInteger(length)||length<0||length>MAX_PRESETS)throw Error('INVALID_PRESETS')
      const payload=await body(req,limit+length,true)
      const bytes=payload.subarray(length)
      await mkdir(home+'/runtime',{recursive:true,mode:0o700})
      await mkdir(config,{recursive:true})
      await writeFile(config+'/OrcaSlicer.conf',JSON.stringify({
        header:'OrcaSlicer 2.5.4',firstguide:{finish:true},
        app:{version:'2.5.4',user_mode:'advanced',stealth_mode:true,preset_bundle_auto_update:false,
          tls_cert_store_accepted:'yes',tls_accepted_cert_store_location:'/etc/ssl/certs/ca-certificates.crt'},
        models:[{model:'Bambu Lab A1',vendor:'BBL',nozzle_diameter:'0.2;0.4;0.6;0.8'}],
        filaments:['Bambu PLA Basic @BBL A1','Generic PLA @BBL A1','Generic PETG @BBL A1'],
        presets:{machine:'Bambu Lab A1 0.4 nozzle',filaments:null},
        ...length?await restore(config,JSON.parse(payload.toString('utf8',0,length))):{}
      }))
      const args=[]
      if(start[1]!=='blank'){
        const path=home+'/Model.'+start[1]
        await writeFile(path,bytes)
        args.push(path)
      }
      launch('Xvfb',[':99','-screen','0','1600x900x24','-nolisten','tcp','-ac','+extension','GLX'])
      for(let i=0;i<100;i++){
        if(await access('/tmp/.X11-unix/X99').then(()=>true,()=>false))break
        await wait(50)
      }
      await writeFile(home+'/wm.xml','<openbox_config xmlns="http://openbox.org/3.4/rc"><applications><application class="OrcaSlicer" type="normal"><maximized>yes</maximized></application></applications></openbox_config>')
      launch('openbox',['--sm-disable','--config-file',home+'/wm.xml'])
      launch('x11vnc',['-localhost','-display',':99','-nopw','-forever','-shared','-rfbport','5900','-noxdamage','-noxrecord','-noclipboard'])
      await wait(500)
      launch('dbus-run-session',['--','/opt/squashfs-root/AppRun',...args])
      ready=true
      return send(res,201,{ticket})
    }catch{res.on('finish',exit);return send(res,400,{})}
  }
  if(!ready||req.headers.authorization!=='Bearer '+ticket)return send(res,403,{})
  if(req.method==='DELETE'){
    ready=false
    res.on('finish',exit)
    return send(res,200,{ok:true})
  }
  if(req.method!=='GET')return send(res,405,{})
  const url=new URL(req.url,'http://desktop')
  if(url.pathname==='/presets')return send(res,200,await snapshot(config))
  if(url.pathname==='/files'){
    const entries=await readdir(home,{withFileTypes:true})
    return send(res,200,entries.filter(e=>e.isFile()&&validName(e.name)).slice(0,100).map(e=>e.name))
  }
  const name=url.searchParams.get('name')
  if(url.pathname==='/export'&&validName(name)){
    const file=await open(home+'/'+name,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    try{
      const stat=await file.stat()
      if(!stat.isFile()||stat.size>limit)return send(res,413,{})
      return send(res,200,await body(file.createReadStream({autoClose:false}),limit,true),'application/octet-stream')
    }finally{await file.close()}
  }
  return send(res,404,{})
}))
server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy())
  if(!ready||connections||req.url!=='/display'||req.headers.authorization!=='Bearer '+ticket)return socket.destroy()
  connections++
  const vnc=connect(5900,'127.0.0.1',()=>{
    socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: rfb\r\n\r\n')
    if(head.length)vnc.write(head)
    socket.pipe(vnc).pipe(socket)
  })
  vnc.on('error',()=>socket.destroy())
  vnc.on('close',()=>socket.destroy())
  socket.on('close',()=>{connections--;activity=Date.now();vnc.destroy()})
})
setInterval(()=>{if(ticket&&!connections&&Date.now()-activity>120000)exit()},5000)
server.listen(8783,'0.0.0.0')
