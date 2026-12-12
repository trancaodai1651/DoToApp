import { locateProduct, productBox, type Artwork, type Brush, type Frame, type Zone } from './studio-model.js';
import { studioAsset, type ProjectStorage } from './studio-storage.js';

type Dimensions = {width:number;height:number};

function canvas2D({width,height}:Dimensions) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d',{colorSpace:'srgb'});
  if (!ctx) throw new Error('Thiết bị không cấp được bộ nhớ cho canvas.');
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  return ctx;
}

async function decode(blob:Blob,width:number,height:number,limit?:number) {
  const factor=limit?Math.min(1,limit/Math.max(width,height)):1;
  return createImageBitmap(blob,factor===1?{}:{
    resizeWidth:Math.max(1,Math.round(width*factor)),resizeHeight:Math.max(1,Math.round(height*factor)),
    resizeQuality:'high',
  });
}

export async function loadRenderAssets(store:ProjectStorage,item:Artwork,frame:Frame,preview?:number) {
  const assets:ImageBitmap[]=[];
  async function bitmap(blob:Promise<Blob>,size:Dimensions) {
    const decoded=await decode(await blob,size.width,size.height,preview);
    assets.push(decoded);
    return decoded;
  }
  try {
    const results=await Promise.allSettled([
      bitmap(studioAsset(store,item.id),item),
      frame.id==='plain'?undefined:bitmap(studioAsset(store,frame.id,frame.image),frame),
      item.matte?store.read(item.id+':matte').then(blob=>blob?bitmap(Promise.resolve(blob),{width:320,height:320}):undefined):undefined,
    ] as const);
    const [source,back,mask]=results.map(result=>{
      if (result.status==='rejected') throw result.reason;
      return result.value;
    });
    if (!source||item.matte&&!mask) throw new Error('Không tìm thấy dữ liệu ảnh cục bộ.');
    return {source,back,mask,release:()=>assets.forEach(image=>image.close())};
  } catch(error) {
    assets.forEach(image=>image.close());
    throw error;
  }
}
export type RenderAssets=Awaited<ReturnType<typeof loadRenderAssets>>;

function paintStroke(ctx:CanvasRenderingContext2D,stroke:Brush) {
  const {width,height}=ctx.canvas;
  const start=stroke.points[0];
  if (!start) return;
  const diameter=Math.max(1,stroke.size*Math.min(width,height));
  ctx.globalCompositeOperation=stroke.restore?'source-over':'destination-out';
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.lineWidth=diameter;
  ctx.fillStyle='black';
  ctx.strokeStyle='black';
  ctx.beginPath();
  ctx.arc(start.x*width,start.y*height,diameter/2,0,2*Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(start.x*width,start.y*height);
  for (const point of stroke.points.slice(1)) ctx.lineTo(point.x*width,point.y*height);
  ctx.stroke();
}
function productLayer(assets:RenderAssets,item:Artwork,box:ReturnType<typeof productBox>,density:number) {
  if (!assets.mask&&!item.brushes.length) return assets.source;
  const width=Math.max(1,Math.round(Math.min(assets.source.width,box.width*density)));
  const height=Math.max(1,Math.round(Math.min(assets.source.height,box.height*density)));
  const alpha=canvas2D({width,height});
  try {
    if (assets.mask) alpha.drawImage(assets.mask,0,0,width,height);
    else alpha.fillRect(0,0,width,height);
    for (const stroke of item.brushes) paintStroke(alpha,stroke);
    alpha.globalCompositeOperation='source-in';
    alpha.drawImage(assets.source,0,0,width,height);
    return alpha.canvas;
  } catch (error) {
    alpha.canvas.width=0;
    throw error;
  }
}
function region(ctx:CanvasRenderingContext2D,zone:Zone,frame:Frame) {
  ctx.rect(zone.x*frame.width,zone.y*frame.height,zone.w*frame.width,zone.h*frame.height);
}
function drawFrame(ctx:CanvasRenderingContext2D,image:ImageBitmap,frame:Frame,onlyLogo:boolean) {
  ctx.save();
  ctx.beginPath();
  if (onlyLogo&&frame.logo) region(ctx,frame.logo,frame);
  else {
    ctx.rect(0,0,frame.width,frame.height);
    if (frame.opaque) region(ctx,frame.zone,frame);
    if (frame.logo) region(ctx,frame.logo,frame);
  }
  ctx.clip('evenodd');
  ctx.drawImage(image,0,0,frame.width,frame.height);
  ctx.restore();
}

export function paintArtwork(ctx:CanvasRenderingContext2D,item:Artwork,frame:Frame,assets:RenderAssets,
  options:{before?:boolean;white?:boolean}={}) {
  const {width,height}=ctx.canvas;
  const density=Math.min(width/frame.width,height/frame.height);
  const {settings}=item;
  ctx.save();
  ctx.clearRect(0,0,width,height);
  if (options.white||settings.background) {
    ctx.fillStyle=settings.background||'white';
    ctx.fillRect(0,0,width,height);
  }
  ctx.translate((width-frame.width*density)/2,(height-frame.height*density)/2);
  ctx.scale(density,density);
  ctx.beginPath();
  ctx.rect(0,0,frame.width,frame.height);
  ctx.clip();
  if (frame.opaque&&assets.back) {
    ctx.save();
    ctx.beginPath();
    if (settings.border&&(!frame.logo||settings.logo)) {
      ctx.rect(0,0,frame.width,frame.height);
    } else {
      region(ctx,frame.zone,frame);
      if (settings.border) {
        ctx.beginPath();
        ctx.rect(0,0,frame.width,frame.height);
        if (frame.logo) region(ctx,frame.logo,frame);
      }
    }
    ctx.clip('evenodd');
    if (!settings.background) ctx.drawImage(assets.back,0,0,frame.width,frame.height);
    ctx.restore();
  }
  const box=productBox(item,frame);
  const layer=options.before?assets.source:productLayer(assets,item,box,density);
  try {
    ctx.save();
    ctx.translate(box.x,box.y);
    ctx.rotate(settings.angle*Math.PI/180);
    ctx.scale(settings.flipX?-1:1,settings.flipY?-1:1);
    ctx.globalAlpha=settings.opacity;
    ctx.shadowColor='rgba(14, 17, 29, 0.45)';
    ctx.shadowBlur=settings.shadow*density;
    ctx.shadowOffsetY=settings.shadow*.4*density;
    ctx.drawImage(layer,-box.width/2,-box.height/2,box.width,box.height);
    ctx.restore();
  } finally {
    if (layer instanceof HTMLCanvasElement) layer.width=0;
  }
  if (assets.back&&settings.border) drawFrame(ctx,assets.back,frame,false);
  if (assets.back&&frame.logo&&settings.logo) drawFrame(ctx,assets.back,frame,true);
  ctx.restore();
}

export function outputCanvas(dimensions:Dimensions) { return canvas2D(dimensions); }

export function handlePoint(item:Artwork,frame:Frame) {
  const box=productBox(item,frame);
  const angle=item.settings.angle*Math.PI/180;
  return {x:box.x+(box.width*Math.cos(angle)-box.height*Math.sin(angle))/2,
    y:box.y+(box.width*Math.sin(angle)+box.height*Math.cos(angle))/2};
}
export function strokePoint(item:Artwork,frame:Frame,point:{x:number;y:number}) {
  return locateProduct(item,frame,point.x,point.y);
}
