import type { InferenceSession } from 'onnxruntime-web';
import wasmBinary from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url';
import wasmModule from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs?url';

import modelURL from '../../../apps/desktop/assets/matting/u2netp.onnx?url';
const modelHash='sha256-MJyEaSWN2nQnk9zg6+qObdOTF0+Jk0cz7MixTHb03dg=';
const resolution=320;
const pixels=resolution*resolution;
let model:Promise<ArrayBuffer>|undefined;
let session:Promise<{ engine:typeof import('onnxruntime-web/webgpu'); runner:InferenceSession; gpu:boolean }>|undefined;

async function fetchModel(progress:(message:string)=>void) {
  const cache=await globalThis.caches?.open('doto-frame-u2netp-309c8469').catch(()=>undefined);
  const cached=await cache?.match(modelURL).catch(()=>undefined);
  if (cached) return cached.arrayBuffer();
  const response=await fetch(modelURL,{integrity:modelHash,cache:'force-cache'});
  if (!response.ok||!response.body) throw new Error('Không tải được mô hình tách nền.');
  const reader=response.body.getReader();
  const bytes=new Uint8Array(4_574_861);
  let offset=0;
  for (;;) {
    const {done,value}=await reader.read();
    if (done) break;
    bytes.set(value,offset);
    offset+=value.byteLength;
    progress('Đang tải mô hình '+Math.floor(offset/bytes.length*100)+'%');
  }
  if (offset!==bytes.length) throw new Error('Mô hình tải chưa đủ dữ liệu.');
  await cache?.put(modelURL,new Response(bytes)).catch(()=>undefined);
  return bytes.buffer;
}
async function startSession(progress:(message:string)=>void,gpu:boolean) {
  const engine=await import('onnxruntime-web/webgpu');
  engine.env.wasm.numThreads=1;
  engine.env.wasm.wasmPaths={wasm:wasmBinary,mjs:wasmModule};
  model??=fetchModel(progress).catch(error=>{model=undefined;throw error;});
  const bytes=await model;
  progress('Đang khởi tạo mô hình');
  if (gpu&&'gpu' in navigator) {
    try {
      const runner=await engine.InferenceSession.create(bytes,{executionProviders:['webgpu','wasm']});
      return {engine,runner,gpu:true};
    } catch { progress('Đang khởi tạo bằng WASM'); }
  }
  const runner=await engine.InferenceSession.create(bytes,{executionProviders:['wasm']});
  return {engine,runner,gpu:false};
}

function getSession(progress:(message:string)=>void,gpu=true) {
  session??=startSession(progress,gpu).catch(error=>{session=undefined;throw error;});
  return session;
}
async function input(src:Blob,ctx:CanvasRenderingContext2D) {
  const bitmap=await createImageBitmap(src,{resizeWidth:resolution,resizeHeight:resolution,resizeQuality:'high'});
  try {
    ctx.drawImage(bitmap,0,0);
    const rgba=ctx.getImageData(0,0,resolution,resolution).data;
    const result=new Float32Array(pixels*3);
    const means=[.485,.456,.406], deviations=[.229,.224,.225];
    let max=1;
    for(let i=0;i<rgba.length;i+=4) max=Math.max(max,rgba[i]!,rgba[i+1]!,rgba[i+2]!);
    for(let channel=0;channel<3;channel++) {
      for(let i=0;i<pixels;i++) result[pixels*channel+i]=(rgba[i*4+channel]!/max-means[channel]!)/deviations[channel]!;
    }
    return result;
  } finally { bitmap.close(); }
}
export async function removeBackground(src:Blob,progress:(message:string)=>void,signal:AbortSignal) {
  const canvas=document.createElement('canvas');
  canvas.width=resolution;
  canvas.height=resolution;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  try {
    const [loaded,values]=await Promise.all([getSession(progress),input(src,ctx)]);
    signal.throwIfAborted();
    progress('Đang tách nền bằng '+(loaded.gpu?'WebGPU':'WASM'));
    async function predict(current:typeof loaded) {
      const tensor=new current.engine.Tensor('float32',values,[1,3,resolution,resolution]);
      try {
        const outputs=await current.runner.run({[current.runner.inputNames[0]!]:tensor});
        try {
          return Float32Array.from(outputs[current.runner.outputNames[0]!]!.data as Float32Array);
        } finally { Object.values(outputs).forEach(output=>output.dispose()); }
      } finally { tensor.dispose(); }
    }
    let prediction:Float32Array;
    try { prediction=await predict(loaded); }
    catch(error) {
      if (!loaded.gpu) throw error;
      await loaded.runner.release().catch(()=>undefined);
      session=undefined;
      progress('WebGPU gián đoạn. Đang thử bằng WASM');
      prediction=await predict(await getSession(progress,false));
    }
    signal.throwIfAborted();
    let min=Infinity,max=-Infinity;
    for(const value of prediction) { min=Math.min(min,value);max=Math.max(max,value); }
    if (!(max>min)) throw new Error('Mô hình không xác định được đường viền sản phẩm.');
    const alpha=ctx.createImageData(resolution,resolution);
    for(let i=0;i<pixels;i++) alpha.data[i*4+3]=255*Math.min(1,Math.max(0,((prediction[i]!-min)/(max-min)-.04)/.92));
    ctx.putImageData(alpha,0,0);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Không lưu được mặt nạ.')),'image/png'));
  } finally { canvas.width=0; }
}
