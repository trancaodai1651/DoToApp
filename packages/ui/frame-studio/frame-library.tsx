import { useEffect,useState,useRef } from 'react';
import { clamp,permittedImage,unframed,type Frame } from './studio-model.js';
import type { ProjectStorage } from './studio-storage.js';

export function Thumbnail({storage,id,url,label}:{storage:ProjectStorage;id:string;url?:string;label:string}) {
  const [source,setSource]=useState('');
  useEffect(()=>{
    if (url) return;
    let stale=false,download='';
    void storage.read(id+':thumb').then(blob=>{
      if (!stale&&blob) {download=URL.createObjectURL(blob);setSource(download);}
    }).catch(()=>undefined);
    return ()=>{stale=true;if(download)URL.revokeObjectURL(download);};
  },[storage,id,url]);
  return url||source?<img alt={label} src={url??source} loading="lazy" decoding="async" draggable="false"/>:<span aria-hidden="true">◇</span>;
}

type Props={frames:Frame[];storage:ProjectStorage;frame:Frame;enabled:boolean;busy:boolean;
  apply:(id:string,all:boolean)=>void;edit:(frame:Frame)=>void;remove:(id:string)=>void;importFiles:(files:File[])=>void};
export function FrameLibrary({frames,storage,frame,enabled,busy,apply,edit,remove,importFiles}:Props) {
  const [filter,setFilter]=useState('');
  const [category,setCategory]=useState('');
  const [favorite,setFavorite]=useState(false);
  const [editing,setEditing]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  const focused=frame;
  const all=[unframed,...frames];
  const categories=[...new Set(all.map(candidate=>candidate.category))];
  const matches=all.filter(candidate=>(!favorite||candidate.favorite)&&(!category||candidate.category===category)
    &&candidate.name.toLocaleLowerCase('vi').includes(filter.trim().toLocaleLowerCase('vi')));
  function alterZone(part:keyof Frame['zone'], value:number) {
    const zone={...focused.zone,[part]:clamp(value/100,.01,1)};
    zone.x=clamp(part==='x'?value/100:zone.x,0,.95);
    zone.y=clamp(part==='y'?value/100:zone.y,0,.95);
    zone.w=clamp(zone.w,.05,1-zone.x);
    zone.h=clamp(zone.h,.05,1-zone.y);
    const logo=focused.logo?{...focused.logo,h:Math.min(focused.logo.h,zone.y)}:undefined;
    edit({...focused,zone,logo});
  }
  return <>
    <div className="frame-studio-field"><label>Tìm khung<input type="search" value={filter} placeholder="Tên mẫu khung" onChange={e=>setFilter(e.target.value)}/></label></div>
    <div className="frame-studio-row">
      <select aria-label="Phân loại khung" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">Mọi phân loại</option>{categories.map(name=><option key={name}>{name}</option>)}
      </select>
      <button type="button" aria-pressed={favorite} title="Chỉ hiện khung yêu thích" onClick={()=>setFavorite(!favorite)}>★</button>
    </div>
    <div className="frame-studio-library" aria-label="Thư viện khung">
      {matches.map(option=><div className="frame-studio-tile" key={option.id}>
        <button type="button" className="frame-studio-tile-main" aria-pressed={focused.id===option.id}
          disabled={busy} onClick={()=>{setEditing(false);if(enabled)apply(option.id,false);}}>
          <Thumbnail storage={storage} id={option.id} url={option.thumb} label=""/>
          <span>{option.name}</span>
        </button>
        {option.id!=='plain'&&<button type="button" className="frame-studio-star" aria-label={(option.favorite?'Bỏ yêu thích ':'Yêu thích ')+option.name}
          aria-pressed={Boolean(option.favorite)} onClick={()=>edit({...option,favorite:!option.favorite})}>{option.favorite?'★':'☆'}</button>}
      </div>)}
      {!matches.length&&<p>Không tìm thấy khung.</p>}
    </div>
    <div className="frame-studio-row">
      <button type="button" disabled={!enabled||busy} onClick={()=>apply(focused.id,true)}>Áp dụng khung cho tất cả</button>
      <button type="button" disabled={busy} onClick={()=>file.current?.click()}>Thêm khung</button>
      <input ref={file} hidden type="file" accept={permittedImage} multiple onChange={e=>{
        importFiles(Array.from(e.currentTarget.files??[]));e.currentTarget.value='';
      }}/>
    </div>
    {focused.id!=='plain'&&<>
      <div className="frame-studio-row">
        <button type="button" aria-expanded={editing} onClick={()=>setEditing(!editing)}>Chỉnh thông tin khung</button>
        <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Xóa khung '+focused.name+' khỏi thư viện?'))remove(focused.id);}}>Xóa khung</button>
      </div>
      {editing&&<div className="frame-studio-field">
        <label>Tên khung<input value={focused.name} maxLength={100} onChange={e=>edit({...focused,name:e.target.value})}
          onBlur={()=>{if(!focused.name.trim())edit({...focused,name:'Khung chưa đặt tên'});}}/></label>
        <label>Phân loại<input value={focused.category} maxLength={50} onChange={e=>edit({...focused,category:e.target.value})}
          onBlur={()=>{if(!focused.category.trim())edit({...focused,category:'Tùy chỉnh'});}}/></label>
        <label className="frame-studio-check"><input type="checkbox" checked={focused.opaque} onChange={e=>edit({...focused,opaque:e.target.checked})}/> Nền kín, giữ họa tiết ngoài vùng đặt ảnh</label>
        <fieldset><legend>Vùng đặt ảnh (%)</legend><div className="frame-studio-fields">
          {([['x','Trái'],['y','Trên'],['w','Rộng'],['h','Cao']] as const).map(([key,label])=>
            <label key={key}>{label}<input type="number" min={key==='w'||key==='h'?5:0} max={100}
              value={Math.round(focused.zone[key]*100)} onChange={e=>{if(e.target.value!=='')alterZone(key,e.target.valueAsNumber);}}/></label>)}
        </div></fieldset>
        <label>Bảo vệ logo phía trên (%)<input type="number" min={0} max={Math.floor(focused.zone.y*100)}
          value={Math.round((focused.logo?.h??0)*100)} onChange={e=>{
            const h=clamp(e.target.valueAsNumber||0,0,focused.zone.y*100)/100;
            edit({...focused,logo:h?{x:focused.logo?.x??0,y:0,w:focused.logo?.w??1,h}:undefined});
          }}/></label>
      </div>}
    </>}
  </>;
}
