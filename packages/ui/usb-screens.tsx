import { useEffect,useRef,useState,type ChangeEvent,type DragEvent,type PointerEvent } from 'react';
import { api } from './api.js';
import type { DeviceSharing } from './device-display.js';
import { igam3Hosts,type Igam3Id } from '../contracts/igam3-hosts.js';
import { emberThemes,screenAppDefaults,screenApps,screenAssetBytes,screenDefaults,type ScreenApp,type ScreenAsset,type ScreenOverlay,type ScreenRender,type ScreenScene,type ScreenSettings,type ScreenSnapshot } from '../contracts/usb-screen.js';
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
type Widget={type:string;name:string;x:number;y:number;w?:number;h?:number;color?:string;colors?:string[];angle?:number;stroke?:string;
  track?:string;radius?:number;text?:string;size?:number;weight?:number;align?:string;thickness?:number;segments?:number;
  sweep?:number;start?:number;spacing?:number;stretch?:number;mode?:string;points?:number;gap?:number;sensor?:string;min?:number;max?:number};
type Theme={name:string;font:string;bg:string;palette:Record<string,string>;widgets:Widget[]};
const themes:Record<ThemeName,Theme>={studio,ember,aurora,clock,cores,latte,mono,neon,terminal};
const labels={DISPLAYING:'Đang hiển thị',OFF:'Đã tắt',DISCONNECTED:'Mất kết nối USB',ERROR:'Lỗi gửi khung USB'};
const appLabels={claude:'Claude Code',codex:'Codex',antigravity:'Antigravity',music:'Spotify / Nhạc'};
const appDetails={claude:'Token, chi phí phiên và hạn mức khi có dữ liệu.',codex:'Token phiên và hạn mức quan sát được.',
  antigravity:'Token, ngữ cảnh và hạn mức từ status line của CLI.',music:'Bài hát, nghệ sĩ và tiến độ từ trình phát trên Ubuntu.'};
const readingClock=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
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

function artwork(w:Widget,t:Theme,key:string) {
  const width=w.w??1,height=w.h??1,c=color(t,w.colors?.[0]??w.color),track=color(t,w.track??'track');
  const mode=w.mode?.split(' ')??[];
  const family=t.font==='Bahnschrift'?(w.stretch&&w.stretch<5?'Ember Barlow Condensed':'Ember Barlow'):
    t.font==='JetBrains Mono'?'Ember JetBrains Mono':'Ember Inter';
  if (w.type==='text') {
    const label=w.text?.replace(/\{([^}:]+)[^}]*\}(%|°| GHz| W| GB VRAM| GB)?/g,(_,k:string,unit:string)=>
      sample[k]&&sample[k]!=='—'?sample[k]+(unit??''):'-').replace('Disk C:','Disk /');
    const align=w.align==='right'?1:w.align==='center'?.5:0;
    return <text x={(w.w??0)*align} y={(w.size??12)*.72} fill={c} textAnchor={align===1?'end':align?'middle':'start'}
      fontFamily={family} fontSize={w.size??12} fontWeight={w.weight??400} letterSpacing={w.spacing??0}>
      {mode.includes('upper')?label?.toUpperCase():label}</text>;
  }
  if (w.type==='glow') return <ellipse cx={width/2} cy={height/2} rx={width/2} ry={height/2} fill={c}/>;
  if (w.type==='gauge') {
    const thick=w.thickness??10,r=Math.max(1,(Math.min(width,height)-thick)/2),sweep=(w.sweep??270)/3.6;
    const start=w.start??135,segments=w.segments??0, gap=(w.gap??3)/3.6;
    const number=w.sensor==='time.sec'?26:Number(sample[w.sensor??'']);
    const fraction=Number.isFinite(number)?Math.min(1,Math.max(0,(number-(w.min??0))/((w.max??100)-(w.min??0)))):0;
    const arc=(i:number,length:number,paint:string)=>length>0&&<circle key={i} cx={width/2} cy={height/2} r={r} pathLength={100}
      fill="none" stroke={paint} strokeWidth={thick} strokeLinecap={segments||mode.includes('flat')?'butt':'round'}
      strokeDasharray={length+' 100'} transform={'rotate('+(start+i*3.6)+' '+width/2+' '+height/2+')'}/>;
    const size=(sweep-gap*(sweep>=100?segments:segments-1))/Math.max(1,segments);
    return segments?<>{Array.from({length:segments},(_,i)=>{const position=i*(gap+size);return <g key={i}>
      {arc(position,size,track)}{arc(position,Math.max(0,Math.min(1,fraction*segments-i))*size,color(t,w.colors?.[Math.min((w.colors?.length??1)-1,Math.floor(i*(w.colors?.length??1)/segments))]??w.color))}
    </g>;})}</>:<>{arc(0,sweep,track)}{arc(0,sweep*fraction,c)}</>;
  }
  if (w.type==='graph') return <polyline points={[.75,.76,.43,.58,.72,.24,.35,.55,.47,.77,.68,.26,.38,.60,.62].map((v,i)=>
    (width*i/14)+','+(height*v)).join(' ')} fill="none" stroke={c} strokeWidth={w.thickness??2}/>;
  if (w.type==='cores') return <>{[.7,.39,.62,.5].map((v,i)=><rect key={i} x={i*width/4} y={height*(1-v)}
    width={width/4-7} height={height*v} rx={w.radius} fill={c}/>)}</>;
  if (w.type==='icon') return <text y={w.size??12} fill={c} fontSize={w.size??12}>↕</text>;
  const colors=w.colors??[], angle=(w.angle??90)*Math.PI/180;
  const fill=colors.length>1?'url(#'+key+')':c;
  return <>{colors.length>1&&<defs><linearGradient id={key} x1={.5-Math.cos(angle)/2} x2={.5+Math.cos(angle)/2}
    y1={.5-Math.sin(angle)/2} y2={.5+Math.sin(angle)/2}>
    {colors.map((value,i)=><stop key={i} offset={i/(colors.length-1)} stopColor={color(t,value)}/>)}</linearGradient></defs>}
    <rect width={width} height={height} rx={w.radius}
      fill={w.type==='bar'?track:w.color||w.colors?fill:'none'} stroke={w.stroke?color(t,w.stroke):undefined}/>
    {w.type==='bar'&&<rect width={width*.62} height={height} rx={w.radius} fill={fill}/>}</>;
}

function widgetBox(w:Widget) {
  const size=w.size??12,text=w.type==='text',width=w.w??(text?Math.min(240,Math.max(24,(w.text?.length??4)*size*.6)):size);
  const left=text&&!w.w?(w.align==='right'?-width:w.align==='center'?-width/2:0):0;
  return {left,width,height:w.h??size+5};
}

export function UsbScreens({sharing}:{sharing:DeviceSharing}) {
  const [node,setNode]=useState<Igam3Id>(igam3Hosts[0].id);
  const [live,setLive]=useState(false);
  return <section className="screen-studio">
    <header className="studio-header">
      <div><h2>Trình chỉnh màn hình</h2><p>Chọn máy để quản lý nội dung trên màn hình 480 × 320.</p></div>
      <div className="studio-switch" aria-label="Chọn máy">
        {igam3Hosts.map(({id,label,hostname})=>
          <button key={id} title={hostname} aria-pressed={node===id} onClick={()=>setNode(id)}>{label}</button>)}
      </div>
    </header>
    <section className="studio-card">
      <div className="studio-card-head">
        <div><h3>Thiết bị đang dùng DotoApp</h3>
          <small>{sharing.desktop?'CPU, RAM, ổ đĩa và màn hình của thiết bị này.':
            'Trình duyệt chia sẻ hệ điều hành, kích thước màn hình, số luồng CPU và RAM ước tính nếu có.'}</small>
          {sharing.node&&<p role="status">Đang chia sẻ tới {igam3Hosts.find(host=>host.id===sharing.node)?.label}.</p>}
          {sharing.error&&<p className="error" role="alert">{sharing.error}</p>}
        </div>
        <button className="primary" disabled={sharing.busy} onClick={()=>{
          if (sharing.node!==node) setLive(true);
          void sharing.change(node);
        }}>{sharing.node===node?'Dừng chia sẻ':'Chiếu thông số lên '+igam3Hosts.find(host=>host.id===node)?.label}</button>
      </div>
    </section>
    {igam3Hosts.map(({id,label})=><div key={id} hidden={node!==id}>
      <UsbScreen node={id} name={label} active={node===id} live={live} setLive={setLive}/>
    </div>)}
  </section>;
}

function UsbScreen({node,name,active,live,setLive}:{node:Igam3Id;name:string;active:boolean;live:boolean;setLive:(value:boolean)=>void}) {
  const route='/usb-screens/'+node;
  const [current,setCurrent]=useState<ScreenSnapshot>();
  const [assets,setAssets]=useState<ScreenAsset[]>([]);
  const [draft,setDraft]=useState<ScreenSettings>();
  const [selected,setSelected]=useState('');
  const [layer,setLayer]=useState<number>();
  const [canvas,setCanvas]=useState<{key:string;scene?:string;preview:string}>();
  const [canvasError,setCanvasError]=useState('');
  const [library,setLibrary]=useState<'theme'|'media'>('theme');
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState('');
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{index:number;dx:number;dy:number;resize:boolean;startX:number;startY:number;width:number;height:number;scale:number}>(undefined);
  const picker=useRef<HTMLInputElement>(null);
  const settings=draft??current?.settings??screenDefaults;
  const appConfig=settings.apps??screenAppDefaults;
  const playlist=settings.playlist??[];
  const status=current?.status;
  const scene=playlist.find(item=>item.id===selected)??(!draft&&status?.applied?.playlist?.length?
    playlist.find(item=>item.id===status.scene):undefined)??playlist.find(item=>item.id===settings.defaultScene)??playlist[0];
  const theme=scene?.kind==='theme'?themes[scene.theme]:undefined;
  const actual=playlist.indexOf(scene!);
  const trial=status?.trialUntil&&status.trialUntil>Date.now();
  const pending=!trial&&status?.applied&&JSON.stringify(status.applied)!==JSON.stringify(current?.settings);
  const defaultSeconds=settings.defaultSeconds??60;
  const overlay=scene?.kind==='media'&&layer!==undefined?scene.overlays?.[layer]:undefined;
  const exact=!!current?.preview&&status?.state==='DISPLAYING'&&!status.app&&!status.deviceActive&&!draft&&!pending&&!trial&&
    (status.scene??undefined)===scene?.id;
  const renderKey=!active||!current||live||exact?'':JSON.stringify({
    scene,settings:{enabled:true,layout:settings.layout,theme:settings.theme,title:settings.title,message:settings.message,
      brightness:settings.brightness,flipped:settings.flipped},
  } satisfies ScreenRender);
  const canvasFrame=exact?current?.preview:canvas&&canvas.scene===scene?.id?canvas.preview:
    status&&!status.app&&!status.deviceActive&&(status.scene??undefined)===scene?.id?current?.preview:undefined;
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
    const timer=window.setInterval(()=>void poll(),2000);
    return ()=>{running=false;window.clearInterval(timer);};
  },[route,active]);
  useEffect(()=>{
    if (!renderKey) return;
    const controller=new AbortController();
    let busy=false;
    function draw() {
      if (busy) return;
      busy=true;
      const input=JSON.parse(renderKey) as ScreenRender;
      void api<{preview:string}>(route+'/render',input,controller.signal).then(value=>{
        if (!controller.signal.aborted) {setCanvas({key:renderKey,scene:input.scene?.id,preview:value.preview});setCanvasError('');}
      }).catch(reason=>{if (!controller.signal.aborted&&reason.status!==409) setCanvasError(reason.message);})
        .finally(()=>{busy=false;});
    }
    const first=window.setTimeout(draw,150);
    const timer=window.setInterval(draw,2000);
    return ()=>{controller.abort();window.clearTimeout(first);window.clearInterval(timer);};
  },[route,renderKey]);
  useEffect(()=>{
    drag.current=undefined;
    setLayer(undefined);
  },[scene?.id]);
  function edit(update:Partial<ScreenSettings>) {setDraft({...settings,...update});}
  function updateApps(update:Partial<typeof appConfig>) {edit({apps:{...appConfig,...update}});}
  function pick(id:string) {setSelected(id);setLayer(undefined);setLive(false);}
  function add(next:ScreenScene) {
    if (settings.rotate&&playlist.length>=20) {setError('Danh sách phát đã đủ 20 cảnh.');return;}
    edit(settings.rotate?{playlist:[...playlist,next]}:{playlist:[next,...playlist.filter(item=>item.id!==scene?.id)].slice(0,20),defaultScene:next.id});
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
      add({kind:'media',id:crypto.randomUUID(),asset:item.id,x:0,y:0,width:480,height:320,fit:'contain'});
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
  async function preview(cancel=false,app?:ScreenApp) {
    setBusy('Đang gửi…');setError('');
    try {
      await api(route+'/trial',{settings:cancel?null:{...settings,...(app?{enabled:true}:{}),
        ...(scene?{defaultScene:scene.id,rotate:false}:{})},app});
      setLive(!cancel);
    } catch (err) {setError((err as Error).message);}
    finally {setBusy('');}
  }
  function point(e:PointerEvent) {
    const bounds=svg.current!.getBoundingClientRect();
    return {x:(e.clientX-bounds.left)*480/bounds.width,y:(e.clientY-bounds.top)*320/bounds.height};
  }
  function position(index:number) {
    if (scene?.kind==='media') return scene.overlays?.[index]??scene;
    return scene?.kind==='theme'&&(scene.positions[String(index)]??theme?.widgets[index])||{x:0,y:0};
  }
  function start(e:PointerEvent<SVGElement>,index:number,resize=false) {
    if (e.button!==0||busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation();
    const p=point(e),origin=position(index);
    const shape=theme?.widgets[index]?widgetBox(theme.widgets[index]!):scene?.kind==='media'?(scene.overlays?.[index]??scene):{width:64,height:32};
    const scale=scene?.kind==='theme'?scene.positions[index]?.scale??1:1;
    drag.current={index,dx:p.x-origin.x,dy:p.y-origin.y,startX:p.x,startY:p.y,width:shape.width,height:shape.height,scale,resize};
    setLayer(index);
  }
  function setPosition(index:number,x:number,y:number) {
    const pos={x:constrain(x,-480,480),y:constrain(y,-320,320)};
    if (scene?.kind==='theme') update({...scene,positions:{...scene.positions,[index]:{...scene.positions[index],...pos}}});
    if (scene?.kind==='media') {
      if (index===-1) update({...scene,...pos});
      else changeOverlay(index,pos);
    }
  }
  function changeOverlay(index:number,fields:Partial<ScreenOverlay>) {
    if (scene?.kind==='media') update({...scene,overlays:scene.overlays?.map((item,i)=>index===i?{...item,...fields}:item)});
  }
  function addOverlay(kind:ScreenOverlay['kind']) {
    if (scene?.kind!=='media'||(scene.overlays?.length??0)>=8) return;
    setLayer(scene.overlays?.length??0);
    update({...scene,overlays:[...(scene.overlays??[]),{id:crypto.randomUUID(),kind,
      text:kind==='text'?'Chữ mới':'',x:24,y:kind==='text'?24:68,width:220,height:30,color:'#ffffff'}]});
    setLive(false);
  }
  function dragging(e:PointerEvent) {
    if (!drag.current) return;
    const {index,dx,dy,resize,width,height,startX,startY,scale}=drag.current,p=point(e);
    if (resize&&scene) {
      if (scene.kind==='theme') {
        const next=Math.min(2,Math.max(.2,scale+((p.x-startX)*width+(p.y-startY)*height)/(width**2+height**2)));
        const pos=position(index);
        update({...scene,positions:{...scene.positions,[index]:{x:pos.x,y:pos.y,scale:Math.round(next*100)/100}}});
      } else {
        const size={width:constrain(width+p.x-startX,20,480),height:constrain(height+p.y-startY,20,320)};
        if (index===-1) update({...scene,...size});
        else changeOverlay(index,size);
      }
      return;
    }
    setPosition(index,p.x-dx,p.y-dy);
  }
  return <>
    <div className="studio-toolbar">
      <span className={'studio-state '+(status?.state==='DISPLAYING'?'is-live':'')} role="status">{loadError||
        (trial?'Đang xem thử trên USB':pending?'Đang áp dụng':status?labels[status.state]:current?'Đang chờ tín hiệu':'Đang tải…')}</span>
      <div className="row-actions">
        <button disabled={!draft||!!busy} onClick={()=>{setDraft(undefined);setSelected('');setLayer(undefined);}}>Bỏ chỉnh sửa</button>
        <button disabled={!current||!!busy||!!loadError} onClick={()=>void preview(!!trial)}>{trial?'Kết thúc xem thử':'Xem thử trên USB · 60 giây'}</button>
        <button className="primary" disabled={!draft||!!busy||!!loadError} onClick={()=>void apply()}>{busy||'Lưu & áp dụng · '+name}</button>
      </div>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    <details className="studio-card app-screens">
      <summary><strong>Màn hình ứng dụng</strong><span>{appConfig.auto?'Tự chuyển · ':''}{appConfig.sources.length} nguồn đã chọn</span></summary>
      <div className="app-screens-body">
        <div className="app-screen-grid">{screenApps.map(app=>{
          const readiness=status?.appSources?.[app];
          const reading=status?.appReadings?.[app];
          const origin=reading?.origin==='local'?name:igam3Hosts.find(item=>item.id!==node)?.label;
          return <div key={app} className="app-screen-option">
            <label className="studio-toggle"><input type="checkbox" disabled={!current||!!busy}
              checked={appConfig.sources.includes(app)} onChange={event=>updateApps({
                sources:event.target.checked?[...appConfig.sources,app]:appConfig.sources.filter(item=>item!==app)})}/>{appLabels[app]}</label>
            <p>{appDetails[app]}</p>
            <div className="app-screen-meta">
              <small>{readiness==='limited'?'Đã chạm hạn mức':status?.app===app?'Đang hiển thị':readiness==='available'?'Có dữ liệu gần đây':
                readiness==='idle'?'Có dữ liệu cũ':readiness==='missing'?'Chưa có dữ liệu':'Chưa kiểm tra'}</small>
              <button disabled={!current||!!busy||!!loadError} onClick={()=>void preview(false,app)}>Xem thử</button>
            </div>
            {reading&&<small>{origin} · {readingClock.format(reading.at*1000)}</small>}
          </div>;
        })}</div>
        <div className="app-screen-timing">
          <label className="studio-toggle"><input type="checkbox" checked={appConfig.auto} disabled={!current||!!busy}
            onChange={event=>updateApps({auto:event.target.checked})}/>Tự chuyển khi ứng dụng có dữ liệu</label>
          {appConfig.auto&&(['themeSeconds','appSeconds'] as const).map(field=><label key={field}>
            {field==='themeSeconds'?'Theme (giây)':'Mỗi ứng dụng (giây)'}
            <input type="number" min={5} max={3600} value={appConfig[field]} onChange={event=>updateApps({
              [field]:constrain(Number(event.target.value),5,3600)})}/></label>)}
        </div>
      </div>
    </details>
    <div className="studio-grid">
      <section className="studio-card studio-library">
          <div className="studio-card-head"><h3>Thư viện</h3>
          <div className="studio-switch"><button aria-pressed={library==='theme'} onClick={()=>setLibrary('theme')}>Theme Ember</button>
            <button aria-pressed={library==='media'} onClick={()=>setLibrary('media')}>Ảnh & GIF</button></div>
        </div>
        {library==='theme'?<div className="studio-themes">{emberThemes.map(key=><button key={key} disabled={!current||!!busy}
          aria-label={'Thêm theme '+themes[key].name}
          onClick={()=>add({kind:'theme',id:crypto.randomUUID(),theme:key,positions:{}})}>
          <svg aria-hidden="true" viewBox="0 0 480 320" style={{background:themes[key].bg}}>
            {themes[key].widgets.map((w,i)=><g key={i} transform={'translate('+w.x+' '+w.y+')'}>{artwork(w,themes[key],node+'-library-'+key+'-'+i)}</g>)}
          </svg><span>{themes[key].name}</span></button>)}</div>:
          <div className="studio-media" onDragOver={e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault();}} onDrop={fileDrop}>
            <input ref={picker} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e:ChangeEvent<HTMLInputElement>)=>{void upload(e.target.files?.[0]);e.target.value='';}}/>
            <button className="studio-upload" disabled={!current||!!busy||!!loadError} onClick={()=>picker.current?.click()}>
              <strong>＋ Tải ảnh hoặc GIF</strong><small>Kéo tệp vào đây · tối đa 1,4 MB</small></button>
            {assets.map(item=><button key={item.id} disabled={!!busy} onClick={()=>add({kind:'media',id:crypto.randomUUID(),
              asset:item.id,x:0,y:0,width:480,height:320,fit:'contain'})}>
              <img src={imageUrl(item)} alt=""/><span>{item.name}</span>{item.frames>1&&<small>GIF</small>}</button>)}
          </div>}
      </section>
      <div className="studio-center">
        <section className="studio-card">
          <div className="studio-card-head"><h3>Khung hình</h3><div className="studio-switch">
            <button aria-pressed={!live} onClick={()=>setLive(false)}>Chỉnh sửa</button>
            <button aria-pressed={live} onClick={()=>setLive(true)}>Đang phát</button>
          </div></div>
          {scene?.kind==='media'&&!live&&<div className="studio-overlay-controls">
            <button onClick={()=>addOverlay('text')} disabled={(scene.overlays?.length??0)>=8}>＋ Chữ</button>
            <button onClick={()=>addOverlay('clock')} disabled={(scene.overlays?.length??0)>=8}>＋ Đồng hồ</button>
          </div>}
          <div className="studio-stage">
            {live?current?.preview?<img alt={'Khung hình USB '+name} src={'data:image/png;base64,'+current.preview}/>:<p>Chưa có khung hình</p>:
              <svg ref={svg} viewBox="0 0 480 320" aria-label="Canvas bố cục" className="studio-canvas"
                onPointerMove={dragging} onPointerCancel={()=>{drag.current=undefined;}} onPointerUp={()=>{drag.current=undefined;}}
                style={{background:theme?.bg??'#0a0c13'}}>
                {canvasFrame?<image data-testid="node-rendered-canvas" width="480" height="320" href={'data:image/png;base64,'+canvasFrame}/>:
                  <text x="240" y="160" textAnchor="middle" fill="#c2cee5" fontSize="13">{canvasError||'Đang tải khung từ '+name+'…'}</text>}
                {theme?.widgets.map((w,i)=>{
                  const pos=position(i),{left,width,height}=widgetBox(w);
                  const scale=scene?.kind==='theme'?scene.positions[i]?.scale??1:1;
                  return <g key={i} transform={'translate('+pos.x+' '+pos.y+') scale('+scale+')'} onPointerDown={e=>start(e,i)}>
                    {(layer===i||w.type!=='glow')&&<rect x={left} width={width} height={height}
                      fill="transparent" stroke={layer===i?'#7df9d4':'transparent'} strokeWidth="1" strokeDasharray="4 3"/>}
                  </g>;
                })}
                {scene?.kind==='media'&&<g onPointerDown={e=>start(e,-1)}>
                  <rect x={scene.x} y={scene.y} width={scene.width} height={scene.height} fill="transparent" stroke="#7df9d4"
                    strokeDasharray="4 3"/>
                </g>}
                {scene?.kind==='media'&&scene.overlays?.map((item,i)=><g key={item.id} onPointerDown={e=>start(e,i)}>
                  <rect x={item.x} y={item.y} width={item.width} height={item.height} fill="transparent"
                    stroke={layer===i?'#7df9d4':'transparent'} strokeDasharray="4 3"/>
                </g>)}
                {scene&&layer!==undefined&&(()=>{
                  const widget=theme?.widgets[layer], pos=position(layer);
                  const shape=widget?widgetBox(widget):scene.kind==='media'?overlay??scene:undefined;
                  if (!shape) return null;
                  const scale=scene.kind==='theme'?scene.positions[layer]?.scale??1:1;
                  const x=constrain(pos.x+(('left' in shape?shape.left:0)+shape.width)*scale,7,473);
                  const y=constrain(pos.y+shape.height*scale,7,313);
                  return <rect aria-label="Kéo góc để đổi kích thước" className="studio-resize" x={x-6} y={y-6} width="12" height="12"
                    rx="2" fill="#8deccb" stroke="#0a151d" strokeWidth="1.5" onPointerDown={e=>start(e,layer,true)}/>;
                })()}
              </svg>}
          </div>
          <footer className="studio-stage-foot"><span>480 × 320 px · {name}</span>
            <span>{live?'Khung gần nhất gửi qua USB':exact?'Cùng khung đang phát · kéo để chỉnh':
              canvasError|| (renderKey&&canvas?.key!==renderKey?'Đang vẽ khung chỉnh sửa':'Khung chỉnh sửa do máy vẽ')}</span>
            {!live&&selected&&<button onClick={()=>pick('')}>Theo cảnh đang phát</button>}
          </footer>
        </section>
        <section className="studio-card">
          <div className="studio-card-head"><h3>Danh sách phát {settings.rotate&&<small>{playlist.length}</small>}</h3>
            <label className="studio-toggle"><input type="checkbox" checked={settings.rotate??false}
              onChange={e=>edit({rotate:e.target.checked,defaultScene:scene?.id??settings.defaultScene})}/>Bật danh sách phát</label>
          </div>
          {settings.rotate&&!playlist.length&&<p className="studio-empty">Chọn nội dung từ thư viện để thêm cảnh đầu tiên.</p>}
          {settings.rotate&&<ol className="studio-queue">{playlist.map((item,i)=><li key={item.id} draggable
            onDragStart={e=>e.dataTransfer.setData('application/x-doto-scene',String(i))}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('application/x-doto-scene');if(from) move(Number(from),i);}}>
            <button aria-pressed={scene?.id===item.id} onClick={()=>pick(item.id)}>
              <span>{item.kind==='theme'?themes[item.theme].name:assets.find(a=>a.id===item.asset)?.name??'Ảnh'}</span>
              <small>{status?.scene===item.id?'Đang phát · ':''}{item.seconds??defaultSeconds} giây</small></button>
          </li>)}</ol>}
        </section>
      </div>
      <aside>
        <section className="studio-card studio-inspector" aria-label="Thuộc tính cảnh">
          <div className="studio-card-head"><h3>Thuộc tính cảnh</h3></div>
          {scene?<div className="studio-fields">
            {settings.rotate&&<label>Thời lượng cảnh (giây)<input type="number" min="5" max="3600" placeholder={String(defaultSeconds)}
              value={scene.seconds??''} onChange={e=>update({...scene,seconds:e.target.value?constrain(Number(e.target.value),5,3600):undefined})}/></label>}
            {scene.kind==='theme'&&<label>Widget<select value={layer??''} onChange={e=>{setLayer(e.target.value===''?undefined:Number(e.target.value));setLive(false);}}>
              <option value="">Chọn trên canvas</option>{theme?.widgets.map((widget,i)=><option key={i} value={i}>{widget.name}</option>)}
            </select></label>}
            {(layer!==undefined||scene.kind==='media')&&<div className="studio-two">
              {(['x','y'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} (px)<input type="number" value={position(layer??-1)[axis]}
                onChange={e=>{const p=position(layer??-1);setPosition(layer??-1,axis==='x'?Number(e.target.value):p.x,axis==='y'?Number(e.target.value):p.y);}}/></label>)}
            </div>}
            {scene.kind==='media'&&<>
              <label>Lớp<select value={layer??-1} onChange={e=>{setLayer(Number(e.target.value));setLive(false);}}>
                <option value={-1}>Ảnh hoặc GIF</option>{scene.overlays?.map((item,i)=><option key={item.id} value={i}>
                  {item.kind==='clock'?'Đồng hồ':item.text||'Chữ'}</option>)}</select></label>
              {overlay&&layer!==undefined&&<>
                {overlay.kind==='text'&&<label>Nội dung chữ<input value={overlay.text} maxLength={80}
                  onChange={e=>changeOverlay(layer,{text:e.target.value})}/></label>}
                <label>Màu chữ<input type="color" value={overlay.color} onChange={e=>changeOverlay(layer,{color:e.target.value})}/></label>
                <button onClick={()=>{update({...scene,overlays:scene.overlays?.filter((_,i)=>i!==layer)});setLayer(-1);}}>Bỏ lớp phủ</button>
              </>}
              <div className="studio-two">{(['width','height'] as const).map(key=><label key={key}>{key==='width'?'Rộng':'Cao'} (px)
                <input type="number" value={(overlay??scene)[key]} onChange={e=>{
                  const size=constrain(Number(e.target.value),20,key==='width'?480:320);
                  if (overlay&&layer!==undefined) changeOverlay(layer,{[key]:size}); else update({...scene,[key]:size});
                }}/></label>)}</div>
              {!overlay&&<label>Cách đặt ảnh<select value={scene.fit} onChange={e=>update({...scene,fit:e.target.value as 'contain'|'cover'})}>
                <option value="contain">Vừa khung</option><option value="cover">Lấp đầy</option></select></label>}
            </>}
            <div className="studio-inspector-actions">
              {settings.rotate&&<>
                <button disabled={actual<=0} onClick={()=>move(actual,actual-1)} aria-label="Chuyển cảnh lên">↑</button>
                <button disabled={actual>=playlist.length-1} onClick={()=>move(actual,actual+1)} aria-label="Chuyển cảnh xuống">↓</button>
              </>}
              <button onClick={()=>{edit({playlist:playlist.filter(item=>item.id!==scene.id)});pick('');}}>Bỏ cảnh</button>
            </div>
            {!settings.rotate&&<button disabled={scene.id===(settings.defaultScene??playlist[0]?.id)}
              onClick={()=>edit({defaultScene:scene.id})}>Đặt làm cảnh mặc định</button>}
          </div>:<p className="studio-empty">Chọn một cảnh để chỉnh bố cục.</p>}
        </section>
        <section className="studio-card studio-inspector" aria-label="Thiết lập màn hình">
          <div className="studio-card-head"><h3>Màn hình {name}</h3></div>
          <div className="studio-fields">
            <label>Thời lượng mặc định (giây)<input type="number" min="5" max="3600" value={defaultSeconds}
              onChange={e=>edit({defaultSeconds:constrain(Number(e.target.value),5,3600)})}/></label>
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
