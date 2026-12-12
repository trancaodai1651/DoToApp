import type { StudioData } from './studio-model.js';

function open() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('doto-frame-studio',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('projects');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

async function transaction<T>(mode:IDBTransactionMode, perform:(store:IDBObjectStore)=>IDBRequest<T>) {
  const db=await open();
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('projects',mode);
      const request=perform(tx.objectStore('projects'));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error??request.error??new Error('Không lưu được dữ liệu cục bộ.'));
    });
  } finally { db.close(); }
}

export function openProject(account:string) {
  const key=(name:string)=>[account,name];
  return {
    load:()=>transaction<StudioData|undefined>('readonly',store=>store.get(key('manifest'))),
    save:(data:StudioData)=>transaction('readwrite',store=>store.put(data,key('manifest'))),
    read:(id:string)=>transaction<Blob|undefined>('readonly',store=>store.get(key(id))),
    put:(id:string,blob:Blob)=>transaction('readwrite',store=>store.put(blob,key(id))),
    remove:(ids:string[])=>transaction('readwrite',store=>{
      for (const id of ids) store.delete(key(id));
      return store.count();
    }),
  };
}
export type ProjectStorage=ReturnType<typeof openProject>;

export async function studioAsset(store:ProjectStorage,id:string,url?:string) {
  if (!url) {
    const blob=await store.read(id);
    if (!blob) throw new Error('Không tìm thấy ảnh gốc trong bộ nhớ cục bộ.');
    return blob;
  }
  const response=await fetch(url);
  if (!response.ok) throw new Error('Không tải được khung.');
  return response.blob();
}
