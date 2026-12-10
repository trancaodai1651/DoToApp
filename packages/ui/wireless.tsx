import { useEffect,useState,type FormEvent } from 'react';
import { api } from './api.js';
import { igam3Hosts,type Igam3Id } from '../contracts/igam3-hosts.js';
import type { WirelessAction,WirelessSnapshot } from '../contracts/wireless.js';

const deviceType:Record<string,string>={
  'input-keyboard':'Bàn phím','input-mouse':'Chuột','audio-card':'Âm thanh','audio-headset':'Tai nghe',
  'audio-headphones':'Tai nghe','audio-speakers':'Loa','input-gaming':'Tay cầm','phone':'Điện thoại',
};

export function Wireless() {
  const [node,setNode]=useState<Igam3Id>(igam3Hosts[0].id);
  return <section className="screen-studio">
    <header className="studio-header">
      <div><h2>Kết nối không dây</h2><p>Bluetooth và Wi‑Fi trên hai máy IGAM3 M1.</p></div>
      <div className="studio-switch" aria-label="Chọn máy">
        {igam3Hosts.map(({id,label,hostname})=><button key={id} title={hostname} aria-pressed={node===id} onClick={()=>setNode(id)}>{label}</button>)}
      </div>
    </header>
    <WirelessNode key={node} node={node}/>
  </section>;
}

function WirelessNode({node}:{node:string}) {
  const route='/hosts/'+node+'/wireless';
  const [snapshot,setSnapshot]=useState<WirelessSnapshot>();
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState('');
  const [busy,setBusy]=useState('');
  const [scanUntil,setScanUntil]=useState(0);
  const [selection,setSelection]=useState<{ssid:string;security:string}>();
  const [password,setPassword]=useState('');
  const [pin,setPin]=useState('');
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    let active=true,running=false;
    async function poll() {
      if (running) return;
      running=true;
      try {
        const value=await api<WirelessSnapshot>(route);
        if (active) {setSnapshot(value);setLoadError('');}
      } catch (problem) {
        if (active) setLoadError((problem as Error).message);
      } finally {running=false;}
    }
    void poll();
    const timer=window.setInterval(()=>void poll(),2200);
    return ()=>{active=false;window.clearInterval(timer);};
  },[route,revision]);

  async function change(value:WirelessAction) {
    if (busy||loadError) return false;
    setBusy(value.action);
    setError('');
    try {
      await api(route,value);
      refresh(number=>number+1);
      if (value.action==='bluetoothScan') setScanUntil(Date.now()+12_000);
      return true;
    } catch (problem) {
      setError((problem as Error).message);
      return false;
    } finally {setBusy('');}
  }

  const bt=snapshot?.bluetooth,wifi=snapshot?.wifi,pairing=bt?.pairing;
  const pairingActive=!!pairing&&!['paired','failed'].includes(pairing.state);
  const scanning=scanUntil>Date.now();
  const blocked=!!busy||!!loadError;
  const wifiState=wifi?.enabled?(wifi.ssid?'Đã kết nối · '+wifi.ssid:wifi.status==='SCANNING'?'Đang quét':'Chưa kết nối'):'Đã tắt';
  async function join(event:FormEvent) {
    event.preventDefault();
    if (!selection) return;
    const secret=selection.security==='open'?undefined:password;
    setPassword('');
    if (await change({action:'wifiJoin',ssid:selection.ssid,password:secret})) setSelection(undefined);
  }

  return <>
    {(error||loadError)&&<p className="error" role="alert">{loadError||error}</p>}
    <div className="wireless-grid">
      <section className="studio-card">
        <div className="studio-card-head"><h3>Bluetooth</h3>
          <button disabled={blocked||!bt?.ready||pairingActive} onClick={()=>void change({action:'bluetoothPower',enabled:!bt?.enabled})}>
            {bt?.enabled?'Tắt Bluetooth':'Bật Bluetooth'}</button></div>
        <div className="wireless-content">
          <p role="status">{!bt?'Đang tải…':!bt.hardware?'Chưa nhận bộ thu':!bt.ready?'BlueZ chưa sẵn sàng':bt.enabled?'Đang bật':'Đã tắt'}</p>
          <button disabled={blocked||!bt?.enabled||scanning} onClick={()=>void change({action:'bluetoothScan'})}>
            {scanning?'Đang tìm thiết bị…':'Tìm thiết bị'}</button>
          {pairing&&<div className="wireless-pair" role="status">
            {pairing.state==='display'?<p>Nhập mã <strong>{pairing.code}</strong> trên thiết bị rồi nhấn Enter.</p>:
              pairing.state==='confirm'||pairing.state==='pin'?<>
                <p>{pairing.state==='pin'?'Nhập mã PIN của thiết bị.':pairing.code?'So sánh mã trên thiết bị với '+pairing.code+'.':'Xác nhận yêu cầu ghép đôi.'}</p>
                {pairing.state==='pin'&&<label>Mã PIN<input inputMode="numeric" pattern="[0-9]{1,6}" autoComplete="off" maxLength={6}
                  value={pin} onChange={event=>setPin(event.target.value)}/></label>}
                <div className="row-actions">
                  <button disabled={blocked||pairing.state==='pin'&&!/^[0-9]{1,6}$/.test(pin)} className="primary"
                    onClick={()=>{void change({action:'pairReply',id:pairing.id,accept:true,pin:pin||undefined});setPin('');}}>Xác nhận</button>
                  <button disabled={blocked} onClick={()=>void change({action:'pairReply',id:pairing.id,accept:false})}>Từ chối</button>
                </div>
              </>:<p>{pairing.message??(pairing.state==='paired'?'Đã ghép đôi. Bạn có thể kết nối thiết bị.':'Đang ghép đôi…')}</p>}
          </div>}
          {bt?.enabled&&<ul className="wireless-list">
            {bt.devices.map(device=><li key={device.address}>
              <div><strong>{device.name}</strong><small>{[deviceType[device.icon],device.connected?'Đang kết nối':device.paired?'Đã ghép đôi':device.address].filter(Boolean).join(' · ')}</small></div>
              <div className="row-actions">
                <button disabled={blocked||pairingActive} onClick={()=>void change({
                  action:device.connected?'disconnect':device.paired?'connect':'pair',address:device.address})}>
                  {device.connected?'Ngắt':device.paired?'Kết nối':'Ghép đôi'}</button>
                {device.paired&&<button disabled={blocked||pairingActive} onClick={()=>{
                  if (window.confirm('Quên thiết bị '+device.name+'?')) void change({action:'forget',address:device.address});
                }}>Quên</button>}
              </div>
            </li>)}
          </ul>}
          {!!bt?.enabled&&!bt.devices.length&&<p className="studio-empty">Bật chế độ ghép đôi trên thiết bị rồi bấm Tìm thiết bị.</p>}
        </div>
      </section>
      <section className="studio-card">
        <div className="studio-card-head"><h3>Wi‑Fi</h3>
          <button disabled={blocked||!wifi?.ready||!wifi.wired} onClick={()=>void change({action:'wifiPower',enabled:!wifi?.enabled})}>
            {wifi?.enabled?'Tắt Wi‑Fi':'Bật Wi‑Fi'}</button></div>
        <div className="wireless-content">
          <p role="status">{!wifi?'Đang tải…':!wifi.hardware?'Chưa nhận bộ thu':!wifi.ready?'Chưa cài bộ điều khiển trên Ubuntu':wifiState}</p>
          {wifi?.ready&&!wifi.wired&&<p>Cần Ethernet hoạt động để thay đổi kết nối Wi‑Fi từ xa.</p>}
          <div className="row-actions">
            <button disabled={blocked||!wifi?.enabled} onClick={()=>void change({action:'wifiScan'})}>Quét mạng</button>
            {wifi?.ssid&&<button disabled={blocked||!wifi.wired} onClick={()=>void change({action:'wifiDisconnect'})}>Ngắt Wi‑Fi</button>}
          </div>
          {selection&&wifi?.enabled&&<form className="wireless-pair" onSubmit={join}>
            <label>{selection.ssid}{selection.security!=='open'&&<input type="password" minLength={8} maxLength={64} required
              autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} placeholder="Mật khẩu Wi‑Fi"/>}</label>
            <div className="row-actions"><button className="primary" disabled={blocked||!wifi.wired} type="submit">Kết nối</button>
              <button type="button" onClick={()=>{setPassword('');setSelection(undefined);}}>Hủy</button></div>
          </form>}
          {wifi?.enabled&&<ul className="wireless-list">
            {wifi.networks.map(net=><li key={net.ssid+'|'+net.security}>
              <div><strong>{net.ssid}</strong><small>{net.security==='open'?'Mạng mở':net.security==='wpa2'?'WPA2 Personal':'Bảo mật chưa hỗ trợ'} · {net.signal} dBm</small></div>
              {wifi.ssid===net.ssid?<span className="studio-state is-live">Đã kết nối</span>:
                <button disabled={blocked||!wifi.wired||net.security==='unsupported'} onClick={()=>{setPassword('');setSelection(net);}}>Chọn</button>}
            </li>)}
          </ul>}
        </div>
      </section>
    </div>
  </>;
}
