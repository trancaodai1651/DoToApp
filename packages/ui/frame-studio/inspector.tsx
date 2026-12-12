import { clamp,defaults,type Artwork,type Settings } from './studio-model.js';

type Props={item:Artwork;disabled:boolean;change:(next:Artwork)=>void;copy:()=>void;canRemoveBackground:boolean;
  brush:'restore'|'erase'|'';chooseBrush:(brush:'restore'|'erase'|'')=>void;brushSize:number;resizeBrush:(size:number)=>void};

export function Inspector({item,disabled,change,copy,canRemoveBackground,brush,chooseBrush,brushSize,resizeBrush}:Props) {
  const s=item.settings;
  const update=(part:Partial<Settings>)=>change({...item,settings:{...s,...part}});
  function scale(axis:'scaleX'|'scaleY',percent:number) {
    const current=clamp(percent/100,.05,5);
    if (!s.locked) {update({[axis]:current});return;}
    const other=axis==='scaleX'?'scaleY':'scaleX';
    update({[axis]:current,[other]:clamp(s[other]*current/s[axis],.05,5)});
  }
  return <fieldset disabled={disabled} className="frame-studio-inspector-field">
    <legend>Chỉnh sản phẩm</legend>
    <div className="frame-studio-fields">
      <label>X (%)<input type="number" min={-300} max={400} value={Math.round(s.x*1000)/10} onChange={e=>{if(e.target.value)update({x:clamp(e.target.valueAsNumber/100,-3,4)});}}/></label>
      <label>Y (%)<input type="number" min={-300} max={400} value={Math.round(s.y*1000)/10} onChange={e=>{if(e.target.value)update({y:clamp(e.target.valueAsNumber/100,-3,4)});}}/></label>
      <button type="button" onClick={()=>update({x:.5})}>Căn ngang</button>
      <button type="button" onClick={()=>update({y:.5})}>Căn dọc</button>
    </div>
    <label className="frame-studio-check"><input type="checkbox" checked={s.locked} onChange={e=>update({locked:e.target.checked})}/> Khóa tỷ lệ sản phẩm</label>
    <label>Tỷ lệ chiều rộng (%)<input type="range" min={5} max={500} value={Math.round(s.scaleX*100)}
      onChange={e=>scale('scaleX',e.target.valueAsNumber)}/></label>
    <div className="frame-studio-fields">
      <label>Rộng (%)<input type="number" min={5} max={500} value={Math.round(s.scaleX*100)} onChange={e=>{if(e.target.value)scale('scaleX',e.target.valueAsNumber);}}/></label>
      <label>Cao (%)<input type="number" min={5} max={500} readOnly={s.locked} value={Math.round(s.scaleY*100)} onChange={e=>{if(e.target.value)scale('scaleY',e.target.valueAsNumber);}}/></label>
    </div>
    <label>Xoay (°)<input type="number" min={-360} max={360} value={s.angle} onChange={e=>{if(e.target.value)update({angle:clamp(e.target.valueAsNumber,-360,360)});}}/></label>
    <div className="frame-studio-fields">
      <button type="button" aria-pressed={s.flipX} onClick={()=>update({flipX:!s.flipX})}>Lật ngang</button>
      <button type="button" aria-pressed={s.flipY} onClick={()=>update({flipY:!s.flipY})}>Lật dọc</button>
    </div>
    <label>Độ đậm {Math.round(s.opacity*100)}%<input type="range" min={0} max={100} value={Math.round(s.opacity*100)}
      onChange={e=>update({opacity:e.target.valueAsNumber/100})}/></label>
    <label>Đổ bóng {s.shadow} px<input type="range" min={0} max={100} value={s.shadow} onChange={e=>update({shadow:e.target.valueAsNumber})}/></label>
    {canRemoveBackground&&<details><summary>Sửa mặt nạ</summary>
      <div className="frame-studio-fields">
        <button type="button" aria-pressed={brush==='erase'} onClick={()=>chooseBrush(brush==='erase'?'':'erase')}>Cọ xóa</button>
        <button type="button" aria-pressed={brush==='restore'} onClick={()=>chooseBrush(brush==='restore'?'':'restore')}>Cọ phục hồi</button>
      </div>
      <label>Cỡ cọ {Math.round(brushSize*100)}%<input type="range" min={1} max={30} value={Math.round(brushSize*100)}
        onChange={e=>resizeBrush(e.target.valueAsNumber/100)}/></label>
      <button type="button" disabled={!item.matte&&!item.brushes.length} onClick={()=>{chooseBrush('');change({...item,matte:false,brushes:[]});}}>Dùng ảnh gốc</button>
    </details>}
    <button type="button" onClick={()=>change({...item,settings:{...defaults}})}>Đặt lại bố cục</button>
    <button type="button" onClick={copy}>Sao chép tùy chỉnh cho tất cả</button>
  </fieldset>;
}
