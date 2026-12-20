import {extractZipEntries,pickBounds,parseSliceInfoXml} from '../printers/bambu-ftps.js'
import {PROJECT_EXPANDED} from './files.js'

export function creatorJobHint(printer){
  if(printer.stale||!['PRINTING','PAUSED'].includes(printer.state)||!printer.job)return null
  const job=printer.job.split(/[\\/]/).at(-1)
  if(!/\.3mf$/i.test(job))return null
  const farmFile=/^doto-([a-f0-9-]{36})(?:_plate_([1-9]\d{0,2}))?(?:\.gcode)?\.3mf$/i.exec(job)
  const fileId=farmFile&&(!farmFile[2]||Number(farmFile[2])<=256)?farmFile[1].toLowerCase():null
  const suffix=/_plate_([1-9]\d{0,2})(?:\.gcode)?\.3mf$/i.exec(job)
  const index=Number(suffix?.[1])||null
  const project=suffix&&index<=256?job.slice(0,suffix.index)+'.3mf':null
  const abbreviated=/\.{3}|…/.test(job)
  const parts=abbreviated?project?.split(/\.{3}|…/):null
  const elision=parts?.length===2&&parts[0].length>=4&&parts[1].length>4?parts:null
  return {job,fileId,index:project?index:null,project,abbreviated,elision}
}

export function creatorReference(files,hint){
  if(!hint)return null
  const {job,fileId,index,project,abbreviated,elision}=hint
  if(fileId){
    const file=files.find(f=>f.id===fileId&&f.kind==='ready')
    const savedIndex=file?.plateIndex??1
    return file&&(!index||index===savedIndex)?{id:file.id,index:savedIndex,source:'farm'}:null
  }
  if(abbreviated){
    if(!elision)return null
    const [prefix,suffix]=elision
    const matches=files.filter(f=>f.kind==='source'&&f.name.length>prefix.length+suffix.length&&
      f.name.startsWith(prefix)&&f.name.endsWith(suffix))
    return matches.length===1?{id:matches[0].id,index,source:'suggestion'}:null
  }
  const exact=files.filter(f=>f.name===job)
  if(exact.length)return exact.length===1?{id:exact[0].id,index:exact[0].plateIndex??null,source:'filename'}:null
  const sources=files.filter(f=>f.kind==='source'&&f.name===project)
  return sources.length===1?{id:sources[0].id,index,source:'project'}:null
}

// Slicer metadata is useful for visual orientation only. It does not establish
// a printer job identity or a command capability.
export function plateReference(bytes,index){
  if(index!==null&&(!Number.isInteger(index)||index<1||index>256))throw Error('INVALID_PLATE')
  const model='Metadata/model_settings.config',slice='Metadata/slice_info.config'
  const pickName=index===null?null:'Metadata/pick_'+index+'.png'
  const sliced=[]
  const entries=extractZipEntries(bytes,name=>{
    const match=/^Metadata\/plate_([1-9]\d{0,2})\.gcode$/.exec(name)
    if(match&&Number(match[1])<=256)sliced.push(Number(match[1]))
    return name===model||name===slice||name===pickName
  },8388608,true,PROJECT_EXPANDED)
  const plates=[...(entries.get(model)?.toString('utf8')||'').matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)]
  const records=plates.map(([,block])=>({block,index:Number(/key="plater_id"\s+value="(\d+)"/.exec(block)?.[1])}))
  const sliceXml=entries.get(slice)?.toString('utf8')||''
  const sliceIndexes=[...sliceXml.matchAll(/key="index"\s+value="(\d+)"/g)].map(m=>Number(m[1]))
  const indexes=sliced.length?sliced:[...new Set([...records.map(row=>row.index),...sliceIndexes])].filter(n=>n>=1&&n<=256)
  const automatic=index===null
  if(automatic){
    if(indexes.length!==1||(!sliced.length&&records.some(row=>!indexes.includes(row.index))))return {index:null,indexes,objects:[]}
    index=indexes[0]
  }
  if(sliced.length&&!sliced.includes(index))return {index,indexes,objects:[]}
  const found=records.filter(row=>row.index===index)
  if(found.length>1)throw Error('INVALID_PLATE')
  const instances=[...(found[0]?.block||'').matchAll(/<model_instance\b[^>]*>([\s\S]*?)<\/model_instance>/gi)]
  const objects=instances.length?instances.map(([,block])=>({id:/key="identify_id"\s+value="(\d+)"/.exec(block)?.[1]})):
    parseSliceInfoXml(sliceXml,index).objects.map(({id})=>({id}))
  if(!objects.length||objects.length>128||objects.some(o=>!o.id)||new Set(objects.map(o=>o.id)).size!==objects.length)
    return {index,indexes,objects:[]}
  const pick='Metadata/pick_'+index+'.png'
  const pixels=automatic?extractZipEntries(bytes,[pick],8388608,true,PROJECT_EXPANDED).get(pick):entries.get(pick)
  const bounds=pickBounds(pixels,objects)
  return {index,indexes:indexes.length?indexes:[index],objects:bounds||[]}
}
