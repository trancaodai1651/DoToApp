import { useEffect,useRef,useState,type DragEvent,type KeyboardEvent } from 'react';
import { CanvasEditor } from './canvas-editor.js';
import { FrameLibrary,Thumbnail } from './frame-library.js';
import { Inspector } from './inspector.js';
import { ExportPanel } from './export-panel.js';
import { runBatch,importConcurrency } from './batch-processor.js';
import { inspectPhoto } from './product-importer.js';
import { useStudioProject } from './studio-project.js';
import { bundledFrames,defaults,moveItem,permittedImage,unframed,type Artwork,type Frame } from './studio-model.js';
import './studio.css';

type Tool='Khung'|'Sản phẩm'|'Nền'|'Các lớp';
const tools:Tool[]=['Khung','Sản phẩm','Nền','Các lớp'];
type History={undo:Artwork[][];redo:Artwork[][]};
const emptyHistory:History={undo:[],redo:[]};
const message=(error:unknown)=>error instanceof Error?error.message:String(error);

export default function ProductFrameStudio({account,desktop}:{account:string;desktop:boolean}) {
  const canRemoveBackground=__DOTO_DESKTOP_BUILD__&&desktop;
  const {storage,data,ready,status,failed,update}=useStudioProject(account);
  const [tool,setTool]=useState<Tool>('Khung');
  const [preferred,setPreferred]=useState(bundledFrames[0]!.id);
  const [auto,setAuto]=useState(false);
  const [checked,setChecked]=useState(new Set<string>());
  const [notice,setNotice]=useState('');
  const [job,setJob]=useState('');
  const [history,setHistory]=useState<History>(emptyHistory);
  const [retryFiles,setRetryFiles]=useState<{file:File;frame:boolean}[]>([]);
  const [zoom,setZoom]=useState(1);
  const [brush,setBrush]=useState<'restore'|'erase'|''>('');
  const [brushSize,setBrushSize]=useState(.06);
  const [before,setBefore]=useState(false);
  const [snap,setSnap]=useState(true);
  const [guides,setGuides]=useState(true);
  const [left,setLeft]=useState(true);
  const [right,setRight]=useState(true);
  const [fullscreen,setFullscreen]=useState(false);
  const [exporting,showExport]=useState(false);
  const [dragImage,setDragImage]=useState<string>();
  const operation=useRef<AbortController|null>(null);
  const section=useRef<HTMLDivElement>(null);
  const upload=useRef<HTMLInputElement>(null);
  const frames=[...bundledFrames.map(frame=>data.frames.find(saved=>saved.id===frame.id)??frame),
    ...data.frames.filter(frame=>!frame.image)].filter(frame=>!frame.hidden);
  const frameFor=(entry:Artwork)=>frames.find(frame=>frame.id===entry.frameId)??unframed;
  const item=data.items.find(entry=>entry.id===data.active)??data.items[0];
  const currentFrame=item?frameFor(item):frames.find(frame=>frame.id===preferred)??unframed;
  const selected=new Set(data.items.filter(entry=>checked.has(entry.id)).map(entry=>entry.id));
  const busy=Boolean(job);
  useEffect(()=>()=>operation.current?.abort(),[]);

  function start(label:string,run:(signal:AbortSignal,progress:(text:string)=>void)=>Promise<string>) {
    if (operation.current) return;
    const controller=new AbortController();
    operation.current=controller;
    setNotice('');
    setJob(label);
    void run(controller.signal,text=>{if(!controller.signal.aborted)setJob(text);}).then(setNotice,error=>{
      setNotice(controller.signal.aborted||error instanceof DOMException&&error.name==='AbortError'?'Đã hủy thao tác.':message(error));
    }).finally(()=>{operation.current=null;setJob('');});
  }
  async function matting(entries:Artwork[],signal:AbortSignal,progress:(text:string)=>void) {
    const removeBackground=__DOTO_DESKTOP_BUILD__?(await import('./background-removal.js')).removeBackground:undefined;
    if (!removeBackground) return 'Tính năng tách nền có trong DotoApp Desktop.';
    let success=0,errors=0;
    await runBatch(entries,1,signal,async(entry,index)=>{
      const prefix=(index+1)+'/'+entries.length+' · ';
      try {
        const blob=await storage.read(entry.id);
        if(!blob)throw new Error('Không tìm thấy ảnh gốc.');
        const alpha=await removeBackground(blob,text=>progress(prefix+text),signal);
        signal.throwIfAborted();
        await storage.put(entry.id+':matte',alpha);
        await update(state=>({...state,items:state.items.map(row=>row.id===entry.id?{...row,matte:true,error:undefined}:row)}));
        success++;
      } catch (error) {
        if(signal.aborted) return;
        errors++;
        void update(state=>({...state,items:state.items.map(row=>row.id===entry.id?{...row,error:message(error)}:row)}));
      }
    });
    return (signal.aborted?'Đã dừng. ':'')+'Đã tách nền '+success+'/'+entries.length+' ảnh'+(errors?', '+errors+' ảnh cần thử lại.':'.');
  }
  function applyMatting(entries:Artwork[]) {
    if (!canRemoveBackground||!entries.length) return;
    setHistory(emptyHistory);
    start('Đang chuẩn bị tách nền', (signal,progress)=>matting(entries,signal,progress));
  }
  function receive(files:File[],asFrame=false) {
    if (!ready||!files.length||operation.current) return;
    const selectedFrame=item?currentFrame.id:preferred;
    start(asFrame?'Đang nhập khung':'Đang nhập ảnh sản phẩm',async(signal,progress)=>{
      let done=0;
      const result=await runBatch(files,importConcurrency(),signal,async(file)=>{
        const {width,height,thumbnail,transparent}=await inspectPhoto(file);
        signal.throwIfAborted();
        const id=crypto.randomUUID();
        await storage.put(id,file);
        try { await storage.put(id+':thumb',thumbnail); }
        catch(error) {await storage.remove([id]).catch(()=>undefined);throw error;}
        return {id,name:file.name,width,height,transparent};
      },()=>progress('Đã đọc '+(++done)+'/'+files.length+' tệp'));
      const accepted=result.flatMap(row=>row?.status==='fulfilled'?[row.value]:[]);
      const rejected=files.flatMap((file,index)=>result[index]?.status==='rejected'?[{file,frame:asFrame}]:[]);
      setRetryFiles(current=>[...current.filter(saved=>!files.includes(saved.file)),...rejected]);
      if (asFrame&&accepted.length) {
        const added:Frame[]=accepted.map(({id,name,width,height,transparent})=>({
          id,name:name.replace(/\.[^.]+$/,'').slice(0,100)||'Khung mới',category:'Tùy chỉnh',
          width,height,opaque:!transparent,zone:{x:.12,y:.15,w:.76,h:.73},
        }));
        await update(state=>({...state,frames:[...state.frames,...added]}));
      }
      const imported:Artwork[]=asFrame?[]:accepted.map(({id,name,width,height})=>({
        id,name,width,height,frameId:selectedFrame,settings:{...defaults},matte:false,brushes:[],
      }));
      if(imported.length) {
        setHistory(emptyHistory);
        await update(state=>({...state,items:[...state.items,...imported],active:state.active??imported[0]?.id}));
      }
      const failure=result.find(row=>row?.status==='rejected');
      const info=(signal.aborted?'Đã dừng. ':'')+'Đã nhập '+accepted.length+'/'+files.length+' tệp'+
        (rejected.length?'. '+rejected.length+' tệp lỗi. '+(failure?.status==='rejected'?message(failure.reason):''):'.');
      return canRemoveBackground&&!asFrame&&auto&&imported.length&&!signal.aborted?info+' '+await matting(imported,signal,progress):info;
    });
  }
  function editItems(transform:(items:Artwork[])=>Artwork[]) {
    if(busy)return;
    setHistory(state=>({undo:[...state.undo.slice(-39),data.items],redo:[]}));
    void update(state=>({...state,items:transform(state.items)}));
  }
  function revise(entry:Artwork) {editItems(items=>items.map(row=>row.id===entry.id?entry:row));}
  function step(direction:'undo'|'redo') {
    const next=history[direction].at(-1);
    if (!next||busy) return;
    const other=direction==='undo'?'redo':'undo';
    setHistory({...history,[direction]:history[direction].slice(0,-1),[other]:[...history[other],data.items]});
    void update(state=>({...state,items:next}));
  }
  function shortcuts(e:KeyboardEvent<HTMLDivElement>) {
    const target=e.target as HTMLElement;
    if (target.matches('input, textarea, select, [contenteditable=true]')) return;
    if ((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      step(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo');
    }
    if (e.key==='Escape') {setFullscreen(false);setBrush('');setBefore(false);}
  }
  function setFrame(id:string,all:boolean) {
    if(!busy)setPreferred(id);
    if(item)editItems(items=>items.map(row=>all||row.id===item.id?{...row,frameId:id}:row));
  }
  function updateFrame(frame:Frame) {
    void update(state=>({...state,frames:[...state.frames.filter(row=>row.id!==frame.id),frame]}));
  }
  function removeFrame(id:string) {
    const old=frames.find(frame=>frame.id===id);
    if(!old||busy)return;
    setHistory(emptyHistory);
    if (preferred===id)setPreferred('plain');
    void update(state=>({...state,frames:[...state.frames.filter(frame=>frame.id!==id),...(old.image?[{...old,hidden:true}]:[])],
      items:state.items.map(entry=>entry.frameId===id?{...entry,frameId:'plain'}:entry)})).then(()=>{
        if(!old.image)return storage.remove([id,id+':thumb']);
      }).catch(error=>setNotice(message(error)));
  }
  function removeItems(ids:Set<string>) {
    if(!ids.size||busy||!window.confirm('Xóa '+ids.size+' ảnh khỏi phiên làm việc?')) return;
    setHistory(emptyHistory);
    setChecked(new Set());
    void update(state=>{
      const items=state.items.filter(entry=>!ids.has(entry.id));
      return {...state,items,active:state.active&&ids.has(state.active)?items[0]?.id:state.active};
    }).then(()=>storage.remove([...ids].flatMap(id=>[id,id+':thumb',id+':matte']))).catch(error=>setNotice(message(error)));
  }
  function reorder(id:string,target:string) {
    void update(state=>({...state,items:moveItem(state.items,id,target)}));
    setHistory(emptyHistory);
  }
  function dropped(event:DragEvent) {
    if(!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    receive(Array.from(event.dataTransfer.files));
  }
  function activate(id:string) {
    setBefore(false);
    setBrush('');
    void update(state=>({...state,active:id}));
  }

  return <div ref={section} tabIndex={-1} className={'frame-studio'+(fullscreen?' frame-studio-fullscreen':'')}
    onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();}} onDrop={dropped}
    onPaste={e=>{
      if((e.target as HTMLElement).matches('input, textarea, [contenteditable=true]'))return;
      const files=Array.from(e.clipboardData.files);
      if (files.length) {e.preventDefault();receive(files);}
    }} onKeyDown={shortcuts}>
    <div className="frame-studio-bar">
      <div className="frame-studio-row">
        <button type="button" className="primary" disabled={!ready||busy} onClick={()=>upload.current?.click()}>Nhập ảnh</button>
        <input ref={upload} type="file" accept={permittedImage} hidden multiple onChange={e=>{
          receive(Array.from(e.currentTarget.files??[]));e.currentTarget.value='';
        }}/>
        <button type="button" disabled={busy||!history.undo.length} onClick={()=>step('undo')}>Hoàn tác</button>
        <button type="button" disabled={busy||!history.redo.length} onClick={()=>step('redo')}>Làm lại</button>
        {canRemoveBackground&&<>
        <label className="frame-studio-check"><input type="checkbox" checked={auto} disabled={busy} onChange={e=>setAuto(e.target.checked)}/> Tách nền tự động</label>
        <button type="button" disabled={!item||busy||item.matte} onClick={()=>item&&applyMatting([item])}>{item?.error?'Thử tách nền lại':'Tách nền ảnh này'}</button>
        </>}
        <button type="button" disabled={!item||busy} aria-expanded={exporting} onClick={()=>showExport(!exporting)}>Xuất ảnh</button>
      </div>
      <div className="frame-studio-row">
        <button type="button" aria-expanded={left} onClick={()=>setLeft(!left)}>Công cụ</button>
        <button type="button" aria-expanded={right} onClick={()=>setRight(!right)}>Chỉnh sửa</button>
        <button type="button" aria-pressed={fullscreen} onClick={()=>{setFullscreen(!fullscreen);section.current?.focus();}}>
          {fullscreen?'Thu nhỏ':'Toàn màn hình'}</button>
      </div>
    </div>
    <div className="frame-studio-status" role={failed?'alert':'status'} aria-live="polite">
      <span>{job||notice||status}</span>{busy&&<button type="button" onClick={()=>{operation.current?.abort();setJob('Đang dừng sau ảnh hiện tại…');}}>Dừng</button>}
      {!busy&&retryFiles.length>0&&<button type="button" onClick={()=>receive(retryFiles.filter(row=>row.frame===retryFiles[0]?.frame).map(row=>row.file),retryFiles[0]?.frame)}>Thử lại tệp lỗi ({retryFiles.length})</button>}
      {!busy&&ready&&failed&&<button type="button" onClick={()=>void update(state=>({...state}))}>Lưu lại</button>}
    </div>
    {ready&&<div className={'frame-studio-workbench'+(!left?' frame-studio-hide-left':'')+(!right?' frame-studio-hide-right':'')}>
      {left&&<aside className="frame-studio-tools" aria-label="Công cụ ghép khung">
        <nav aria-label="Công cụ">{tools.map(option=><button type="button" key={option} aria-pressed={tool===option} onClick={()=>setTool(option)}>{option}</button>)}</nav>
        {tool==='Khung'&&<FrameLibrary frames={frames} storage={storage} frame={currentFrame} busy={busy}
          enabled apply={setFrame} edit={updateFrame} remove={removeFrame} importFiles={files=>receive(files,true)}/>}
        {tool==='Sản phẩm'&&<div className="frame-studio-field">
          {item&&<><strong>{item.name}</strong><small>{item.width} × {item.height} px</small></>}
          <button type="button" disabled={busy} onClick={()=>upload.current?.click()}>Thêm ảnh sản phẩm</button>
          {canRemoveBackground&&<>
          <button type="button" disabled={busy||!data.items.some(entry=>!entry.matte)}
            onClick={()=>applyMatting(data.items.filter(entry=>!entry.matte))}>Tách nền tất cả</button>
          <button type="button" disabled={busy||!data.items.some(entry=>selected.has(entry.id)&&!entry.matte)}
            onClick={()=>applyMatting(data.items.filter(entry=>selected.has(entry.id)&&!entry.matte))}>Tách nền ảnh đã chọn</button>
          </>}
        </div>}
        {tool==='Nền'&&item&&<div className="frame-studio-field">
          <label>Màu nền<input type="color" disabled={busy} value={item.settings.background||'#ffffff'}
            onChange={e=>revise({...item,settings:{...item.settings,background:e.target.value}})}/></label>
          <button type="button" disabled={busy} onClick={()=>revise({...item,settings:{...item.settings,background:''}})}>Dùng nền gốc của khung</button>
        </div>}
        {tool==='Các lớp'&&<ul className="frame-studio-layers">
          <li><span>Logo và trang trí</span><button type="button" disabled={!item||busy||!currentFrame.logo}
            aria-pressed={item?.settings.logo} onClick={()=>item&&revise({...item,settings:{...item.settings,logo:!item.settings.logo}})}>{item?.settings.logo?'Ẩn':'Hiện'}</button></li>
          <li><span>Viền khung</span><button type="button" disabled={!item||busy||currentFrame.id==='plain'}
            aria-pressed={item?.settings.border} onClick={()=>item&&revise({...item,settings:{...item.settings,border:!item.settings.border}})}>{item?.settings.border?'Ẩn':'Hiện'}</button></li>
          <li><span>Sản phẩm</span><small>Chỉnh trên canvas</small></li><li><span>Nền</span><small>Theo khung</small></li>
        </ul>}
      </aside>}
      <div className="frame-studio-preview">
        {item?<><div className="frame-studio-preview-bar">
          <strong title={item.name}>{item.name}</strong><small>{currentFrame.name}</small>
          <button type="button" aria-pressed={before} onClick={()=>setBefore(!before)}>{before?'Xem sau':'Xem trước'}</button>
          <label>Zoom <select value={zoom} onChange={e=>setZoom(Number(e.target.value))}>{[.5,.75,1,1.25,1.5,2].map(size=>
            <option key={size} value={size}>{size*100}%</option>)}</select></label>
          <label className="frame-studio-check"><input type="checkbox" checked={guides} onChange={e=>setGuides(e.target.checked)}/> Đường căn</label>
          <label className="frame-studio-check"><input type="checkbox" checked={snap} onChange={e=>setSnap(e.target.checked)}/> Hít tâm</label>
        </div>
        <CanvasEditor key={item.id+':'+currentFrame.id} item={item} frame={currentFrame} storage={storage} commit={revise}
          zoom={zoom} guides={guides} snap={snap} before={before} brush={brush} brushSize={brushSize}/>
        {item.error&&<p className="frame-studio-error" role="alert">{item.error}</p>}
        </>:<div className="frame-studio-empty">
          <Thumbnail storage={storage} id={currentFrame.id} url={currentFrame.thumb} label={currentFrame.name}/>
          <h2>Thả ảnh sản phẩm vào đây</h2><p>PNG, JPG hoặc WebP. Có thể dán ảnh đã sao chép.</p>
          <button type="button" className="primary" disabled={busy} onClick={()=>upload.current?.click()}>Chọn ảnh</button>
        </div>}
      </div>
      {right&&<aside className="frame-studio-inspector" aria-label="Chỉnh bố cục">
        {item&&<Inspector item={item} disabled={busy} change={revise} copy={()=>editItems(items=>items.map(entry=>({...entry,settings:{...item.settings}})))}
          canRemoveBackground={canRemoveBackground} brush={brush} chooseBrush={value=>{setBefore(false);setBrush(value);}} brushSize={brushSize} resizeBrush={setBrushSize}/>}
      </aside>}
    </div>}
    {data.items.length>0&&<div className="frame-studio-queue">
      <div className="frame-studio-row frame-studio-heading"><h2>Ảnh sản phẩm ({data.items.length})</h2>
        <button type="button" onClick={()=>setChecked(selected.size===data.items.length?new Set():new Set(data.items.map(entry=>entry.id)))}>
          {selected.size===data.items.length?'Bỏ chọn tất cả':'Chọn tất cả'}</button>
        <button type="button" disabled={!selected.size||busy} onClick={()=>removeItems(selected)}>Xóa đã chọn ({selected.size})</button>
        <button type="button" disabled={!item||busy} onClick={()=>item&&removeItems(new Set([item.id]))}>Xóa ảnh hiện tại</button>
        <button type="button" aria-label="Chuyển ảnh hiện tại về trước" disabled={busy||!item||data.items[0]?.id===item.id}
          onClick={()=>{if (item) {const target=data.items[data.items.indexOf(item)-1];if(target)reorder(item.id,target.id);}}}>←</button>
        <button type="button" aria-label="Chuyển ảnh hiện tại về sau" disabled={busy||!item||data.items.at(-1)?.id===item.id}
          onClick={()=>{if (item) {const target=data.items[data.items.indexOf(item)+1];if(target)reorder(item.id,target.id);}}}>→</button>
      </div>
      <ul className="frame-studio-queue-list">{data.items.map(entry=><li key={entry.id} draggable={!busy}
        onDragStart={e=>{setDragImage(entry.id);e.dataTransfer.setData('text/plain',entry.id);}}
        onDragEnd={()=>setDragImage(undefined)} onDragOver={e=>{if(dragImage)e.preventDefault();}}
        onDrop={e=>{if(dragImage) {e.preventDefault();reorder(dragImage,entry.id);setDragImage(undefined);}}}>
        <button type="button" aria-pressed={entry.id===item?.id} onClick={()=>activate(entry.id)} title={entry.name}>
          <Thumbnail storage={storage} id={entry.id} label=""/><span>{entry.name}</span>
          <small>{entry.error?'Cần thử lại':entry.matte?'Đã tách nền':'Ảnh gốc'}</small>
        </button>
        <label><input type="checkbox" aria-label={'Chọn '+entry.name} checked={selected.has(entry.id)}
          onChange={e=>{const state=new Set(checked);if(e.target.checked)state.add(entry.id);else state.delete(entry.id);setChecked(state);}}/></label>
      </li>)}</ul>
    </div>}
    {exporting&&item&&<ExportPanel item={item} items={data.items} selected={selected} frameFor={frameFor} storage={storage}
      desktop={desktop} busy={busy} start={start} notify={setNotice} close={()=>showExport(false)}/>}
  </div>;
}
