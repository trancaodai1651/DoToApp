import {crc32,deflateRawSync} from 'node:zlib'
import {extractZipEntries} from '../printers/bambu-ftps.js'
import {MAX_3MF_EXPANDED_BYTES,MAX_BYTES} from './files.js'

const contentTypes=Buffer.from('<?xml version="1.0" encoding="UTF-8"?>'+
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
const modelName=/^3D\/[a-zA-Z0-9_./ -]+\.model$/i
const partRelation=/^3D\/(?:[a-zA-Z0-9_. -]+\/)*_rels\/[a-zA-Z0-9_. -]+\.model\.rels$/i
const relationships=targets=>Buffer.from('<?xml version="1.0" encoding="UTF-8"?>'+
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
  targets.map((path,i)=>'<Relationship Target="/'+path+'" Id="rel-'+(i+1)+
    '" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>').join('')+'</Relationships>')

// Export an OPC package with model parts only. The original 3MF stays in the library.
export function geometryPackage(data){
  const selected=new Set()
  const entries=extractZipEntries(data,name=>{
    const include=modelName.test(name)||partRelation.test(name)||name==='_rels/.rels'||name==='Metadata/model_settings.config'
    if(include)selected.add(name)
    return include
  },MAX_3MF_EXPANDED_BYTES,true)
  if(entries.size!==selected.size||entries.size>128)throw Error('INVALID_3MF')
  const table=entries.get('Metadata/model_settings.config')?.toString('utf8')
  const plate=/<(?:\w+:)?plate(?=[\s/>])/gi
  if(table&&plate.test(table)&&plate.test(table))throw Error('MULTI_PLATE')
  const rels=entries.get('_rels/.rels')?.toString('utf8')||''
  const target=rels.match(/<Relationship\b[^>]*\bTarget\s*=\s*["']\/?(3D\/[a-zA-Z0-9_./ -]+\.model)["'][^>]*>/i)?.[1]||'3D/3dmodel.model'
  const main=[...entries.keys()].find(name=>name.toLowerCase()===target.toLowerCase())
  if(!main)throw Error('INVALID_3MF')
  const clean=new Map([
    ['[Content_Types].xml',contentTypes],
    ['_rels/.rels',relationships([main])]
  ])
  for(const [name,bytes] of entries){
    if(partRelation.test(name)){
      const targets=[...bytes.toString('utf8').matchAll(/<Relationship\b[^>]*\bTarget\s*=\s*["']\/(3D\/[a-zA-Z0-9_./ -]+\.model)["'][^>]*>/gi)]
        .map(match=>match[1]).filter(path=>entries.has(path))
      if(targets.length)clean.set(name,relationships(targets))
      continue
    }
    if(!modelName.test(name))continue
    let xml=bytes.toString('utf8')
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('INVALID_3MF')
    xml=xml.replace(/<metadata\b[^>]*\bname\s*=\s*(?:"Application"|'Application')[^>]*>[^<]*<\/metadata\s*>/gi,'')
      .replace(/\s+(?:\w+:)?(?:paint_color|mmu_segmentation)\s*=\s*(?:"[^"]*"|'[^']*')/gi,'')
    clean.set(name,Buffer.from(xml))
  }
  const local=[],central=[]
  let length=0,dirLength=0
  for(const [path,bytes] of clean){
    const name=Buffer.from(path)
    const compressed=deflateRawSync(bytes)
    const crc=crc32(bytes)
    const header=Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(20,4)
    header.writeUInt16LE(8,8)
    header.writeUInt32LE(crc,14)
    header.writeUInt32LE(compressed.length,18)
    header.writeUInt32LE(bytes.length,22)
    header.writeUInt16LE(name.length,26)
    const dir=Buffer.alloc(46)
    dir.writeUInt32LE(0x02014b50)
    dir.writeUInt16LE(20,4)
    header.copy(dir,6,4,26)
    dir.writeUInt16LE(name.length,28)
    dir.writeUInt32LE(length,42)
    local.push(header,name,compressed)
    central.push(dir,name)
    length+=header.length+name.length+compressed.length
    dirLength+=dir.length+name.length
    if(length+dirLength+22>MAX_BYTES)throw Error('INVALID_FILE_SIZE')
  }
  const end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(clean.size,8)
  end.writeUInt16LE(clean.size,10)
  end.writeUInt32LE(dirLength,12)
  end.writeUInt32LE(length,16)
  return Buffer.concat([...local,...central,end])
}
