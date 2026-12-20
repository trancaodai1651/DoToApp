import {extractZipEntries,pickBounds,parseSliceInfoXml} from '../printers/bambu-ftps.js'
import {PROJECT_EXPANDED} from './files.js'

// Slicer metadata is useful for visual orientation only. It does not establish
// a printer job identity or a command capability.
export function plateReference(bytes,index){
  if(!Number.isInteger(index)||index<1||index>256)throw Error('INVALID_PLATE')
  const model='Metadata/model_settings.config',slice='Metadata/slice_info.config',pick='Metadata/pick_'+index+'.png'
  const entries=extractZipEntries(bytes,[model,slice,pick],8388608,true,PROJECT_EXPANDED)
  const plates=[...(entries.get(model)?.toString('utf8')||'').matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)]
  const records=plates.map(([,block])=>({block,index:Number(/key="plater_id"\s+value="(\d+)"/.exec(block)?.[1])}))
  const indexes=records.map(row=>row.index).filter(n=>Number.isInteger(n)&&n>=1&&n<=256)
  const found=records.filter(row=>row.index===index)
  if(found.length>1)throw Error('INVALID_PLATE')
  const instances=[...(found[0]?.block||'').matchAll(/<model_instance\b[^>]*>([\s\S]*?)<\/model_instance>/gi)]
  const objects=instances.length?instances.map(([,block])=>({id:/key="identify_id"\s+value="(\d+)"/.exec(block)?.[1]})):
    parseSliceInfoXml(entries.get(slice)?.toString('utf8')||'',index).objects.map(({id})=>({id}))
  if(!objects.length||objects.length>128||objects.some(o=>!o.id)||new Set(objects.map(o=>o.id)).size!==objects.length)
    return {indexes,objects:[]}
  const bounds=pickBounds(entries.get(pick),objects)
  return {indexes:indexes.length?indexes:[index],objects:bounds||[]}
}
