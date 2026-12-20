import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const [source,target]=process.argv.slice(2)
if(!source||!target)throw Error('Usage: node scripts/prepare-orca-profiles.js <OrcaSlicer-2.5.4/resources/profiles> <new-output-directory>')

const printers=[
  {id:'bambu-a1',model:'A1',vendor:'BBL',machine:'Bambu Lab A1 0.4 nozzle',process:'0.20mm Standard @BBL A1',
    bed:'Textured PEI Plate',materials:{PLA:'Generic PLA @BBL A1',PETG:'Generic PETG @BBL A1'}},
  {id:'flashforge-creator5-pro',model:'Creator 5 Pro',vendor:'Flashforge',machine:'Flashforge Creator 5 Pro 0.4 nozzle',
    process:'0.20mm Standard @FF C5',materials:{PLA:'Generic PLA @FF C5P'}},
  {id:'flashforge-creator5',model:'Creator 5',vendor:'Flashforge',machine:'Flashforge Creator 5 0.4 nozzle',
    process:'0.20mm Standard @FF C5',materials:{PLA:'Generic PLA @FF C5'}},
  {id:'snapmaker-u1',model:'Snapmaker U1',vendor:'Snapmaker',machine:'Snapmaker U1 (0.4 nozzle)',
    process:'0.20 Standard @Snapmaker U1 (0.4 nozzle)',materials:{PLA:'Generic PLA @U1 0.4 nozzle'}}
]

async function flatten(vendor,type,name,parents=new Set()){
  if(typeof name!=='string'||/[\\/:]/.test(name)||name==='..'||parents.has(name))throw Error('Invalid preset reference')
  let json
  try{
    json=JSON.parse(await readFile(join(source,vendor,type,name+'.json'),'utf8'))
  }catch(error){
    if(error.code!=='ENOENT'||type!=='filament')throw error
    if(vendor!=='OrcaFilamentLibrary')return flatten('OrcaFilamentLibrary',type,name,parents)
    json=JSON.parse(await readFile(join(source,vendor,type,'base',name+'.json'),'utf8'))
  }
  if(json.type!==type||json.name!==name)throw Error('Unexpected preset: '+name)
  const stack=new Set([...parents,name])
  const base=json.inherits?await flatten(vendor,type,json.inherits,stack):{}
  Object.assign(base,json)
  for(const include of json.include||[])Object.assign(base,await flatten(vendor,type,include,stack))
  const {inherits,include,instantiation,...settings}=base
  return {...settings,name,type,from:'User',version:'2.5.4.0'}
}

const bundles=[]
for(const printer of printers){
  const machine=await flatten(printer.vendor,'machine',printer.machine)
  const process=await flatten(printer.vendor,'process',printer.process)
  if(printer.bed)process.curr_bed_type=printer.bed
  for(const [material,name] of Object.entries(printer.materials)){
    const filament=await flatten(printer.vendor,'filament',name)
    if([machine,process,filament].some(p=>[p.post_process].flat().some(Boolean)))throw Error('Preset has post-processing scripts')
    if(Number(machine.nozzle_diameter?.[0])!==0.4||Number(process.layer_height)!==0.2||filament.filament_type?.[0]!==material){
      throw Error('Unexpected preset parameters: '+name)
    }
    const profile={id:printer.id+'-'+material.toLowerCase(),model:printer.model,material,nozzle:0.4,layer:0.2,approved:false}
    bundles.push({profile,files:{machine,process,filament}})
  }
}
await mkdir(target)
for(const {profile,files} of bundles){
  const path=join(target,profile.id)
  await mkdir(path)
  for(const [type,json] of Object.entries(files))await writeFile(join(path,type+'.json'),JSON.stringify(json,null,2)+'\n')
}
await writeFile(join(target,'profiles.json'),JSON.stringify(bundles.map(b=>b.profile),null,2)+'\n')
console.log('Prepared '+bundles.length+' presets for review')
