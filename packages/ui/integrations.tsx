import { useEffect,useState } from 'react';
import { api } from './api.js';
import { igam3Hosts,type Igam3Id } from '../contracts/igam3-hosts.js';
import { activeIntegrationConsole,type ClusterOverview,type IntegrationName,type IntegrationStatus } from '../contracts/infrastructure.js';
import { screenPaths } from './routes.js';

type Machine={node:Igam3Id;services:IntegrationStatus[]};
const names={n8n:'n8n',openclaw:'OpenClaw'} as const;
const states={running:'Sẵn sàng',starting:'Đang khởi động',stopping:'Đang dừng',stopped:'Đã dừng',failed:'Lỗi dịch vụ',unavailable:'Chưa kết nối'};

export function Integrations({go}:{go?:((path:string)=>void) | undefined}) {
  const path='/infrastructure/integrations';
  const [hosts,setHosts]=useState<Machine[]>([]);
  const [cluster,setCluster]=useState<ClusterOverview>();
  const [actionError,setActionError]=useState('');
  const [readError,setReadError]=useState('');
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    let polling=false;
    async function poll() {
      if(polling) return;
      polling=true;
      try {
        const [status,topology]=await Promise.allSettled([
          api<Machine[]>(path,undefined,controller.signal),
          api<ClusterOverview>('/infrastructure/postgres',undefined,controller.signal),
        ]);
        if(!controller.signal.aborted) {
          setHosts(status.status==='fulfilled'?status.value:[]);
          setCluster(topology.status==='fulfilled'?topology.value:undefined);
          setReadError(status.status==='rejected'?(status.reason as Error).message:'');
        }
      } catch (error) {
        if(!controller.signal.aborted) setReadError((error as Error).message);
      } finally {polling=false;}
    }
    void poll();
    const timer=setInterval(()=>void poll(),3000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[refresh]);

  async function change(node:Igam3Id,name:IntegrationName,action:'start'|'stop') {
    if(!window.confirm((action==='start'?'Khởi động ':'Dừng ')+names[name]+' trên '+igam3Hosts.find(h=>h.id===node)!.label+'?')) return;
    setBusy(true);setActionError('');
    try {await api(path+'/'+node+'/'+name,{action});setRefresh(value=>value+1);}
    catch (error) {setActionError((error as Error).message);}
    finally {setBusy(false);}
  }
  const switching=cluster?.job&&!['complete','failed'].includes(cluster.job.phase);
  const writer=igam3Hosts.find(host=>cluster?.nodes[host.id].role==='primary');
  const directReady=(Object.keys(names) as IntegrationName[]).every(name=>activeIntegrationConsole(name,hosts));
  return <section className="screen-studio">
    <header className="studio-header"><div><h2>Tự động hóa</h2>
      <p>Quản lý workflow n8n và Gateway OpenClaw trên hai máy.</p></div></header>
    {readError&&<p className="error" role="status">{readError}</p>}
    {actionError&&<p className="error" role="alert">{actionError}</p>}
    {switching&&<p role="status">Đang chuyển PostgreSQL. Chờ đồng bộ standby trước khi khởi động dịch vụ.</p>}
    <div className="hardware-grid">{(Object.keys(names) as IntegrationName[]).map(name=>{
      const url=switching?undefined:activeIntegrationConsole(name,hosts);
      const ready=hosts.some(host=>host.services.some(service=>service.name===name&&service.ready));
      return <section className="studio-card" key={name}>
        <div className="studio-card-head"><h3>{names[name]}</h3>
          {go?<button className="primary" onClick={()=>go(screenPaths[names[name]])}>Mở {names[name]}</button>:
            url&&<a className="button-link primary" href={url} target="_blank" rel="noopener noreferrer">Mở {names[name]}</a>}</div>
        {ready&&!url&&!switching&&<p>Đang chạy. Chưa xác minh được đường dẫn HTTPS riêng.</p>}
        <div className="wireless-content">{igam3Hosts.map(host=>{
          const service=hosts.find(item=>item.node===host.id)?.services.find(item=>item.name===name);
          const primary=cluster?.nodes[host.id].role==='primary';
          const active=service?.state==='running'||service?.state==='starting';
          return <div className="studio-toolbar" key={host.id}>
            <span>{host.label} · {service?states[service.state]:'Đang tải…'}</span>
            {service&&service.state!=='unavailable'&&<button disabled={Boolean(busy||readError||service.state==='stopping'||(!active&&(!primary||switching)))}
              onClick={()=>void change(host.id,name,active?'stop':'start')}>{active?'Dừng':'Khởi động'}</button>}
          </div>;
        })}</div></section>;
    })}</div>
    <p>Mở giao diện từ thiết bị đã đăng nhập Tailscale và được cấp quyền.</p>
    {writer&&!switching&&!directReady&&<details><summary>Truy cập tạm qua SSH</summary>
      <p>Chạy lệnh trên máy của bạn khi đường dẫn HTTPS riêng chưa được bật.</p>
      <code>ssh -N -o ExitOnForwardFailure=yes -L 5678:127.0.0.1:5678 -L 18789:127.0.0.1:18789 trancaodai@{writer.hostname}</code>
      <p><a href="http://localhost:5678/" target="_blank" rel="noopener noreferrer">n8n qua SSH</a>
        {' · '}<a href="http://localhost:18789/" target="_blank" rel="noopener noreferrer">OpenClaw qua SSH</a></p>
    </details>}
  </section>;
}
