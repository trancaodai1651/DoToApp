const maxBytes=32*1024*1024
const maxFaces=400000
const maxSegments=1000000
const maxSamplePoints=200000
const decoder=new TextDecoder()

function coordinates(x,y,z){
  return [x,y,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)&&[x,y,z]
}

function stl(bytes){
  const data=new DataView(bytes)
  const faces=bytes.byteLength>=84?data.getUint32(80,true):0
  if(faces&&84+faces*50===bytes.byteLength){
    if(faces>maxFaces)throw Error('PREVIEW_LIMIT')
    const vertices=new Float32Array(faces*9)
    for(let face=0;face<faces;face++){
      for(let i=0;i<9;i++)vertices[face*9+i]=data.getFloat32(96+face*50+i*4,true)
    }
    return vertices
  }
  const vertices=[]
  for(const match of decoder.decode(bytes).matchAll(/\bvertex\s+([-+.\deE]+)\s+([-+.\deE]+)\s+([-+.\deE]+)/gi)){
    vertices.push(Number(match[1]),Number(match[2]),Number(match[3]))
    if(vertices.length>maxFaces*9)throw Error('PREVIEW_LIMIT')
  }
  return Float32Array.from(vertices)
}

function sampleMesh(xml){
  const samples=new Float32Array(maxSamplePoints*3)
  let count=0,index=0,stride=1
  for(const vertex of xml.matchAll(/<(?:[\w.-]+:)?vertex\s+[^>]+>/g)){
    if(index++%stride)continue
    if(count===maxSamplePoints){
      for(let i=0;i<count/2;i++){
        samples[i*3]=samples[i*6]
        samples[i*3+1]=samples[i*6+1]
        samples[i*3+2]=samples[i*6+2]
      }
      count/=2
      stride*=2
      if((index-1)%stride)continue
    }
    const xyz={}
    for(const a of vertex[0].matchAll(/\b([xyz])\s*=\s*(["'])([-+.\deE]+)\2/g))xyz[a[1]]=Number(a[3])
    const point=coordinates(xyz.x,xyz.y,xyz.z)
    if(!point)throw Error('PREVIEW_FORMAT')
    samples.set(point,count++*3)
  }
  if(!count)throw Error('PREVIEW_FORMAT')
  return samples.slice(0,count*3)
}

export async function modelParts(bytes){
  const data=new DataView(bytes)
  let end=bytes.byteLength-22
  while(end>=Math.max(0,bytes.byteLength-65557)){
    if(data.getUint32(end,true)===0x06054b50&&end+22+data.getUint16(end+20,true)===bytes.byteLength)break
    end--
  }
  if(end<Math.max(0,bytes.byteLength-65557))throw Error('PREVIEW_FORMAT')
  const count=data.getUint16(end+10,true)
  let offset=data.getUint32(end+16,true)
  const directory=offset
  if(count>4096||offset+data.getUint32(end+12,true)!==end)throw Error('PREVIEW_FORMAT')
  let budget=maxBytes*8
  const files=new Map()
  const samples=new Map()
  for(let i=0;i<count;i++){
    if(offset+46>end||data.getUint32(offset,true)!==0x02014b50)throw Error('PREVIEW_FORMAT')
    const method=data.getUint16(offset+10,true)
    const size=data.getUint32(offset+20,true)
    const expanded=data.getUint32(offset+24,true)
    const nameLength=data.getUint16(offset+28,true)
    const name=decoder.decode(new Uint8Array(bytes,offset+46,nameLength)).toLowerCase()
    const local=data.getUint32(offset+42,true)
    offset+=46+nameLength+data.getUint16(offset+30,true)+data.getUint16(offset+32,true)
    if(!name.endsWith('.model')&&name!=='_rels/.rels')continue
    if(expanded>budget||files.size>=128)throw Error('PREVIEW_LIMIT')
    if(local+30>directory||data.getUint32(local,true)!==0x04034b50)throw Error('PREVIEW_FORMAT')
    const start=local+30+data.getUint16(local+26,true)+data.getUint16(local+28,true)
    if(start+size>directory||files.has(name))throw Error('PREVIEW_FORMAT')
    const payload=new Uint8Array(bytes,start,size)
    let text
    if(method===0&&size===expanded)text=decoder.decode(payload)
    else if(method===8){
      const reader=new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      let length=0
      const chunks=[]
      const utf8=new TextDecoder()
      try{
        while(true){
          const {done,value}=await reader.read()
          if(done)break
          length+=value.length
          if(length>expanded)throw Error('PREVIEW_LIMIT')
          chunks.push(utf8.decode(value,{stream:true}))
        }
      }finally{await reader.cancel()}
      if(length!==expanded)throw Error('PREVIEW_FORMAT')
      chunks.push(utf8.decode())
      text=chunks.join('')
    }else throw Error('PREVIEW_FORMAT')
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('PREVIEW_FORMAT')
    if(name.endsWith('.model')&&expanded>8*1024*1024){
      const part=[]
      text=text.replace(/<(?:[\w.-]+:)?mesh\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?mesh\s*>/g,mesh=>{
        if(part.length>=128)throw Error('PREVIEW_LIMIT')
        const index=part.push(sampleMesh(mesh))-1
        return '<mesh preview-samples="'+index+'"/>'
      })
      if(text.length>8*1024*1024)throw Error('PREVIEW_LIMIT')
      samples.set(name,part)
    }
    files.set(name,text)
    budget-=expanded
  }
  return {files,samples}
}

const child=(node,name)=>[...(node?.children||[])].find(n=>n.localName===name)
const parts=(node,name)=>Array.from(node?.children||[]).filter(n=>n.localName===name)
const attr=(node,name)=>[...node.attributes].find(a=>a.localName===name)?.value
const units={micron:0.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000}
const identity=(x,y,z)=>[x,y,z]

function xml(text){
  if(!text||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('PREVIEW_FORMAT')
  const root=new DOMParser().parseFromString(text,'application/xml').documentElement
  if(root.localName==='parsererror')throw Error('PREVIEW_FORMAT')
  return root
}

function transform(raw,parent){
  if(!raw)return parent
  const a=raw.trim().split(/\s+/).map(Number)
  if(a.length!==12||!a.every(Number.isFinite))throw Error('PREVIEW_FORMAT')
  return (x,y,z)=>parent(x*a[0]+y*a[3]+z*a[6]+a[9],x*a[1]+y*a[4]+z*a[7]+a[10],x*a[2]+y*a[5]+z*a[8]+a[11])
}

async function unpackInWorker(bytes,signal){
  const worker=new Worker(new URL('./orca-mesh-worker.js',import.meta.url),{type:'module'})
  let abort
  try{
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(new DOMException('Preview cancelled','AbortError'))
      if(signal?.aborted)return abort()
      signal?.addEventListener('abort',abort,{once:true})
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
      worker.onerror=()=>reject(Error('PREVIEW_FORMAT'))
      worker.postMessage(bytes,[bytes])
    })
  }finally{
    signal?.removeEventListener('abort',abort)
    worker.terminate()
  }
}

async function threeMf(bytes,signal){
  const {files,samples}=await unpackInWorker(bytes,signal)
  const relation=files.has('_rels/.rels')?parts(xml(files.get('_rels/.rels')),'Relationship').find(r=>r.getAttribute('Type')?.endsWith('/3dmodel')):null
  const main=(relation?.getAttribute('Target')||'3D/3dmodel.model').replace(/^\//,'').toLowerCase()
  const models=new Map()
  const meshes=new Map()
  const getModel=path=>{
    if(!models.has(path)){
      const root=xml(files.get(path))
      if(root.localName!=='model')throw Error('PREVIEW_FORMAT')
      models.set(path,{root,objects:new Map(parts(child(root,'resources'),'object').map(o=>[o.getAttribute('id'),o]))})
    }
    return models.get(path)
  }
  const {root}=getModel(main)
  const scale=units[root.getAttribute('unit')||'millimeter']
  if(!scale)throw Error('PREVIEW_FORMAT')
  const vertices=[],sampledVertices=[]
  let visited=0
  const add=(ref,path,project,depth)=>{
    if(depth>24||++visited>20000)throw Error('PREVIEW_LIMIT')
    const external=attr(ref,'path')
    if(external)path=(external.startsWith('/')?external.slice(1):path.replace(/[^/]+$/,'')+external).toLowerCase()
    const object=getModel(path).objects.get(ref.getAttribute('objectid'))
    if(!object)throw Error('PREVIEW_FORMAT')
    const apply=transform(ref.getAttribute('transform'),project)
    const mesh=child(object,'mesh')
    if(!mesh){
      for(const ref of parts(child(object,'components'),'component'))add(ref,path,apply,depth+1)
      return
    }
    const sampleIndex=mesh.getAttribute('preview-samples')
    if(sampleIndex!==null&&samples.has(path)){
      const sample=samples.get(path)[Number(sampleIndex)]
      if(!sample)throw Error('PREVIEW_FORMAT')
      const available=maxSamplePoints*6-sampledVertices.length
      const stride=Math.max(1,Math.ceil(sample.length/Math.max(1,available)))
      for(let i=0;i<sample.length&&sampledVertices.length<maxSamplePoints*6;i+=stride*3){
        sampledVertices.push(...apply(sample[i],sample[i+1],sample[i+2]))
      }
      return
    }
    if(!meshes.has(mesh)){
      const points=parts(child(mesh,'vertices'),'vertex')
      const faces=parts(child(mesh,'triangles'),'triangle')
      if(faces.length>maxFaces||points.length>maxFaces*3)throw Error('PREVIEW_LIMIT')
      meshes.set(mesh,{
        points:points.map(v=>['x','y','z'].map(axis=>Number(v.getAttribute(axis)))),
        faces:faces.map(t=>['v1','v2','v3'].map(key=>Number(t.getAttribute(key))))
      })
    }
    const {points,faces}=meshes.get(mesh)
    if(vertices.length+faces.length*9>maxFaces*9)throw Error('PREVIEW_LIMIT')
    for(const face of faces){
      for(const index of face){
        if(!points[index])throw Error('PREVIEW_FORMAT')
        vertices.push(...apply(...points[index]))
      }
    }
  }
  const build=parts(child(root,'build'),'item')
  for(const item of build)add(item,main,scale===1?identity:(x,y,z)=>[x*scale,y*scale,z*scale],0)
  return {vertices:Float32Array.from(vertices),points:Float32Array.from(sampledVertices)}
}

export async function readGeometry(bytes,ext,signal){
  if(bytes.byteLength>maxBytes)throw Error('PREVIEW_LIMIT')
  const {vertices,points}=ext==='stl'?{vertices:stl(bytes)}:await threeMf(bytes,signal)
  if((!vertices.length&&!points?.length)||vertices.length%9)throw Error('PREVIEW_FORMAT')
  for(const array of [vertices,points||[]]){
    for(const value of array)if(!Number.isFinite(value)||Math.abs(value)>100000)throw Error('PREVIEW_FORMAT')
  }
  return {vertices,points,centerOnBed:ext==='stl'}
}

export function readToolpath(bytes){
  if(bytes.byteLength>maxBytes)throw Error('PREVIEW_LIMIT')
  const gcode=decoder.decode(bytes)
  const vertices=[]
  const layers=[]
  const state={X:0,Y:0,Z:0,E:0}
  let relative=false,relativeE=false
  let byMarker=false,newLayer=false,partial=false
  let time='',grams=null
  for(const line of gcode.matchAll(/[^\r\n]+/g)){
    const raw=line[0]
    if(raw.startsWith(';')){
      if(/^;\s*(?:CHANGE_LAYER|LAYER_CHANGE)\b/i.test(raw))newLayer=byMarker=true
      time=/^;\s*(?:total estimated time|estimated printing time(?: \(normal mode\))?)\s*[:=]\s*([\dhms :]+)$/i.exec(raw)?.[1].trim()||time
      const weight=/^;\s*(?:total filament used \[g\]|filament used \[g\])\s*=\s*([\d.]+)\s*$/i.exec(raw)
      if(weight)grams=Number(weight[1])
      continue
    }
    const command=/^\s*(G0?[0123](?!\d)|G9[012](?!\d)|M8[23](?!\d))/i.exec(raw)
    if(!command)continue
    const op=command[1].toUpperCase().replace(/^G0(?=\d)/,'G')
    if(op==='G90'||op==='G91'){relative=relativeE=op==='G91';continue}
    if(op==='M82'||op==='M83'){relativeE=op==='M83';continue}
    if(partial&&op!=='G92')continue
    const next={...state},arc={}
    for(const p of raw.slice(command[0].length).split(';',1)[0].matchAll(/([XYZEIJR])\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+))/gi)){
      const key=p[1].toUpperCase(),n=Number(p[2])
      if(key in state)next[key]=n+(op!=='G92'&&(key==='E'?relativeE:relative)?state[key]:0)
      else arc[key]=n
    }
    const from=coordinates(state.X,state.Y,state.Z),to=coordinates(next.X,next.Y,next.Z)
    if(op!=='G92'&&from&&to&&next.E>state.E+1e-6&&(from[0]!==to[0]||from[1]!==to[1]||arc.I||arc.J)){
      if(newLayer||!layers.length||(!byMarker&&next.Z>layers.at(-1).z+0.01)){
        layers.push({z:next.Z,start:vertices.length/3,end:0})
        newLayer=false
      }
      if((op==='G2'||op==='G3')&&(arc.I||arc.J)){
        const cx=from[0]+(arc.I||0),cy=from[1]+(arc.J||0),r=Math.hypot(arc.I||0,arc.J||0)
        const start=Math.atan2(from[1]-cy,from[0]-cx)
        let angle=Math.atan2(to[1]-cy,to[0]-cx)-start
        const circle=Math.PI*2
        angle=op==='G2'?-((circle-angle)%circle||circle):(circle+angle)%circle||circle
        const steps=Math.min(128,Math.max(2,Math.ceil(Math.abs(angle)*r/0.8)))
        let last=from
        for(let i=1;i<=steps;i++){
          const a=start+angle*i/steps
          const point=i===steps?to:[cx+Math.cos(a)*r,cy+Math.sin(a)*r,from[2]+(to[2]-from[2])*i/steps]
          vertices.push(...last,...point)
          last=point
        }
      }else vertices.push(...from,...to)
      layers.at(-1).end=vertices.length/3
      partial=vertices.length>=maxSegments*6
    }
    Object.assign(state,next)
  }
  if(!layers.length)throw Error('PREVIEW_FORMAT')
  return {vertices:Float32Array.from(vertices),layers,time,grams,partial}
}
