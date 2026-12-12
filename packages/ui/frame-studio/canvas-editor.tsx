import { useEffect,useRef,useState,type KeyboardEvent,type PointerEvent } from 'react';
import { handlePoint,loadRenderAssets,paintArtwork,strokePoint,type RenderAssets } from './canvas-renderer.js';
import { clamp,defaults,locateProduct,productBox,stagePoint,type Artwork,type Brush,type Frame } from './studio-model.js';
import type { ProjectStorage } from './studio-storage.js';

type Point={x:number;y:number};
type Gesture={pointer:number;start:Point;base:Artwork;kind:'move'|'resize'|'brush';brush?:Brush};
type Props={item:Artwork;frame:Frame;storage:ProjectStorage;commit:(next:Artwork)=>void;zoom:number;
  brush:'restore'|'erase'|'';brushSize:number;before:boolean;snap:boolean;guides:boolean};

export function CanvasEditor({item,frame,storage,commit,zoom,brush,brushSize,before,snap,guides}:Props) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const gesture=useRef<Gesture|undefined>(undefined);
  const pending=useRef<Artwork|undefined>(undefined);
  const [draft,setDraft]=useState<Artwork>();
  const [loaded,setLoaded]=useState<{key:string;assets:RenderAssets}>();
  const [error,setError]=useState('');
  const shown=draft??item;
  const assetKey=item.id+':'+frame.id+':'+item.matte;
  const previewWidth=Math.max(1,Math.round(840*frame.width/Math.max(frame.width,frame.height)));
  const previewHeight=Math.max(1,Math.round(840*frame.height/Math.max(frame.width,frame.height)));
  useEffect(()=>{
    let obsolete=false;
    let owned:RenderAssets|undefined;
    void loadRenderAssets(storage,item,frame,1000).then(assets=>{
      if (obsolete) assets.release();
      else { owned=assets;setLoaded({key:assetKey,assets});setError(''); }
    }).catch(reason=>{if(!obsolete)setError(String(reason));});
    return ()=>{obsolete=true;owned?.release();};
  // The asset key changes only when a different source, frame or AI mask is needed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[storage,assetKey]);
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d',{colorSpace:'srgb'});
    if (!ctx) return;
    if (loaded?.key!==assetKey) {ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);return;}
    const animation=requestAnimationFrame(()=>{
      try {paintArtwork(ctx,before?{...shown,settings:defaults}:shown,frame,loaded.assets,{before});}
      catch (reason) {setError(String(reason));}
    });
    return ()=>cancelAnimationFrame(animation);
  },[loaded,assetKey,shown,frame,before]);

  function canvasPoint(event:PointerEvent):Point {
    const rect=canvas.current!.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*frame.width/rect.width,y:(event.clientY-rect.top)*frame.height/rect.height};
  }
  function down(event:PointerEvent<HTMLElement>,resize=false) {
    if (event.button!==0||loaded?.key!==assetKey||before) return;
    const point=canvasPoint(event);
    const relative=locateProduct(item,frame,point.x,point.y);
    const onProduct=relative.x>=0&&relative.x<=1&&relative.y>=0&&relative.y<=1;
    if (!onProduct&&!resize) return;
    const kind=resize?'resize':brush?'brush':'move';
    const current:Gesture={pointer:event.pointerId,start:point,base:item,kind};
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current=current;
    if (kind==='brush') {
      current.brush={restore:brush==='restore',size:brushSize,points:[relative]};
      pending.current={...item,brushes:[...item.brushes,current.brush]};
      setDraft(pending.current);
    }
  }
  function move(event:PointerEvent<HTMLElement>) {
    const current=gesture.current;
    if (!current||current.pointer!==event.pointerId) return;
    const point=canvasPoint(event);
    const initial=current.base;
    const box=productBox(initial,frame);
    let next:Artwork;
    if (current.brush) {
      current.brush={...current.brush,points:[...current.brush.points,strokePoint(initial,frame,point)]};
      next={...initial,brushes:[...initial.brushes,current.brush]};
    } else if (current.kind==='resize') {
      const angle=initial.settings.angle*Math.PI/180;
      const x=point.x-box.x,y=point.y-box.y;
      const dx=x*Math.cos(angle)+y*Math.sin(angle),dy=-x*Math.sin(angle)+y*Math.cos(angle);
      const common=Math.hypot(x,y)/Math.max(1,Math.hypot(current.start.x-box.x,current.start.y-box.y));
      next={...initial,settings:{...initial.settings,
        scaleX:clamp(initial.settings.scaleX*(initial.settings.locked?common:Math.abs(2*dx/box.width)),.05,5),
        scaleY:clamp(initial.settings.scaleY*(initial.settings.locked?common:Math.abs(2*dy/box.height)),.05,5)}};
    } else {
      const position=stagePoint(frame,box.x+point.x-current.start.x,box.y+point.y-current.start.y,snap&&!event.altKey);
      next={...initial,settings:{...initial.settings,...position}};
    }
    pending.current=next;
    setDraft(next);
  }
  function end(accept:boolean) {
    if (accept&&pending.current) commit(pending.current);
    gesture.current=undefined;
    pending.current=undefined;
    setDraft(undefined);
  }
  function nudge(event:KeyboardEvent<HTMLCanvasElement>) {
    const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const move=delta[event.key];
    if(!move||before) return;
    event.preventDefault();
    const box=productBox(item,frame);
    const distance=event.shiftKey?10:1;
    commit({...item,settings:{...item.settings,...stagePoint(frame,box.x+move[0]*distance,box.y+move[1]*distance,false)}});
  }
  const point=handlePoint(shown,frame);
  const centerX=frame.zone.x+frame.zone.w*.5, centerY=frame.zone.y+frame.zone.h*.5;
  return <div className="frame-studio-canvas-scroll">
    {error&&<p role="alert">{error}</p>}
    {loaded?.key!==assetKey&&!error&&<span className="frame-studio-preview-loading" role="status">Đang tải bản xem trước…</span>}
    <div className="frame-studio-canvas" style={{width:Math.round(530*zoom*previewWidth/Math.max(previewWidth,previewHeight)),aspectRatio:frame.width/frame.height}}>
      <canvas ref={canvas} width={previewWidth} height={previewHeight} tabIndex={0}
        aria-label="Canvas sản phẩm. Dùng phím mũi tên để di chuyển, giữ Shift để tăng bước."
        className={brush?'frame-studio-brush':''} onKeyDown={nudge} onPointerDown={event=>down(event)} onPointerMove={move}
        onPointerUp={()=>end(true)} onPointerCancel={()=>end(false)} onLostPointerCapture={()=>{if(gesture.current)end(false);}}/>
      {guides&&!before&&<div className="frame-studio-guide" style={{left:frame.zone.x*100+'%',top:frame.zone.y*100+'%',width:frame.zone.w*100+'%',height:frame.zone.h*100+'%'}}/>}
      {guides&&!before&&shown.settings.x===.5&&<span className="frame-studio-guide-x" style={{left:centerX*100+'%'}}/>}
      {guides&&!before&&shown.settings.y===.5&&<span className="frame-studio-guide-y" style={{top:centerY*100+'%'}}/>}
      {!before&&!brush&&<button type="button" className="frame-studio-handle" aria-label="Kéo để đổi kích thước" tabIndex={-1}
        style={{left:point.x/frame.width*100+'%',top:point.y/frame.height*100+'%'}} onPointerDown={event=>down(event,true)}
        onPointerMove={move} onPointerUp={()=>end(true)} onPointerCancel={()=>end(false)} onLostPointerCapture={()=>{if(gesture.current)end(false);}}/>}
    </div>
  </div>;
}
