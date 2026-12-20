import {modelParts} from './orca-preview.js'

self.onmessage=async ({data})=>{
  try{
    const parts=await modelParts(data)
    const buffers=[...parts.samples.values()].flatMap(meshes=>meshes.map(mesh=>mesh.buffer))
    self.postMessage(parts,buffers)
  }catch(err){
    self.postMessage({error:err.message==='PREVIEW_LIMIT'?'PREVIEW_LIMIT':'PREVIEW_FORMAT'})
  }
}
