import { useEffect,useState } from 'react';
import { artworkFilename,chooseDesktopDirectory,desktopDirectory,download,folderPicker,makeZip,nativeOutput,
  renderExport,revealDirectory,writeToDirectory,type ExportOptions } from './export-engine.js';
import { exportDimensions,productBox,type Artwork,type Frame } from './studio-model.js';
import { runBatch } from './batch-processor.js';
import type { ProjectStorage } from './studio-storage.js';

type Props={item:Artwork;items:Artwork[];selected:Set<string>;frameFor:(item:Artwork)=>Frame;storage:ProjectStorage;
  desktop:boolean;busy:boolean;start:(label:string,fn:(signal:AbortSignal,progress:(message:string)=>void)=>Promise<string>)=>void;
  notify:(message:string)=>void;close:()=>void};
export function ExportPanel({item,items,selected,frameFor,storage,desktop,busy,start,notify,close}:Props) {
  const [scope,setScope]=useState('current');
  const [destination,setDestination]=useState(desktop?'desktop':'download');
  const [directory,setDirectory]=useState<string|null>(null);
  const [options,setOptions]=useState<ExportOptions>({
    preset:'native',width:2000,height:2000,format:'png',prefix:'',suffix:'',numbered:true,collision:'increment',
  });
  const change=(part:Partial<ExportOptions>)=>setOptions(current=>({...current,...part}));
  const queue=scope==='all'?items:scope==='selected'?items.filter(entry=>selected.has(entry.id)):[item];
  useEffect(()=>{
    if(desktop) void desktopDirectory().then(setDirectory).catch(()=>undefined);
  },[desktop]);
  function warn() {
    try {
      return queue.filter(entry=>{
        const frame=frameFor(entry);
        const size=exportDimensions(frame,options.preset,options.width,options.height);
        const target=Math.min(size.width/frame.width,size.height/frame.height);
        const box=productBox(entry,frame);
        return frame.id!=='plain'&&target>1.001||box.width*target>entry.width||box.height*target>entry.height;
      }).length;
    } catch { return 0; }
  }
  async function choose() {
    try {
      const path=await chooseDesktopDirectory();
      if(path) setDirectory(path);
    } catch(error) {notify(String(error));}
  }
  function exportImages() {
    start('Đang chuẩn bị xuất ảnh',async(signal,progress)=>{
      if (destination==='desktop'&&!directory) {
        const chosen=await chooseDesktopDirectory();
        if(!chosen) return 'Đã hủy chọn thư mục.';
        setDirectory(chosen);
      }
      const webFolder=destination==='folder'?await folderPicker()?.call(window):undefined;
      if (destination==='folder'&&!webFolder) throw new Error('Trình duyệt chưa hỗ trợ chọn thư mục.');
      for(const entry of queue) exportDimensions(frameFor(entry),options.preset,options.width,options.height);
      const zip=destination==='zip'||destination==='download'&&queue.length>1?makeZip():undefined;
      let count=0,skipped=0,done=0;
      try {
        const outcomes=await runBatch(queue,1,signal,async(entry,index)=>{
          const frame=frameFor(entry);
          const name=artworkFilename(entry,frame,index+1,options);
          progress('Đang xuất '+(index+1)+'/'+queue.length+' · '+entry.name);
          const blob=await renderExport(storage,entry,frame,options);
          signal.throwIfAborted();
          if(zip) { await zip.add(name,blob);return name; }
          if(destination==='desktop') return nativeOutput(name,blob,options.collision);
          if(webFolder) return writeToDirectory(webFolder,name,blob,options.collision);
          download(blob,name);
          return name;
        },result=>{
          done++;
          if (result.status==='fulfilled') {
            if(result.value) count++;else skipped++;
          }
        });
        if (signal.aborted) return zip?'Đã hủy xuất ZIP.':'Đã hủy sau khi xuất '+count+' ảnh.';
        if(zip&&count) download(zip.finish(),'doto-ghep-khung.zip');
        const failures=done-count-skipped;
        const error=outcomes.find(result=>result?.status==='rejected');
        return 'Đã xuất '+count+' ảnh'+(skipped?', bỏ qua '+skipped+' tệp trùng':'')+
          (failures?', '+failures+' ảnh lỗi. '+(error?.status==='rejected'?String(error.reason):'') : '.');
      } finally { zip?.cancel(); }
    });
  }
  const warning=warn();
  return <section className="frame-studio-export" aria-label="Tùy chọn xuất ảnh">
    <div className="frame-studio-row frame-studio-heading"><h2>Xuất ảnh</h2><button type="button" onClick={close}>Đóng</button></div>
    <fieldset disabled={busy}>
      <div className="frame-studio-fields">
        <label>Phạm vi<select aria-label="Phạm vi" value={scope} onChange={e=>setScope(e.target.value)}>
          <option value="current">Ảnh hiện tại</option><option value="selected" disabled={!selected.size}>Ảnh đã chọn ({selected.size})</option>
          <option value="all">Tất cả ({items.length})</option>
        </select></label>
        <label>Đích xuất<select aria-label="Đích xuất" value={destination} onChange={e=>setDestination(e.target.value)}>
          <option value="download">Tải ảnh hoặc ZIP khi xuất lô</option><option value="zip">Tải ZIP</option>
          {desktop?<option value="desktop">Thư mục trên máy</option>:Boolean(folderPicker())&&<option value="folder">Thư mục trên máy</option>}
        </select></label>
        <label>Định dạng<select aria-label="Định dạng" value={options.format} onChange={e=>change({format:e.target.value as ExportOptions['format']})}>
          <option value="png">PNG lossless</option><option value="jpeg">JPEG chất lượng 100</option><option value="webp">WebP lossless</option>
        </select></label>
        <label>Kích thước<select aria-label="Kích thước" value={options.preset} onChange={e=>change({preset:e.target.value})}>
          <option value="native">Theo kích thước khung</option>{[1080,2000,3000,4096].map(value=><option key={value} value={value}>{value} × {value}</option>)}
          <option value="custom">Tùy chỉnh</option>
        </select></label>
        {options.preset==='custom'&&<>
          <label>Rộng (px)<input type="number" min={64} max={8192} value={options.width||''} onChange={e=>change({width:Number(e.target.value)})}/></label>
          <label>Cao (px)<input type="number" min={64} max={8192} value={options.height||''} onChange={e=>change({height:Number(e.target.value)})}/></label>
        </>}
        <label>Tiền tố<input value={options.prefix} maxLength={40} onChange={e=>change({prefix:e.target.value})}/></label>
        <label>Hậu tố<input value={options.suffix} maxLength={40} onChange={e=>change({suffix:e.target.value})}/></label>
        {(destination==='desktop'||destination==='folder')&&<label>Tệp trùng tên<select value={options.collision} onChange={e=>change({collision:e.target.value as ExportOptions['collision']})}>
          <option value="increment">Tự tăng số</option><option value="skip">Bỏ qua</option><option value="replace">Ghi đè</option>
        </select></label>}
        <label className="frame-studio-check"><input type="checkbox" checked={options.numbered} onChange={e=>change({numbered:e.target.checked})}/> Đánh số</label>
      </div>
      {warning>0&&<p role="status">{warning} ảnh cần phóng lớn khung hoặc ảnh nguồn. Chi tiết gốc giới hạn độ nét.</p>}
      {destination==='desktop'&&<div className="frame-studio-row">
        <button type="button" onClick={()=>void choose()}>Chọn thư mục</button>
        <button type="button" disabled={!directory} onClick={()=>void revealDirectory().catch(error=>notify(String(error)))}>Mở thư mục</button>
        {directory&&<span className="frame-studio-path" title={directory}>{directory}</span>}
      </div>}
      {queue.length>30&&(destination==='zip'||destination==='download')&&<p>Với lô lớn, hãy chọn thư mục để ghi lần lượt từng ảnh.</p>}
      <button type="button" className="primary" disabled={!queue.length} onClick={exportImages}>Xuất {queue.length} ảnh</button>
    </fieldset>
  </section>;
}
