import { pngMime } from './studio-model.js';
export async function inspectPhoto(file:File) {
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const png=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte);
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8))==='WEBP';
  if (!png&&!jpeg&&!webp) throw new Error('Hãy chọn PNG, JPG hoặc WebP.');
  const source=await createImageBitmap(file);
  try {
    const {width,height}=source;
    const ratio=Math.min(1,240/Math.max(width,height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(width*ratio));
    canvas.height=Math.max(1,Math.round(height*ratio));
    const ctx=canvas.getContext('2d',{colorSpace:'srgb'})!;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const transparent=ctx.getImageData(0,0,canvas.width,canvas.height).data.some((byte,i)=>i%4===3&&byte<250);
    const thumbnail=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Không tạo được ảnh thu nhỏ.')),pngMime));
    return {width,height,thumbnail,transparent};
  } finally { source.close(); }
}
