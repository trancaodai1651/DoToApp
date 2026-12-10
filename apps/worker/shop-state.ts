import { createCipheriv,createDecipheriv,randomBytes } from 'node:crypto';
import type { BrowserContext } from 'playwright';

export type StorageState=Awaited<ReturnType<BrowserContext['storageState']>>;
type Identity={code:string;url:string};
type Checkpoint={storage:StorageState;identity?:Identity};

export class ShopStateLimitError extends Error {}

export function sealShopState(key:Buffer,binding:readonly string[],checkpoint:Checkpoint) {
  const raw=Buffer.from(JSON.stringify(checkpoint));
  try {
    if (raw.length>4*1024*1024) throw new ShopStateLimitError('Trạng thái phiên quá lớn.');
    const nonce=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',key,nonce);
    cipher.setAAD(Buffer.from(JSON.stringify(binding)));
    const encrypted=Buffer.concat([cipher.update(raw),cipher.final()]);
    return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]);
  } finally {raw.fill(0);}
}

export async function sealBrowserCheckpoint(context:BrowserContext,key:Buffer,binding:readonly string[],identity?:Identity) {
  // Seller Center can cache its catalog in IndexedDB. Keep the cookies and local storage used to restore the session.
  return sealShopState(key,binding,{storage:await context.storageState(),identity});
}

export function openShopState(key:Buffer,binding:readonly string[],sealed:Buffer):Checkpoint {
  if (sealed.length<29||sealed.length>4*1024*1024+28) throw new Error('Trạng thái phiên không hợp lệ.');
  const decipher=createDecipheriv('aes-256-gcm',key,sealed.subarray(0,12));
  decipher.setAAD(Buffer.from(JSON.stringify(binding)));
  decipher.setAuthTag(sealed.subarray(12,28));
  const raw=Buffer.concat([decipher.update(sealed.subarray(28)),decipher.final()]);
  try {
    const payload=JSON.parse(raw.toString('utf8')) as Checkpoint|StorageState;
    return 'storage' in payload?payload:{storage:payload};
  } finally {raw.fill(0);}
}
