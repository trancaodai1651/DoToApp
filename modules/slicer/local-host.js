import {createHash,randomBytes} from 'node:crypto'
import {body,send} from '../../apps/http.js'
import {same} from '../access/session.js'
import {allowed} from '../printers/model.js'
import {MAX_BYTES,exportHints,prepareFile} from './files.js'

const hash=value=>createHash('sha256').update(value).digest('hex')
const validId=value=>typeof value==='string'&&/^[a-z0-9_-]{1,48}$/.test(value)
const fail=(res,status,error)=>send(res,status,{error})

export function localOrcaHost({pool,farm,auth,canOperate,library,origin}){
  const printerFor=(user,id)=>{
    const printer=farm.devices.get(id)
    return user&&canOperate(user)&&printer&&allowed(user,printer,'read')?printer:null
  }

  async function settings(req,res,user,query){
    if(!canOperate(user))return fail(res,403,'DENIED')
    const get=req.method==='GET'
    const input=get?{printerId:query.get('printerId')}:await body(req,2048)
    const id=input?.printerId
    const printer=validId(id)&&printerFor(user,id)
    if(!printer)return fail(res,404,'PRINTER_NOT_FOUND')
    const host=new URL('/orca-host/'+id,origin).href
    res.setHeader('Cache-Control','no-store')
    if(get){
      const {rowCount}=await pool.query('SELECT 1 FROM farm.orca_hosts WHERE account_name=$1 AND printer=$2 AND credential_hash=$3',
        [user.name,id,hash(user.hash)])
      return send(res,200,{host,configured:rowCount===1})
    }
    if(input.action==='revoke'){
      await pool.query('DELETE FROM farm.orca_hosts WHERE account_name=$1 AND printer=$2',[user.name,id])
      return send(res,200,{host,configured:false})
    }
    if(input.action!=='issue')return fail(res,400,'INVALID_INPUT')
    const key=randomBytes(32).toString('hex')
    await pool.query(
      'INSERT INTO farm.orca_hosts(account_name,printer,key_hash,credential_hash) VALUES($1,$2,$3,$4) '+
      'ON CONFLICT(account_name,printer) DO UPDATE SET key_hash=excluded.key_hash, credential_hash=excluded.credential_hash, created_at=now()',
      [user.name,id,hash(key),hash(user.hash)])
    return send(res,201,{host,configured:true,key})
  }

  async function serve(req,res,path){
    res.setHeader('Cache-Control','no-store')
    const match=/^\/orca-host\/([a-z0-9_-]{1,48})\/(api\/version|api\/files\/local)$/.exec(path)
    if(!match)return fail(res,404,'NOT_FOUND')
    const [,id,route]=match
    const key=req.headers['x-api-key']
    if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return fail(res,401,'ORCA_HOST_KEY_REQUIRED')
    const digest=hash(key)
    const lookup=async()=>{
      const {rows:[credential]}=await pool.query('SELECT account_name,credential_hash FROM farm.orca_hosts WHERE printer=$1 AND key_hash=$2',[id,digest])
      return credential
    }
    const credential=await lookup()
    const user=credential&&auth.users.find(account=>account.name===credential.account_name)
    const printer=printerFor(user,id)
    if(!printer||!same(credential.credential_hash,hash(user.hash)))return fail(res,403,'DENIED')
    if(!auth.permit('orca-host:'+user.name,30))return fail(res,429,'RATE_LIMITED')
    if(req.method==='GET'&&route==='api/version')return send(res,200,{api:'0.1',text:'OctoPrint compatible · DoTo Print Farm'})
    if(req.method!=='POST'||route!=='api/files/local')return fail(res,405,'METHOD_NOT_ALLOWED')
    const contentType=req.headers['content-type']
    if(typeof contentType!=='string'||!/^multipart\/form-data\s*;/i.test(contentType))return fail(res,415,'INVALID_UPLOAD')
    if(library.uploading)return fail(res,409,'UPLOAD_BUSY')
    library.uploading=true
    try{
      const bytes=await body(req,MAX_BYTES+65536,true)
      const form=await new Response(bytes,{headers:{'Content-Type':contentType}}).formData().catch(()=>null)
      if(!form)return fail(res,400,'INVALID_UPLOAD')
      const print=form.getAll('print')
      if(print.length>1||print.some(value=>value!=='false')){
        return fail(res,409,'USE_DOTOPRINTFARM_TO_START_PRINT')
      }
      const files=form.getAll('file')
      if(files.length!==1||!(files[0] instanceof File)||files[0].size>MAX_BYTES)return fail(res,400,'INVALID_FILE_SIZE')
      const data=Buffer.from(await files[0].arrayBuffer())
      const hints=exportHints(files[0].name,data)
      if(hints.kind!=='ready'||!hints.model)return fail(res,400,'INVALID_PROFILE')
      const file=prepareFile(files[0].name,data,{...hints,model:printer.model},'ready')
      const plates=form.getAll('plateindex')
      if(plates.length>1||plates.some(value=>typeof value!=='string'||!/^\d+$/.test(value)||
          Number(value)!==(file.settings.plateIndex??1)))return fail(res,400,'INVALID_PLATE')
      const current=await lookup()
      if(!printerFor(user,id)||!current||current.account_name!==user.name||
          !same(current.credential_hash,hash(user.hash)))return fail(res,403,'DENIED')
      file.settings.targetPrinterId=id
      const saved=await library.importFile({},file,user)
      return send(res,201,{done:true,files:{local:{name:saved.file.name}},modelId:saved.file.modelId,fileId:saved.file.id})
    }catch(error){
      return fail(res,400,/^[A-Z0-9_]{2,40}$/.test(error.message)?error.message:'INVALID_UPLOAD')
    }finally{library.uploading=false}
  }
  return {settings,serve}
}
