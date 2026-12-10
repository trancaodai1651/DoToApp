import { useEffect,useRef,useState } from 'react';
import type { BackupOverview } from '../contracts/backup.js';
import { api } from './api.js';

const date=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'});
const time=(value:number|null|undefined)=>value?date.format(new Date(value*1000)):'—';
const desktopAvailable=()=>typeof Notification!=='undefined';

export function usePostgresBackup(enabled:boolean,revision:number) {
  const [data,setData]=useState<BackupOverview>();
  const [error,setError]=useState('');
  const alerted=useRef(new Set<string>());
  useEffect(()=>{
    if (!enabled) return;
    const controller=new AbortController();
    let requesting=false;
    async function refresh() {
      if (requesting) return;
      requesting=true;
      try {
        const next=await api<BackupOverview>('/infrastructure/postgres-backup',undefined,controller.signal);
        if (controller.signal.aborted) return;
        setData(next);setError('');
        if (desktopAvailable()&&Notification.permission==='granted') {
          for (const alert of next.alerts.filter(alert=>!alerted.current.has(alert.id)&&alert.level==='error')) {
            try {new Notification('Sao lưu PostgreSQL',{body:alert.message,tag:'doto-backup-'+alert.id});} catch {}
          }
          alerted.current=new Set(next.alerts.map(alert=>alert.id));
        }
      } catch (problem) {
        if (!controller.signal.aborted) setError((problem as Error).message);
      } finally {requesting=false;}
    }
    void refresh();
    const timer=window.setInterval(()=>void refresh(),30_000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[enabled,revision]);
  return {data,error};
}

export function PostgresBackup({data,error,refresh}:{data?:BackupOverview;error:string;refresh:()=>void}) {
  const [permission,setPermission]=useState(()=>desktopAvailable()?Notification.permission:'denied');
  const wal=data?.wal,base=data?.base;
  return <section className="screen-studio" id="postgres-backup">
    <header className="studio-header"><div><h2>Sao lưu PostgreSQL</h2><p>Bản sao nền và biên nhận WAL từ Máy A sang Máy B.</p></div>
      <div className="row-actions">
        {desktopAvailable()&&permission==='default'&&<button onClick={()=>void Notification.requestPermission().then(setPermission)}>Bật cảnh báo trình duyệt</button>}
        <button onClick={refresh}>Cập nhật</button>
      </div>
    </header>
    {error&&<p className="error" role="alert">Chưa đọc được trạng thái mới. {error}</p>}
    {data?.alerts.map(alert=><p key={alert.id} className={alert.level==='error'?'error':'notice'} role="alert">{alert.message}</p>)}
    <div className="hardware-grid">
      <section className="studio-card"><div className="studio-card-head"><h3>Bản sao nền gần nhất</h3></div>
        <dl className="backup-summary">
          <dt>Máy A hoàn tất</dt><dd>{time(base?.at)}</dd>
          <dt>Máy B xác minh</dt><dd>{time(base?.receivedAt)}</dd>
          {base&&<><dt>Tệp sao lưu</dt><dd><code>{base.name}</code></dd></>}
        </dl>
      </section>
      <section className="studio-card"><div className="studio-card-head"><h3>WAL đã lưu kho</h3></div>
        <dl className="backup-summary">
          <dt>Máy B đã xác minh</dt><dd>{wal?wal.received+' / '+wal.expected+' tệp':'Chưa xác minh'}</dd>
          <dt>Đang chờ gửi</dt><dd>{wal?.pending??'—'}</dd>
          <dt>Thiếu hoặc lệch</dt><dd>{wal?wal.missing+wal.mismatch:'—'}</dd>
          <dt>Lần nhận gần nhất</dt><dd>{time(wal?.lastReceivedAt)}</dd>
          {wal?.latest&&<><dt>Đoạn mới nhất ở Máy A</dt><dd><code>{wal.latest}</code></dd></>}
        </dl>
      </section>
    </div>
    {!!wal?.issues.length&&<ul className="hardware-list">{wal.issues.map(file=><li key={file.name}>
      <code>{file.name}</code><small>{file.state==='pending'?'Đang chờ gửi':file.state==='missing'?'Chưa nhận được':'Lệch dữ liệu'} · {time(file.at)}</small>
    </li>)}</ul>}
    <small>Kiểm lần cuối {time(data?.at)} · Cảnh báo trình duyệt hoạt động khi DotoApp đang mở.</small>
  </section>;
}
