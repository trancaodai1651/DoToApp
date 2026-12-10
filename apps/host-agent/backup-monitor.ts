import { readFile,readdir,stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { backupName,backupReceipt,backupSource,type BackupReceipt } from '../../packages/contracts/backup.js';
import { HostFault } from './storage.js';

export async function backupManifest() {
  try {return backupSource.parse(JSON.parse(await readFile('/run/doto-pitr/monitor.json','utf8')));}
  catch {throw new HostFault('Chưa đọc được báo cáo từ máy sao lưu.',503);}
}

export async function mirrorReceipts() {
  const root=join(homedir(),'.local','state','dotoapp-pitr','production');
  const values:BackupReceipt[]=[];
  for (const [kind,limit] of [['wal',4000],['base',24]] as const) {
    const dir=join(root,kind);
    let names:string[];
    try {names=await readdir(dir);}
    catch (error) {if ((error as NodeJS.ErrnoException).code==='ENOENT') continue;throw error;}
    const files=names.filter(name=>name.endsWith('.sha256')&&backupName.safeParse(name.slice(0,-7)).success).sort().slice(-limit);
    for (let start=0;start<files.length;start+=32) {
      await Promise.all(files.slice(start,start+32).map(async receipt=>{
        const name=receipt.slice(0,-7);
        try {
          const [hash,entry,verified]=await Promise.all([readFile(join(dir,receipt),'utf8'),stat(join(dir,name)),stat(join(dir,receipt))]);
          if (!entry.isFile()||!verified.isFile()||hash.slice(64).trim()!==name) return;
          const value=backupReceipt.safeParse({name,at:verified.mtimeMs/1000,sha256:hash.slice(0,64),bytes:entry.size});
          if (value.success) values.push(value.data);
        } catch (error) {if ((error as NodeJS.ErrnoException).code!=='ENOENT') throw error;}
      }));
    }
  }
  return values;
}
