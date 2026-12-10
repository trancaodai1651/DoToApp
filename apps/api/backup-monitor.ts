import { backupReceipts,backupSource,type BackupOverview,type BackupReceipt,type BackupSource } from '../../packages/contracts/backup.js';
import { igam3Hosts } from '../../packages/contracts/igam3-hosts.js';
import type { HostOps } from './host-ops.js';

export function compareBackup(source:BackupSource|null,mirror:BackupReceipt[]|null,now=Date.now()/1000):BackupOverview {
  const [a,b]=igam3Hosts;
  const result:BackupOverview={at:now,source:a.label,mirror:b.label,base:null,wal:null,alerts:[]};
  const warn=(id:string,message:string,level:'error'|'warning'='error')=>result.alerts.push({id,level,message});
  if (!mirror) warn('mirror-offline','Không đọc được kho WAL trên '+b.label+'.');
  if (!source||Math.abs(now-source.at)>145) {
    warn('sender-offline','Báo cáo sao lưu trên '+a.label+' không cập nhật.');
    return result;
  }
  if (source.baseUnit.Result!=='success') warn('base-failed','Lần chạy sao lưu nền gần nhất bị lỗi.');
  if (source.walUnit.Result!=='success') warn('wal-failed','Tác vụ đồng bộ WAL báo lỗi.');
  if (source.baseTimer.ActiveState!=='active') warn('base-timer','Lịch sao lưu nền đang dừng.');
  if (source.walTimer.ActiveState!=='active') warn('wal-timer','Lịch đồng bộ WAL đang dừng.');
  if (source.truncated) warn('partial-manifest','Báo cáo đã đạt giới hạn kiểm tra số tệp WAL.','warning');
  const receipts=new Map(mirror?.map(value=>[value.name,value]));
  const base=source.bases.at(-1);
  if (!base||now-base.at>27*3600) warn('base-stale','Chưa có bản sao nền mới trong 27 giờ.');
  if (base) {
    const copy=receipts.get(base.name);
    const valid=copy&&base.sha256===copy.sha256&&base.bytes===copy.bytes;
    result.base={name:base.name,at:base.at,receivedAt:valid?copy.at:null,bytes:base.bytes};
    if (mirror&&!valid&&(copy||now-base.at>300)) warn('base-mirror','Bản sao nền mới nhất chưa khớp trên '+b.label+'.');
  }
  if (!mirror) return result;
  const wal:NonNullable<BackupOverview['wal']>={expected:source.wal.length,received:0,pending:0,missing:0,mismatch:0,
    latest:source.wal.filter(value=>/^[A-F0-9]{24}\.gz$/.test(value.name)).at(-1)?.name??null,lastReceivedAt:null,issues:[]};
  for (const file of source.wal) {
    const receipt=receipts.get(file.name);
    if (receipt&&file.sha256===receipt.sha256&&file.bytes===receipt.bytes) {
      wal.received++;
      wal.lastReceivedAt=Math.max(wal.lastReceivedAt??0,receipt.at);
      continue;
    }
    const state=receipt&&file.sha256?'mismatch':now-file.at>=180?'missing':'pending';
    wal[state]++;
    wal.issues.push({name:file.name,state,at:file.at});
  }
  wal.issues=wal.issues.sort((a,b)=>Number(a.state==='pending')-Number(b.state==='pending')||a.at-b.at).slice(0,20);
  if (wal.missing) warn('wal-missing',b.label+' thiếu '+wal.missing+' tệp WAL đã lưu quá 3 phút.');
  if (wal.mismatch) warn('wal-corrupt',b.label+' có '+wal.mismatch+' tệp WAL lệch checksum hoặc kích thước.');
  result.wal=wal;
  return result;
}

export async function postgresBackup(ops:HostOps) {
  const [a,b]=igam3Hosts;
  const [source,mirror]=await Promise.all([
    ops.json(a.id,'/backup/manifest',undefined,{timeout:5000}).then(data=>backupSource.parse(data)).catch(()=>null),
    ops.json(b.id,'/backup/receipts',undefined,{timeout:5000}).then(data=>backupReceipts.parse(data)).catch(()=>null),
  ]);
  return compareBackup(source,mirror);
}
