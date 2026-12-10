import { useEffect,useRef,useState,type ChangeEvent,type DragEvent,type PointerEvent } from 'react';
import { api } from './api.js';
import { emberThemes,screenAssetBytes,screenDefaults,type ScreenAsset,type ScreenScene,type ScreenSettings,type ScreenSnapshot } from '../contracts/usb-screen.js';
import studio from '../../infra/usb-screen/themes/studio.json' with {type:'json'};
import ember from '../../infra/usb-screen/themes/ember.json' with {type:'json'};
import aurora from '../../infra/usb-screen/themes/aurora.json' with {type:'json'};
import clock from '../../infra/usb-screen/themes/clock.json' with {type:'json'};
import cores from '../../infra/usb-screen/themes/cores.json' with {type:'json'};
import latte from '../../infra/usb-screen/themes/latte.json' with {type:'json'};
import mono from '../../infra/usb-screen/themes/mono.json' with {type:'json'};
import neon from '../../infra/usb-screen/themes/neon.json' with {type:'json'};
import terminal from '../../infra/usb-screen/themes/terminal.json' with {type:'json'};

type ThemeName=typeof emberThemes[number];
type Widget={type:string;name:string;x:number;y:number;w?:number;h?:number;color?:string;colors?:string[];
  track?:string;radius?:number;text?:string;size?:number;weight?:number;align?:string;thickness?:number;segments?:number;sweep?:number;start?:number};
type Theme={name:string;bg:string;palette:Record<string,string>;widgets:Widget[]};
const themes:Record<ThemeName,Theme>={studio,ember,aurora,clock,cores,latte,mono,neon,terminal};
const labels={DISPLAYING:'Đang hiển thị',OFF:'Đã tắt',DISCONNECTED:'Mất kết nối USB',ERROR:'Lỗi gửi khung USB'};
const sample:Record<string,string>={'cpu.load':'34','cpu.temp':'48','cpu.name':'Intel N100','cpu.power':'—','cpu.clock':'2.8',
  'cpu.threads':'4','cpu.loadmax':'48','ram.load':'39','ram.used':'6.2','ram.total':'16','disk.free':'128','sys.uptime':'4h 12m',
  'net.down':'2.4 MB/s','net.up':'110 KB/s',time:'15:04',date:'10 Tháng 12'};
const constrain=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(n)));
const imageUrl=(asset?:ScreenAsset)=>asset?'data:image/jpeg;base64,'+asset.thumb:undefined;
const fileData=(file:File)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error('Không đọc được tệp.'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]??'');
  reader.readAsDataURL(file);
});

function color(theme:Theme,ref='text') {
  const [key,alpha]=ref.split('/');
  const [css='#dbe2f8',baseAlpha]=(key?.startsWith('#')?key:theme.palette[key??'']??'#dbe2f8').split('/');
  const opacity=alpha??baseAlpha;
  return opacity&&css.length===7?css+Math.round(Number(opacity)*2.55).toString(16).padStart(2,'0'):css;
}

function artwork(w:Widget,t:Theme) {
  const width=w.w??1,height=w.h??1,c=color(t,w.colors?.[0]??w.color),track=color(t,w.track??'track');
  if (w.type==='text') return <text fill={c} dominantBaseline="hanging" textAnchor={w.align==='right'?'end':w.align==='center'?'middle':'start'}
    fontSize={w.size??12} fontWeight={w.weight??400}>{w.text?.replace(/\{([^}:]+)[^}]*\}/g,(_,k:string)=>sample[k]??'—')}</text>;
  if (w.type==='glow') return <ellipse cx={width/2} cy={height/2} rx={width/2} ry={height/2} fill={c}/>;
  if (w.type==='gauge') {
    const radius=Math.max(1,Math.min(width,height)/2), gap=w.segments?2:0;
    return <><circle cx={width/2} cy={height/2} r={radius} pathLength={100} fill="none" stroke={track}
      strokeWidth={w.thickness??5} strokeDasharray={gap?'6 2':undefined}/>
      <circle cx={width/2} cy={height/2} r={radius} pathLength={100} fill="none" stroke={c}
        strokeWidth={w.thickness??5} strokeDasharray="64 100" transform={'rotate(-112 '+width/2+' '+height/2+')'}/></>;
  }
  if (w.type==='graph') return <polyline points={[.75,.76,.43,.58,.72,.24,.35,.55,.47,.77,.68,.26,.38,.60,.62].map((v,i)=>
    (width*i/14)+','+(height*v)).join(' ')} fill="none" stroke={c} strokeWidth={w.thickness??2}/>;
  if (w.type==='cores') return <>{[.7,.39,.62,.5].map((v,i)=><rect key={i} x={i*width/4} y={height*(1-v)}
    width={width/4-7} height={height*v} rx={w.radius} fill={c}/>)}</>;
  if (w.type==='icon') return <text y={w.size??12} fill={c} fontSize={w.size??12}>↕</text>;
  return <><rect width={width} height={height} rx={w.radius} fill={w.type==='bar'?track:c}/>
    {w.type==='bar'&&<rect width={width*.62} height={height} rx={w.radius} fill={c}/>}</>;
}

export function UsbScreens() {
  const [node,setNode]=useState<'master'|'backup'>('master');
  return <section className="screen-studio">
    <header className="studio-header">
      <div><h2>Trình chỉnh màn hình</h2><p>Chọn máy để quản lý nội dung trên màn hình 480 × 320.</p></div>
      <div className="studio-switch" aria-label="Chọn máy">
        {([['master','Máy A'],['backup','Máy B']] as const).map(([id,name])=>
          <button key={id} aria-pressed={node===id} onClick={()=>setNode(id)}>{name}</button>)}
      </div>
    </header>
    <div hidden={node!=='master'}><UsbScreen node="master" name="Máy A" active={node==='master'}/></div>
    <div hidden={node!=='backup'}><UsbScreen node="backup" name="Máy B" active={node==='backup'}/></div>
  </section>;
}

function UsbScreen({node,name,active}:{node:string;name:string;active:boolean}) {
  const route='/usb-screens/'+node;
  const [current,setCurrent]=useState<ScreenSnapshot>();
  const [assets,setAssets]=useState<ScreenAsset[]>([]);
  const [draft,setDraft]=useState<ScreenSettings>();
  const [selected,setSelected]=useState('');
  const [layer,setLayer]=useState<number>();
  const [live,setLive]=useState(false);
  const [library,setLibrary]=useState<'theme'|'media'>('theme');
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState('');
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{index:number;dx:number;dy:number}>(undefined);
  const picker=useRef<HTMLInputElement>(null);
  const settings=draft??current?.settings??screenDefaults;
  const playlist=settings.playlist??[];
  const scene=playlist.find(item=>item.id===selected)??playlist[0];
  const theme=scene?.kind==='theme'?themes[scene.theme]:undefined;
  const asset=scene?.kind==='media'?assets.find(item=>item.id===scene.asset):undefined;
  const status=current?.status;
  const actual=playlist.indexOf(scene!);
  const pending=status?.applied&&JSON.stringify(status.applied)!==JSON.stringify(current?.settings);
  useEffect(()=>{
    if (!active) return;
    let running=true,polling=false;
    async function poll() {
      if (polling) return;
      polling=true;
      try {const data=await api<ScreenSnapshot>(route);if (running) {setCurrent(data);setLoadError('');}}
      catch (err) {if (running) setLoadError((err as Error).message);}
      finally {polling=false;}
    }
    void poll();
    void api<ScreenAsset[]>(route+'/assets').then(items=>{if (running) setAssets(items);})
      .catch(err=>{if (running) setError(err.message);});
    const timer=window.setInterval(()=>void poll(),3000);
    return ()=>{running=false;window.clearInterval(timer);};
  },[route,active]);
  function edit(update:Partial<ScreenSettings>) {setDraft({...settings,...update});}
  function pick(id:string) {setSelected(id);setLayer(undefined);setLive(false);}
  function add(next:ScreenScene) {
    if (playlist.length>=20) {setError('Danh sách phát đã đủ 20 cảnh.');return;}
    edit({playlist:[...playlist,next]});
    pick(next.id);
  }
  function update(next:ScreenScene) {edit({playlist:playlist.map(item=>item.id===next.id?next:item)});}
  function move(from:number,to:number) {
    if (from===to||!playlist[from]||!playlist[to]) return;
    const next=[...playlist];
    next.splice(to,0,next.splice(from,1)[0]!);
    edit({playlist:next});
  }
  async function upload(file?:File) {
    if (!file||busy) return;
    if (file.size>screenAssetBytes) {setError('Tệp vượt giới hạn 1,4 MB.');return;}
    setBusy('Đang tải ảnh…');setError('');
    try {
      const item=await api<ScreenAsset>(route+'/assets',{name:file.name,data:await fileData(file)});
      setAssets(items=>[...items,item]);setLibrary('media');
      add({kind:'media',id:crypto.randomUUID(),asset:item.id,seconds:12,x:0,y:0,width:480,height:320,fit:'contain'});
    } catch (err) {setError((err as Error).message);}
    finally {setBusy('');}
  }
  function fileDrop(e:DragEvent) {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (current&&!loadError) void upload(e.dataTransfer.files[0]);
  }
  async function apply() {
    setBusy('Đang lưu…');setError('');
    try {
      const {settings:stored}=await api<{settings:ScreenSettings}>(route,settings);
      setCurrent(previous=>previous&&({...previous,settings:stored}));
      setDraft(undefined);setLive(true);
    } catch (err) {setError((err as Error).message);}
    finally {setBusy('');}
  }
  function point(e:PointerEvent) {
    const bounds=svg.current!.getBoundingClientRect();
    return {x:(e.clientX-bounds.left)*480/bounds.width,y:(e.clientY-bounds.top)*320/bounds.height};
  }
  function position(index:number) {
    if (scene?.kind==='media') return {x:scene.x,y:scene.y};
    return scene?.kind==='theme'&&(scene.positions[String(index)]??theme?.widgets[index])||{x:0,y:0};
  }
  function start(e:PointerEvent<SVGElement>,index:number) {
    if (e.button!==0||busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation();
    const p=point(e),origin=position(index);
    drag.current={index,dx:p.x-origin.x,dy:p.y-origin.y};
    setLayer(index);
  }
  function setPosition(index:number,x:number,y:number) {
    const pos={x:constrain(x,-480,480),y:constrain(y,-320,320)};
    if (scene?.kind==='theme') update({...scene,positions:{...scene.positions,[index]:pos}});
    if (scene?.kind==='media') update({...scene,...pos});
  }
  function dragging(e:PointerEvent) {
    if (!drag.current) return;
    const {index,dx,dy}=drag.current,p=point(e);
    setPosition(index,p.x-dx,p.y-dy);
  }
  return <>
    <div className="studio-toolbar">
      <span className={'studio-state '+(status?.state==='DISPLAYING'?'is-live':'')} role="status">{loadError||
        (pending?'Đang áp dụng':status?labels[status.state]:current?'Đang chờ tín hiệu':'Đang tải…')}</span>
      <div className="row-actions">
        <button disabled={!draft||!!busy} onClick={()=>{setDraft(undefined);setSelected('');setLayer(undefined);}}>Bỏ chỉnh sửa</button>
        <button className="primary" disabled={!draft||!!busy||!!loadError} onClick={()=>void apply()}>{busy||'Lưu & áp dụng · '+name}</button>
      </div>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="studio-grid">
      <section className="studio-card studio-library">
        <div className="studio-card-head"><h3>Thư viện</h3>
          <div className="studio-switch"><button aria-pressed={library==='theme'} onClick={()=>setLibrary('theme')}>Theme Ember</button>
            <button aria-pressed={library==='media'} onClick={()=>setLibrary('media')}>Ảnh & GIF</button></div>
        </div>
        {library==='theme'?<div className="studio-themes">{emberThemes.map(key=><button key={key} disabled={!current||!!busy}
          aria-label={'Thêm theme '+themes[key].name}
          onClick={()=>add({kind:'theme',id:crypto.randomUUID(),theme:key,seconds:15,positions:{}})}>
          <svg aria-hidden="true" viewBox="0 0 480 320" style={{background:themes[key].bg}}>
            {themes[key].widgets.map((w,i)=><g key={i} transform={'translate('+w.x+' '+w.y+')'}>{artwork(w,themes[key])}</g>)}
          </svg><span>{themes[key].name}</span></button>)}</div>:
          <div className="studio-media" onDragOver={e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault();}} onDrop={fileDrop}>
            <input ref={picker} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e:ChangeEvent<HTMLInputElement>)=>{void upload(e.target.files?.[0]);e.target.value='';}}/>
            <button className="studio-upload" disabled={!current||!!busy||!!loadError} onClick={()=>picker.current?.click()}>
              <strong>＋ Tải ảnh hoặc GIF</strong><small>Kéo tệp vào đây · tối đa 1,4 MB</small></button>
            {assets.map(item=><button key={item.id} disabled={!!busy} onClick={()=>add({kind:'media',id:crypto.randomUUID(),
              asset:item.id,seconds:12,x:0,y:0,width:480,height:320,fit:'contain'})}>
              <img src={imageUrl(item)} alt=""/><span>{item.name}</span>{item.frames>1&&<small>GIF</small>}</button>)}
          </div>}
      </section>
      <div className="studio-center">
        <section className="studio-card">
          <div className="studio-card-head"><h3>Khung hình</h3><div className="studio-switch">
            <button aria-pressed={!live} onClick={()=>setLive(false)}>Chỉnh sửa</button>
            <button aria-pressed={live} onClick={()=>setLive(true)}>Đang phát</button>
          </div></div>
          <div className="studio-stage">
            {(live||!scene)?current?.preview?<img alt={'Khung hình USB '+name} src={'data:image/png;base64,'+current.preview}/>:<p>Chưa có khung hình</p>:
              <svg ref={svg} viewBox="0 0 480 320" aria-label="Canvas bố cục" className="studio-canvas"
                onPointerMove={dragging} onPointerCancel={()=>{drag.current=undefined;}} onPointerUp={()=>{drag.current=undefined;}}
                style={{background:theme?.bg??'#0a0c13'}}>
                {theme?.widgets.map((w,i)=>{
                  const pos=position(i),text=w.type==='text',size=w.size??12,width=w.w??(text?Math.min(240,Math.max(24,(w.text?.length??4)*size*.6)):size);
                  const left=text?(w.align==='right'?-width:w.align==='center'?-width/2:0):0;
                  return <g key={i} transform={'translate('+pos.x+' '+pos.y+')'} onPointerDown={e=>start(e,i)}>
                    {artwork(w,theme)}
                    {w.type!=='glow'&&w.type!=='rect'&&<rect x={left} width={width} height={w.h??size+8}
                      fill="transparent" stroke={layer===i?'#7df9d4':'transparent'} strokeWidth="1" strokeDasharray="4 3"/>}
                  </g>;
                })}
                {scene.kind==='media'&&<g onPointerDown={e=>start(e,0)}>
                  <image href={imageUrl(asset)} x={scene.x} y={scene.y} width={scene.width} height={scene.height}
                    preserveAspectRatio={scene.fit==='cover'?'xMidYMid slice':'xMidYMid meet'}/>
                  <rect x={scene.x} y={scene.y} width={scene.width} height={scene.height} fill="transparent" stroke="#7df9d4"
                    strokeDasharray="4 3"/>
                </g>}
              </svg>}
          </div>
          <footer className="studio-stage-foot"><span>480 × 320 px</span><span>{live?'Khung gần nhất từ máy':scene?'Kéo nội dung trực tiếp để di chuyển':'Thêm một theme hoặc ảnh để bắt đầu'}</span></footer>
        </section>
        <section className="studio-card">
          <div className="studio-card-head"><h3>Danh sách phát <small>{playlist.length}</small></h3>
            <label className="studio-toggle"><input type="checkbox" checked={settings.rotate??false} onChange={e=>edit({rotate:e.target.checked})}/>Tự luân phiên</label>
          </div>
          {!playlist.length&&<p className="studio-empty">Chọn nội dung từ thư viện để thêm cảnh đầu tiên.</p>}
          <ol className="studio-queue">{playlist.map((item,i)=><li key={item.id} draggable
            onDragStart={e=>e.dataTransfer.setData('application/x-doto-scene',String(i))}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('application/x-doto-scene');if(from) move(Number(from),i);}}>
            <button aria-pressed={scene?.id===item.id} onClick={()=>pick(item.id)}>
              <span>{item.kind==='theme'?themes[item.theme].name:assets.find(a=>a.id===item.asset)?.name??'Ảnh'}</span>
              <small>{status?.scene===item.id?'Đang phát · ':''}{item.seconds} giây</small></button>
          </li>)}</ol>
        </section>
      </div>
      <aside>
        <section className="studio-card studio-inspector" aria-label="Thuộc tính cảnh">
          <div className="studio-card-head"><h3>Thuộc tính cảnh</h3></div>
          {scene?<div className="studio-fields">
            <label>Thời lượng (giây)<input type="number" min="5" max="3600" value={scene.seconds}
              onChange={e=>update({...scene,seconds:constrain(Number(e.target.value),5,3600)})}/></label>
            {scene.kind==='theme'&&<label>Widget<select value={layer??''} onChange={e=>{setLayer(e.target.value===''?undefined:Number(e.target.value));setLive(false);}}>
              <option value="">Chọn trên canvas</option>{theme?.widgets.map((widget,i)=><option key={i} value={i}>{widget.name}</option>)}
            </select></label>}
            {(layer!==undefined||scene.kind==='media')&&<div className="studio-two">
              {(['x','y'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} (px)<input type="number" value={position(layer??0)[axis]}
                onChange={e=>{const p=position(layer??0);setPosition(layer??0,axis==='x'?Number(e.target.value):p.x,axis==='y'?Number(e.target.value):p.y);}}/></label>)}
            </div>}
            {scene.kind==='media'&&<>
              <div className="studio-two">{(['width','height'] as const).map(key=><label key={key}>{key==='width'?'Rộng':'Cao'} (px)
                <input type="number" value={scene[key]} onChange={e=>update({...scene,[key]:constrain(Number(e.target.value),20,key==='width'?480:320)})}/></label>)}</div>
              <label>Cách đặt ảnh<select value={scene.fit} onChange={e=>update({...scene,fit:e.target.value as 'contain'|'cover'})}>
                <option value="contain">Vừa khung</option><option value="cover">Lấp đầy</option></select></label>
            </>}
            <div className="studio-inspector-actions">
              <button disabled={actual<=0} onClick={()=>move(actual,actual-1)} aria-label="Chuyển cảnh lên">↑</button>
              <button disabled={actual>=playlist.length-1} onClick={()=>move(actual,actual+1)} aria-label="Chuyển cảnh xuống">↓</button>
              <button onClick={()=>{edit({playlist:playlist.filter(item=>item.id!==scene.id)});pick('');}}>Bỏ cảnh</button>
            </div>
            {!settings.rotate&&<button disabled={scene.id===(settings.defaultScene??playlist[0]?.id)}
              onClick={()=>edit({defaultScene:scene.id})}>Đặt làm cảnh mặc định</button>}
          </div>:<p className="studio-empty">Chọn một cảnh để chỉnh bố cục.</p>}
        </section>
        <section className="studio-card studio-inspector" aria-label="Thiết lập màn hình">
          <div className="studio-card-head"><h3>Màn hình {name}</h3></div>
          <div className="studio-fields">
            {!playlist.length&&<>
              <label>Bố cục hiện tại<select value={settings.layout} onChange={e=>edit({layout:e.target.value as ScreenSettings['layout']})}>
                <option value="metrics">Thông số</option><option value="clock">Đồng hồ</option><option value="message">Thông điệp</option>
              </select></label>
              <label>Tiêu đề<input value={settings.title} maxLength={80} onChange={e=>edit({title:e.target.value})}/></label>
              <label>Thông điệp<input value={settings.message} maxLength={80} onChange={e=>edit({message:e.target.value})}/></label>
            </>}
            <label>Độ sáng <strong>{settings.brightness}%</strong><input type="range" min={5} max={100} value={settings.brightness}
              onChange={e=>edit({brightness:Number(e.target.value)})}/></label>
            <label className="studio-toggle"><input type="checkbox" checked={settings.flipped} onChange={e=>edit({flipped:e.target.checked})}/>Xoay 180°</label>
            <label className="studio-toggle"><input type="checkbox" checked={settings.enabled} onChange={e=>edit({enabled:e.target.checked})}/>Bật màn hình</label>
          </div>
        </section>
      </aside>
    </div>
  </>;
}
