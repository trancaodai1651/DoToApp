import { Zip, ZipPassThrough } from 'fflate';
import { invoke } from '@tauri-apps/api/core';
import { loadRenderAssets, outputCanvas, paintArtwork } from './canvas-renderer.js';
import { exportDimensions,nextName,outputName,type Artwork,type Frame } from './studio-model.js';
import type { ProjectStorage } from './studio-storage.js';

export type Collision='increment'|'replace'|'skip';
export type ExportOptions={
  preset:string;width:number;height:number;format:'png'|'jpeg'|'webp';prefix:string;suffix:string;
  numbered:boolean;collision:Collision;
};

export function download(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.download=name;
  link.href=url;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const chooseDesktopDirectory=()=>invoke<string|null>('studio_choose_directory');
export const desktopDirectory=()=>invoke<string|null>('studio_directory');
export const revealDirectory=()=>invoke<void>('studio_open_directory');
export async function nativeOutput(name:string,blob:Blob,collision:Collision) {
  return invoke<string|null>('studio_write_image',new Uint8Array(await blob.arrayBuffer()),{
    headers:{'x-doto-filename':encodeURIComponent(name),'x-doto-collision':collision},
  });
}
type DirectoryPicker = () => Promise<FileSystemDirectoryHandle>;
export const folderPicker=()=> (window as Window&{showDirectoryPicker?:DirectoryPicker}).showDirectoryPicker;

export async function writeToDirectory(directory:FileSystemDirectoryHandle,name:string,blob:Blob,collision:Collision) {
  for (let index=1;index<=10_000;index++) {
    const candidate=nextName(name,index);
    let exists=false;
    try { await directory.getFileHandle(candidate);exists=true; }
    catch(error) { if (!(error instanceof DOMException&&error.name==='NotFoundError')) throw error; }
    if (exists&&collision==='skip') return null;
    if (!exists||collision==='replace') {
      const handle=await directory.getFileHandle(candidate,{create:true});
      const writable=await handle.createWritable();
      try { await writable.write(blob);await writable.close(); }
      catch(error) { await writable.abort().catch(()=>undefined);throw error; }
      return candidate;
    }
  }
  throw new Error('Có quá nhiều tệp trùng tên.');
}
export async function renderExport(storage:ProjectStorage,item:Artwork,frame:Frame,options:ExportOptions) {
  const size=exportDimensions(frame,options.preset,options.width,options.height);
  const assets=await loadRenderAssets(storage,item,frame);
  let ctx:CanvasRenderingContext2D|undefined;
  try {
    ctx=outputCanvas(size);
    paintArtwork(ctx,item,frame,assets,{white:options.format==='jpeg'});
    if (options.format==='webp') {
      const {default:encode}=await import('@jsquash/webp/encode.js');
      const encoded=await encode(ctx.getImageData(0,0,size.width,size.height),{lossless:1,quality:100,exact:1});
      return new Blob([encoded],{type:'image/webp'});
    }
    const canvas=ctx.canvas;
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
      blob=>blob?.type==='image/'+options.format?resolve(blob):reject(new Error('Thiết bị không mã hóa được ảnh ở định dạng đã chọn.')),
      'image/'+options.format,1));
  } finally {
    if (ctx) ctx.canvas.width=0;
    assets.release();
  }
}
export function makeZip() {
  const chunks:ArrayBuffer[]=[];
  const used=new Set<string>();
  let failed:Error|null=null;
  let size=0;
  const zip=new Zip((error,data)=>{
    if (error) failed=error;
    else chunks.push(data.slice().buffer);
  });
  return {
    async add(name:string,blob:Blob) {
      if(size+blob.size>768*1024*1024) throw new Error('ZIP đã đạt giới hạn bộ nhớ. Hãy xuất phần còn lại vào thư mục.');
      size+=blob.size;
      let index=1;
      while(used.has(nextName(name,index).toLowerCase())) index++;
      const candidate=nextName(name,index);
      used.add(candidate.toLowerCase());
      const stream=new ZipPassThrough(candidate);
      zip.add(stream);
      const reader=blob.stream().getReader();
      try {
        for (;;) {
          const {done,value}=await reader.read();
          if (done) break;
          stream.push(value);
        }
        stream.push(new Uint8Array(0),true);
        if (failed) throw failed;
      } finally { reader.releaseLock(); }
    },
    finish() {
      zip.end();
      if (failed) throw failed;
      return new Blob(chunks,{type:'application/zip'});
    },
    cancel() { zip.terminate();chunks.length=0; },
  };
}
export function artworkFilename(item:Artwork,frame:Frame,index:number,options:ExportOptions) {
  return outputName(item.name,frame.name,index,options.prefix,options.suffix,options.numbered,options.format==='jpeg'?'jpg':options.format);
}
