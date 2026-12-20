import {createHash,randomUUID} from 'node:crypto'
import {extractZipEntries} from '../printers/bambu-ftps.js'
import {isBambu,isFlashforge,isSnapmaker,models} from '../printers/model.js'

export const MAX_PROJECT=96*1024*1024
export const PROJECT_EXPANDED=768*1024*1024
export const MAX_BYTES=32*1024*1024
export const MAX_3MF_EXPANDED_BYTES=256*1024*1024
export const digest=data=>createHash('sha256').update(data).digest('hex')
export const brand=model=>isBambu(model)?'Bambu Lab':isSnapmaker(model)?'Snapmaker':'Flashforge'

const platePath=/^Metadata\/plate_([1-9]\d{0,2})\.gcode$/
const projectPath='Metadata/project_settings.config'
const projectConfigLimit=1024*1024

function read3mf(name,data){
  let toolpaths=0, geometry=false, hasProject=false, entry
  const entries=extractZipEntries(data,path=>{
    if(/\.model$/i.test(path))geometry=true
    if(path.toLowerCase()===projectPath.toLowerCase()){
      hasProject=true
      return true
    }
    if(!/\.gcode$/i.test(path))return false
    toolpaths++
    if(toolpaths===1&&platePath.test(path)){
      entry=path
      return true
    }
    return false
  },MAX_BYTES+projectConfigLimit,true,PROJECT_EXPANDED)
  if(toolpaths&&data.length>MAX_BYTES)throw Error('INVALID_FILE_SIZE')
  if(toolpaths>1)throw Error('MULTI_PLATE')
  if(toolpaths)extractZipEntries(data,[],0,true)
  if(hasProject){
    const json=entries.get(projectPath)
    if(!json||json.length>projectConfigLimit)throw Error('INVALID_3MF')
    let project
    try{project=JSON.parse(json)}catch{throw Error('INVALID_3MF')}
    if(!project||[project.post_process].flat().some(Boolean))throw Error('INVALID_3MF')
  }
  const gcode=entries.get(entry)
  const plateIndex=entry?Number(platePath.exec(entry)[1]):null
  if(gcode?.length>MAX_BYTES)throw Error('INVALID_FILE_SIZE')
  if(toolpaths?(!gcode||plateIndex>256):(!geometry||/\.gcode\.3mf$/i.test(name)))throw Error('INVALID_3MF')
  return {gcode,plateIndex}
}

export function previewGcode(file){
  if(!file.settings.packaged)return file.data
  const index=file.settings.plateIndex??1
  if(!Number.isInteger(index)||index<1||index>256)throw Error('INVALID_3MF')
  const entry='Metadata/plate_'+index+'.gcode'
  return extractZipEntries(file.data,[entry],MAX_BYTES,true).get(entry)
}

export function settings(raw){
  const {model,material}=raw
  const nozzle=Number(raw.nozzle),layer=Number(raw.layer)
  if(!models.includes(model)||![0.4,0.6].includes(nozzle)||!(layer>=0.08&&layer<=0.36)||
     typeof material!=='string'||!/^[a-z0-9][a-z0-9 +._-]{0,31}$/i.test(material))throw Error('INVALID_PROFILE')
  return {model,brand:brand(model),material:material.trim().toUpperCase(),nozzle,layer}
}

function metadata(buf){
  if(!buf?.length||buf.includes(0))throw Error('INVALID_GCODE')
  const code=buf.toString('latin1')
  if(!/^[ \t]*G[0123]\s+[^;\r\n]*\b[XYE][-+.\d]/im.test(code))throw Error('INVALID_GCODE')
  const value=key=>new RegExp('^;\\s*'+key+'\\s*=\\s*([^\\r\\n]+)','im').exec(code)?.[1].trim().replaceAll('"','')
  const machine=value('printer_model')||value('printer_settings_id')
  const material=value('filament_type')
  const nozzle=value('nozzle_diameter')
  const layer=value('layer_height')
  const known=machine&&[...models].sort((a,b)=>b.length-a.length).find(m=>new RegExp('\\b'+m.replace('.','\\.')+'\\b','i').test(machine))
  return {code,value,known,material,nozzle,layer}
}

function filamentTypes(material,model){
  if(!material)return []
  return isFlashforge(model)?material.split(';').map(part=>part.trim().toUpperCase()):[material.toUpperCase()]
}

// Hints for the confirmation form only. prepareFile validates the actual
// artifact and supplied settings again when committing to the library.
export function exportHints(name,bytes){
  if(!/\.gcode$/i.test(name)&&!/\.3mf$/i.test(name))throw Error('INVALID_FILE_NAME')
  const code=/\.gcode$/i.test(name)?bytes:read3mf(name,bytes).gcode
  if(!code){
    prepareFile(name,bytes,{},'source')
    return {kind:'source'}
  }
  const {known,material,nozzle,layer}=metadata(code)
  let materialHint=material||''
  if(isFlashforge(known)){
    const types=new Set(filamentTypes(material,known))
    materialHint=types.size===1?[...types][0]:''
  }
  return {kind:'ready',model:known||'',material:materialHint.slice(0,32),nozzle:Number(nozzle?.split(/[,;]/)[0])||null,layer:Number(layer)||null}
}

function inspectCode(buf,profile){
  const {code,value,known,material,nozzle,layer}=metadata(buf)
  if((known&&known!==profile.model)||(value('printer_model')&&!known)||filamentTypes(material,profile.model).some(type=>type!==profile.material)||
     (nozzle&&nozzle.split(/[,;]/).some(n=>Number(n)!==profile.nozzle))||
     (layer&&Number(layer)!==profile.layer))throw Error('INCOMPATIBLE_PROFILE')
  const tools=new Set()
  for(const match of code.matchAll(/^[ \t]*T(\d+)\b/gim)){
    const n=Number(match[1])
    if(isBambu(profile.model)&&[255,1000,1100].includes(n))continue
    if(n>3)throw Error('INVALID_TOOL')
    tools.add(n)
  }
  if(tools.size>1)throw Error('MULTI_TOOL')
  return {tool:[...tools][0]??0,color:value('filament_colour')?.match(/^#[a-f0-9]{6}/i)?.[0]||null}
}

export function prepareFile(name,data,raw,kind){
  if(!Buffer.isBuffer(data)||!data.length||data.length>MAX_PROJECT)throw Error('INVALID_FILE_SIZE')
  if(typeof name!=='string'||!/^[\p{L}\p{M}\d _()+.-]{1,96}\.(?:3mf|stl|gcode)$/iu.test(name)||name.includes('..'))throw Error('INVALID_FILE_NAME')
  const archive=/\.3mf$/i.test(name)
  if(data.length>MAX_BYTES&&(!archive||kind==='ready'))throw Error('INVALID_FILE_SIZE')
  const {gcode,plateIndex}=archive?read3mf(name,data):{}
  if(!gcode&&!/\.gcode$/i.test(name)){
    if(kind==='ready')throw Error('NO_GCODE')
    if(!archive&&!(data.length>=134&&84+50*data.readUInt32LE(80)===data.length)&&
       !/^\s*solid\b[\s\S]*\bfacet\s+normal\b/i.test(data.toString('ascii',0,2048)))throw Error('INVALID_STL')
    return {kind:'source',name,data,settings:{}}
  }
  if(kind==='source')throw Error('SOURCE_REQUIRED')
  const profile=settings(raw)
  if(isBambu(profile.model)&&!gcode)throw Error('BAMBU_3MF_REQUIRED')
  if(gcode&&plateIndex!==1&&!isFlashforge(profile.model))throw Error('INVALID_3MF')
  const info=inspectCode(gcode||data,profile)
  const packaged=archive&&!isSnapmaker(profile.model)
  return {kind:'ready',name:archive&&!packaged?name.replace(/(?:\.gcode)?\.3mf$/i,'.gcode'):name,
    data:packaged?data:gcode||data,settings:{...profile,...info,packaged,...(packaged&&plateIndex!==1?{plateIndex}:{})}}
}

const columns='id,model_id AS "modelId",kind,name,octet_length(data) AS bytes,digest,settings,created_at AS "createdAt"'
export class ModelFiles{
  constructor(pool){this.pool=pool}
  async list(id){
    return (await this.pool.query('SELECT '+columns+' FROM farm.model_files WHERE model_id=$1 ORDER BY created_at DESC',[id])).rows
  }
  async forPrinter(printer,search=''){
    return (await this.pool.query(
      "SELECT "+columns+" FROM farm.model_files WHERE kind='ready' AND settings->>'model'=$1 "+
      "AND COALESCE(settings->>'targetPrinterId',$2)=$2 AND ($3='' OR strpos(lower(name),lower($3))>0) "+
      "ORDER BY created_at DESC,id LIMIT 100",
      [printer.model,printer.id,search.slice(0,120)])).rows
  }
  async get(id,modelId,kind){
    const row=(await this.pool.query('SELECT '+columns+',CASE WHEN octet_length(data)<=33554432 THEN data END AS data FROM farm.model_files WHERE id=$1 AND model_id=$2 AND kind=$3',[id,modelId,kind])).rows[0]
    // Avoid buffering a full PostgreSQL hex bytea response for a large project.
    if(row&&!row.data){
      const chunk=4*1024*1024
      row.data=Buffer.alloc(row.bytes)
      for(let i=0;i<row.bytes;i+=chunk){
        const part=(await this.pool.query('SELECT substring(data FROM $2 FOR $3) AS bytes FROM farm.model_files WHERE id=$1 AND digest=$4',[id,i+1,chunk,row.digest])).rows[0]
        if(!part)throw Error('FILE_UNAVAILABLE')
        part.bytes.copy(row.data,i)
      }
    }
    if(!row||digest(row.data)!==row.digest)throw Error('FILE_UNAVAILABLE')
    return row
  }
  async save(modelId,file,actor){
    const {kind,name,data,settings}=file
    const q=await this.pool.query(
      'WITH saved AS (INSERT INTO farm.model_files(id,model_id,kind,name,data,digest,settings,created_by) '+
      'VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING '+columns+
      "), logged AS (INSERT INTO farm.audit(actor,job,action,result,source) SELECT $8,id::text,'ADD_MODEL_FILE','OK','Dashboard' FROM saved) SELECT * FROM saved",
      [randomUUID(),modelId,kind,name,data,digest(data),settings,actor])
    if(!q.rows.length)throw Error('FILE_EXISTS')
    return q.rows[0]
  }
  async remove(id,modelId,actor){
    const q=await this.pool.query("WITH gone AS (DELETE FROM farm.model_files WHERE id=$1 AND model_id=$2 RETURNING id) INSERT INTO farm.audit(actor,job,action,result,source) SELECT $3,id::text,'DELETE_MODEL_FILE','OK','Dashboard' FROM gone",[id,modelId,actor])
    if(!q.rowCount)throw Error('FILE_UNAVAILABLE')
  }
}
