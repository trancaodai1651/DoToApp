export type Zone = { x: number; y: number; w: number; h: number };
export type Frame = {
  id: string; name: string; category: string; width: number; height: number; zone: Zone;
  opaque: boolean; logo?: Zone; favorite?: boolean; hidden?: boolean; image?: string; thumb?: string;
};
export type Settings = {
  x: number; y: number; scaleX: number; scaleY: number; angle: number; locked: boolean; flipX: boolean;
  flipY: boolean; opacity: number; shadow: number; background: string; border: boolean; logo: boolean;
};
export type Brush = { restore: boolean; size: number; points: { x: number; y: number }[] };
export type Artwork = {
  id: string; name: string; width: number; height: number; frameId: string; settings: Settings;
  matte: boolean; brushes: Brush[]; error?: string;
};
export type StudioData = { items: Artwork[]; frames: Frame[]; active?: string };
export const pngMime = 'image/png';
export const permittedImage = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
export const defaults: Settings = {
  x:.5,y:.5,scaleX:1,scaleY:1,angle:0,locked:true,flipX:false,flipY:false,
  opacity:1,shadow:0,background:'',border:true,logo:true,
};
export const empty: StudioData = {items:[],frames:[]};
const templates = [
  ['Bục kem', 'Trưng bày', .13, .18, .74, .60],
  ['Viền tiêu chuẩn', 'Cơ bản', .08, .15, .84, .76],
  ['Viền pastel', 'Pastel', .12, .19, .76, .63],
  ['Bục kem tia nắng', 'Trưng bày', .15, .20, .70, .57],
  ['Doto Premium', 'Trưng bày', .14, .23, .72, .54],
  ['Góc làm việc', 'Trưng bày', .19, .17, .62, .61],
  ['Quà tặng hồng', 'Mùa lễ', .16, .23, .67, .54],
  ['Bục ánh tím', 'Pastel', .16, .18, .68, .60],
  ['Giáng sinh', 'Mùa lễ', .18, .26, .64, .52],
  ['Tết đỏ vàng', 'Mùa lễ', .16, .21, .68, .58],
] as const;
export const bundledFrames: Frame[] = templates.map(([name, category, x, y, w, h], index) => {
  const id = 'doto-' + String(index+1).padStart(2,'0');
  return {id,name,category,zone:{x,y,w,h},logo:{x:.26,y:0,w:.48,h:y},
    width:1254,height:1254,opaque:true,image:'/frame-studio/templates/'+id+'.png',
    thumb:'/frame-studio/templates/'+id+'-thumb.webp'};
});
export const unframed:Frame = {id:'plain',name:'Không khung',category:'Cơ bản',width:1254,height:1254,
  zone:{x:0,y:0,w:1,h:1},opaque:false};

export const clamp = (value:number, min:number, max:number) => Math.min(max, Math.max(min,value));
export function productBox(item: Artwork, frame: Frame) {
  const { x, y, w, h } = frame.zone;
  const { scaleX, scaleY } = item.settings;
  const fit = .8 * Math.min(frame.width * w / item.width, frame.height * h / item.height);
  return { x: (x + w*item.settings.x)*frame.width, y: (y + h*item.settings.y)*frame.height,
    width: item.width*fit*scaleX, height: item.height*fit*scaleY };
}
export function locateProduct(item: Artwork, frame: Frame, x:number, y:number) {
  const box = productBox(item, frame);
  const radians = item.settings.angle*Math.PI/180;
  const dx = x-box.x, dy = y-box.y;
  return {x:.5+(dx*Math.cos(radians)+dy*Math.sin(radians))/box.width*(item.settings.flipX?-1:1),
    y:.5+(-dx*Math.sin(radians)+dy*Math.cos(radians))/box.height*(item.settings.flipY?-1:1)};
}
export function stagePoint(frame: Frame, x:number, y:number, snap:boolean) {
  const zone = frame.zone;
  const relativeX = (x/frame.width-zone.x)/zone.w;
  const relativeY = (y/frame.height-zone.y)/zone.h;
  const axis = (value:number) => clamp(snap&&Math.abs(value-.5)<.018?.5:value,-3,4);
  return {x:axis(relativeX),y:axis(relativeY)};
}
export function exportDimensions(frame: Frame, preset: string, width: number, height: number) {
  if (preset==='native') return {width:frame.width,height:frame.height};
  if (preset!=='custom') return {width:Number(preset),height:Number(preset)};
  if (![width,height].every(size=>Number.isInteger(size)&&size>=64&&size<=8192)||width*height>33_554_432) {
    throw new Error('Kích thước phải từ 64 đến 8192 px và tối đa 33,5 megapixel.');
  }
  return {width,height};
}
export function outputName(source:string,frame:string,index:number,prefix:string,suffix:string,numbered:boolean,extension:string) {
  const clean=(part:string)=>part.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'_').trim().replace(/[. ]+$/,'');
  const parts=[prefix,source.replace(/\.[^.]+$/,''),frame,suffix,numbered?String(index).padStart(3,'0'):''];
  let name=Array.from(parts.map(clean).filter(Boolean).join('_')).slice(0,65).join('')||'doto';
  if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)) name='_'+name;
  return name+'.'+extension;
}
export function nextName(name:string, index:number) {
  const dot=name.lastIndexOf('.');
  return index===1?name:name.slice(0,dot)+'_'+index+name.slice(dot);
}
export function moveItem(items: Artwork[], id:string, target:string) {
  const from=items.findIndex(item=>item.id===id), to=items.findIndex(item=>item.id===target);
  if (from<0||to<0||from===to) return items;
  const order=items.slice();
  order.splice(to,0,order.splice(from,1)[0]!);
  return order;
}
