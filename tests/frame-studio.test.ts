import assert from 'node:assert/strict';
import test from 'node:test';
import { runBatch } from '../packages/ui/frame-studio/batch-processor.js';
import { bundledFrames,defaults,exportDimensions,locateProduct,moveItem,nextName,outputName,productBox,stagePoint,type Artwork } from '../packages/ui/frame-studio/studio-model.js';

const photo:Artwork={id:'fixture',name:'test.png',width:2700,height:900,frameId:'doto-01',settings:{...defaults},matte:false,brushes:[]};

test('Frame Studio fits varied aspect ratios, preserves transforms over frames and resets center',()=>{
  for (const frame of bundledFrames) {
    for (const dimensions of [[2300,300],[170,1500],[800,800]] as const) {
      const item={...photo,width:dimensions[0],height:dimensions[1]};
      const box=productBox(item,frame);
      assert.ok(box.width<=frame.width*frame.zone.w*.8+1e-10);
      assert.ok(box.height<=frame.height*frame.zone.h*.8+1e-10);
      assert.ok(Math.abs(box.width/box.height-item.width/item.height)<1e-10);
      assert.deepEqual(stagePoint(frame,box.x+1,box.y+1,true),{x:.5,y:.5});
      const changed={...item,settings:{...item.settings,x:.71,y:.32,angle:37,flipX:true,scaleX:2,scaleY:2}};
      const moved=productBox(changed,frame);
      assert.deepEqual(locateProduct(changed,frame,moved.x,moved.y),{x:.5,y:.5});
      assert.ok(Math.abs((moved.x/frame.width-frame.zone.x)/frame.zone.w-.71)<1e-12);
      assert.ok(Math.abs((moved.y/frame.height-frame.zone.y)/frame.zone.h-.32)<1e-12);
    }
  }
});
test('Frame Studio resolves native and custom dimensions, sanitized names and artwork ordering',()=>{
  const frame=bundledFrames[0]!;
  assert.deepEqual(exportDimensions(frame,'native',0,0),{width:1254,height:1254});
  assert.deepEqual(exportDimensions(frame,'4096',0,0),{width:4096,height:4096});
  assert.deepEqual(exportDimensions(frame,'custom',2800,2400),{width:2800,height:2400});
  assert.throws(()=>exportDimensions(frame,'custom',8192,8192));
  assert.equal(outputName('cốc.jpg','Giáng sinh',2,'[]','x/y',true,'png'),'[]_cốc_Giáng sinh_x_y_002.png');
  assert.equal(nextName('mẫu.png',3),'mẫu_3.png');
  const items=[photo,{...photo,id:'b'},{...photo,id:'c'}];
  assert.deepEqual(moveItem(items,'fixture','c').map(item=>item.id),['b','c','fixture']);
});
test('Frame Studio processes 105 photos and isolates failures within a four-slot batch',async()=>{
  const controller=new AbortController();
  let active=0,peak=0;
  const source=Array.from({length:105},(_,index)=>index);
  const result=await runBatch(source,4,controller.signal,async index=>{
    active++;
    peak=Math.max(peak,active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    if(index===15)throw new Error('model fixture failure');
    return index*2;
  });
  assert.equal(peak,4);
  assert.equal(result.filter(entry=>entry?.status==='fulfilled').length,104);
  assert.deepEqual(result.at(-1),{status:'fulfilled',value:208});
  const retry=await runBatch([15],1,controller.signal,async index=>index*2,()=>controller.abort());
  assert.deepEqual(retry,[{status:'fulfilled',value:30}]);
  assert.equal((await runBatch([0],1,controller.signal,async index=>index))[0],undefined);
});
