import { useEffect,useState } from 'react';
import type { ClusterOverview,HardwareSnapshot,SwitchProgress } from '../contracts/infrastructure.js';
import { api } from './api.js';
import { igam3Hosts,type Igam3Id } from '../contracts/igam3-hosts.js';

const bytes=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1});
const roleLabels={primary:'Máy ghi',standby:'Dự phòng',stopped:'Đã khóa máy ghi',unknown:'Chưa xác minh'};
const steps:Record<SwitchProgress['phase'],string>={verifying:'Xác minh',draining:'Tạm dừng ghi',matching:'Đối soát WAL',
  fencing:'Khóa máy cũ',promoting:'Chuyển quyền ghi',rejoining:'Đang xử lý · Đồng bộ standby',complete:'Hoàn tất',failed:'Chuyển đổi thất bại'};

export function DatabaseTopology() {
  const path='/infrastructure/postgres';
  const [data,setData]=useState<ClusterOverview>();
  const [sending,setSending]=useState(false);
  const [requestError,setRequestError]=useState('');
  const [readError,setReadError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    let polling=false;
    async function poll() {
      if (polling) return;
      polling=true;
      try {
        const next=await api<ClusterOverview>(path,undefined,controller.signal);
        if (!controller.signal.aborted) {setData(next);setReadError('');}
      } catch (problem) {
        if (!controller.signal.aborted) setReadError((problem as Error).message);
      } finally {polling=false;}
    }
    void poll();
    const timer=setInterval(()=>void poll(),3000);
    return ()=>{clearInterval(timer);controller.abort();};
  },[]);
  async function switchTo(target:Igam3Id,name:string) {
    if (!data?.canSwitch||sending||
      !window.confirm('Chuyển quyền ghi sang '+name+'? DotoApp sẽ tạm dừng ghi để đối soát PostgreSQL.')) return;
    setSending(true);setRequestError('');
    try {
      const job=await api<SwitchProgress>(path,{target});
      setData(old=>old?{...old,canSwitch:false,job}:old);
    } catch (problem) {setRequestError((problem as Error).message);}
    finally {setSending(false);}
  }
  const busy=data?.job&&!['complete','failed'].includes(data.job.phase);
  return <section className="screen-studio">
    <header className="studio-header"><div><h2>Chuyển quyền ghi PostgreSQL</h2>
      <p>Chuyển có kế hoạch khi cả hai máy đang sao chép WAL.</p></div></header>
    {requestError&&<p className="error" role="alert">{requestError}</p>}
    {readError&&<p className={busy?undefined:'error'} role="status">{busy?'Đang chờ kết nối để cập nhật tiến độ…':readError}</p>}
    <div className="hardware-grid">
      {igam3Hosts.map(({id,label,hostname})=>{
        const name=label+' · '+hostname;
        const current=data?.nodes[id];
        return <section className="studio-card" key={id}>
          <div className="studio-card-head"><h3>{name}</h3><strong>{current?roleLabels[current.role]:'Đang tải…'}</strong></div>
          <div className="wireless-content">
            {current?.streaming&&<p>Đang sao chép WAL{current.lag!=null?' · chậm '+bytes.format(current.lag)+' byte':''}</p>}
            {current?.replayLsn&&<p>WAL đã áp dụng <code>{current.replayLsn}</code></p>}
            {current?.role==='standby'&&<button className="primary" disabled={!data?.canSwitch||sending||!!readError}
              onClick={()=>void switchTo(id,name)}>Chuyển quyền ghi sang máy này</button>}
          </div>
        </section>;
      })}
    </div>
    {data?.job&&<div className={data.job.phase==='failed'?'studio-toolbar error':'studio-toolbar'} role="status">
      <span><strong>{steps[data.job.phase]}</strong> · {data.job.message}</span>
      {data.job.fingerprint&&<small title={data.job.fingerprint}>Đối soát SHA-256 {data.job.fingerprint.slice(0,12)}</small>}
    </div>}
  </section>;
}

function size(value:number) {
  return bytes.format(value/1024**3)+' GiB';
}

export function HostHardware() {
  const [node,setNode]=useState<Igam3Id>(igam3Hosts[0].id);
  return <section className="screen-studio">
    <header className="studio-header">
      <div><h2>Phần cứng và mạng</h2><p>Sức khỏe ổ đĩa, đường truyền và thiết bị được máy chủ phát hiện.</p></div>
      <div className="studio-switch" aria-label="Chọn máy">
        {igam3Hosts.map(({id,label,hostname})=><button key={id} title={hostname} aria-pressed={node===id}
          onClick={()=>setNode(id)}>{label} · {hostname}</button>)}
      </div>
    </header>
    <HardwareNode key={node} node={node}/>
  </section>;
}

function HardwareNode({node}:{node:string}) {
  const [sample,setSample]=useState<HardwareSnapshot>();
  const [prior,setPrior]=useState<HardwareSnapshot>();
  const [error,setError]=useState('');
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    let previous:HardwareSnapshot|undefined;
    let pending=false;
    async function read() {
      if (pending) return;
      pending=true;
      try {
        const result=await api<HardwareSnapshot>('/hosts/'+node+'/hardware',undefined,controller.signal);
        if (!controller.signal.aborted) {setSample(result);setPrior(previous);previous=result;setError('');}
      } catch (problem) {
        if (!controller.signal.aborted) setError((problem as Error).message);
      } finally {pending=false;}
    }
    void read();
    const timer=setInterval(()=>void read(),5000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[node,revision]);
  return <>
    <div className="studio-toolbar">
      <span role="status">{sample?'Đọc lúc '+new Date(sample.at).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Đang tải…'}</span>
      <button onClick={()=>refresh(n=>n+1)}>Cập nhật</button>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    {sample&&<div className="hardware-grid">
      <section className="studio-card">
        <div className="studio-card-head"><h3>Sức khỏe ổ đĩa</h3></div>
        <ul className="hardware-list">{sample.disks.map(disk=><li key={disk.device}>
          <strong>{disk.model||disk.device}</strong>
          <small>{disk.device} · {size(disk.size)}{disk.transport&&' · '+disk.transport.toUpperCase()}</small>
          <p>{disk.health==='passed'?'SMART đạt':disk.health==='failed'?'SMART cảnh báo':'Chưa đọc được SMART'}</p>
          <small>{[
            disk.temperature!==undefined&&disk.temperature+' °C',
            disk.wear!==undefined&&'Đã dùng '+disk.wear+'% tuổi thọ',
            disk.mediaErrors!==undefined&&disk.mediaErrors+' lỗi lưu trữ',
            disk.hours!==undefined&&bytes.format(disk.hours)+' giờ hoạt động',
          ].filter(Boolean).join(' · ')}</small>
        </li>)}</ul>
        {!sample.disks.length&&<p className="studio-empty">Chưa đọc được ổ đĩa.</p>}
      </section>
      <section className="studio-card">
        <div className="studio-card-head"><h3>Đường truyền</h3></div>
        <ul className="hardware-list">{sample.interfaces.map(port=>{
          const before=prior?.interfaces.find(item=>item.name===port.name);
          const elapsed=prior?(Date.parse(sample.at)-Date.parse(prior.at))/1000:0;
          const rate=(current:number,old:number)=>elapsed>0&&current>=old?bytes.format((current-old)*8/elapsed/1000)+' Kb/s':'—';
          return <li key={port.name}><strong>{port.name}</strong>
            <small>{port.state==='up'?'Đang hoạt động':port.state||'Chưa rõ'}{port.speed?' · '+port.speed+' Mb/s':''}
              {port.duplex?' · '+port.duplex:''}{port.mtu?' · MTU '+port.mtu:''}</small>
            <p>{before&&<>↓ {rate(port.rx,before.rx)} · ↑ {rate(port.tx,before.tx)} · </>}{port.errors} lỗi giao diện</p>
          </li>;
        })}</ul>
      </section>
      <section className="studio-card">
        <div className="studio-card-head"><h3>Gateway và thiết bị mạng</h3></div>
        <ul className="hardware-list">
          {sample.gateways.map((gateway,index)=><li key={gateway.name+index}><strong>Gateway · {gateway.via||gateway.name}</strong>
            <small>{gateway.name}{gateway.metric===null?'':' · Ưu tiên '+gateway.metric}{gateway.state?' · '+gateway.state:''}</small></li>)}
          {sample.neighbors.map((peer,index)=><li key={peer.name+index}><strong>{peer.system||'Thiết bị LLDP'}</strong>
            <small>LLDP · {peer.name}{peer.port?' · Cổng '+peer.port:''}</small></li>)}
        </ul>
        {!sample.neighbors.length&&<p className="studio-empty">{sample.lldp==='unavailable'?'Chưa đọc được LLDP.':'Chưa nhận thông báo LLDP từ thiết bị kết nối.'}</p>}
      </section>
      <section className="studio-card">
        <div className="studio-card-head"><h3>Thiết bị USB và PCI</h3></div>
        <ul className="hardware-list">{sample.peripherals.map((part,index)=><li key={part.bus+index}>
          <small>{part.bus}</small><strong>{part.description}</strong>
        </li>)}</ul>
      </section>
    </div>}
  </>;
}
