import { useEffect,useState,type FormEvent } from 'react';
import { api } from './api.js';
import { screenDefaults,type ScreenSettings,type ScreenSnapshot } from '../contracts/usb-screen.js';

const labels={DISPLAYING:'Đã gửi khung hình qua USB',OFF:'Đã tắt màn hình',DISCONNECTED:'Màn hình USB đã mất kết nối',ERROR:'Dịch vụ gặp lỗi khi gửi màn hình'};

export function UsbScreens() {
  return <div className="usb-screens"><UsbScreen node="master" name="Máy A"/><UsbScreen node="backup" name="Máy B"/></div>;
}

function UsbScreen({node,name}:{node:string;name:string}) {
  const route='/usb-screens/'+node;
  const [current,setCurrent]=useState<ScreenSnapshot>();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState('');
  const [draft,setDraft]=useState<ScreenSettings>();
  const settings=draft??current?.settings??screenDefaults;
  useEffect(()=>{
    let live=true;
    async function poll() {
      try {
        const data=await api<ScreenSnapshot>(route);
        if (live) {setCurrent(data);setLoadError('');}
      } catch (error) {
        if (live) setLoadError((error as Error).message);
      }
    }
    void poll();
    const timer=window.setInterval(()=>void poll(),4500);
    return ()=>{live=false;window.clearInterval(timer);};
  },[route]);
  function change<K extends keyof ScreenSettings>(key:K,value:ScreenSettings[K]) {
    setDraft({...settings,[key]:value});
  }
  async function save(event:FormEvent) {
    event.preventDefault();
    setPending(true);setError('');
    try {
      const data=await api<{settings:ScreenSettings}>(route,settings);
      setCurrent(old=>old&&({...old,settings:data.settings}));
      setDraft(undefined);
    } catch (error) {setError((error as Error).message);}
    finally {setPending(false);}
  }
  const status=current?.status;
  const applied=status?.applied;
  const waiting=current&&applied&&Object.keys(current.settings).some(key=>
    current.settings[key as keyof ScreenSettings]!==applied[key as keyof ScreenSettings]);
  return <section className="panel usb-screen">
    <h2>{name}</h2>
    <p role="status">{loadError||(!current?'Đang kiểm tra màn hình USB…':!status?'Dịch vụ màn hình chưa phản hồi':
      waiting?'Đã lưu cấu hình · đang chờ gửi qua USB':labels[status.state])}</p>
    {current?.preview&&<img src={'data:image/png;base64,'+current.preview} alt={'Khung hình gần nhất của '+name}/>}
    {current&&<form onSubmit={save}>
      <fieldset className="form-grid" disabled={pending||!!loadError}>
        <label>Bố cục<select value={settings.layout} onChange={e=>change('layout',e.target.value as ScreenSettings['layout'])}>
          <option value="metrics">Thông số máy</option><option value="clock">Đồng hồ</option><option value="message">Thông điệp</option>
        </select></label>
        <label>Giao diện<select value={settings.theme} onChange={e=>change('theme',e.target.value as ScreenSettings['theme'])}>
          <option value="ember">Ember</option><option value="aurora">Aurora</option><option value="mono">Đơn sắc</option>
        </select></label>
        <label>Tiêu đề<input value={settings.title} maxLength={80} onChange={e=>change('title',e.target.value)}/></label>
        <label>Thông điệp<input value={settings.message} maxLength={80} onChange={e=>change('message',e.target.value)}/></label>
        <label>Độ sáng {settings.brightness}%<input type="range" min={5} max={100} value={settings.brightness}
          onChange={e=>change('brightness',Number(e.target.value))}/></label>
        <label className="check"><input type="checkbox" checked={settings.flipped} onChange={e=>change('flipped',e.target.checked)}/>Xoay 180°</label>
        <label className="check"><input type="checkbox" checked={settings.enabled} onChange={e=>change('enabled',e.target.checked)}/>Bật màn hình</label>
      </fieldset>
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="form-end"><button className="primary" disabled={!draft||pending||!!loadError}>Áp dụng trên {name}</button></div>
    </form>}
  </section>;
}
