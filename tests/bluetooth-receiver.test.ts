import assert from 'node:assert/strict';
import test from 'node:test';
import { bluetoothStreams,windowEvent } from '../apps/host-agent/bluetooth-receiver.js';
import { mediaAction,receiverWindow,type ReceiverWindow } from '../packages/contracts/media-player.js';

const id='0b6f5f4e-7c55-4c1d-9a3e-2f4f3b1d6a10';

test('nhận âm thanh Bluetooth chỉ mở ghép đôi trong thời hạn cho phép',()=>{
  assert.deepEqual(mediaAction.parse({action:'receiverOpen',seconds:120}),{action:'receiverOpen',seconds:120});
  for (const seconds of [receiverWindow.min-1,receiverWindow.max+1,0,90.5,'120',null])
    assert.equal(mediaAction.safeParse({action:'receiverOpen',seconds}).success,false);
  for (const value of receiverWindow.choices) assert.ok(value>=receiverWindow.min&&value<=receiverWindow.max);
  assert.equal(mediaAction.safeParse({action:'receiverOpen'}).success,false);
  assert.equal(mediaAction.safeParse({action:'receiverOpen',seconds:60,always:true}).success,false);
  assert.equal(mediaAction.safeParse({action:'receiverClose'}).success,true);
  assert.equal(mediaAction.safeParse({action:'receiverReply',id,accept:true}).success,true);
  assert.equal(mediaAction.safeParse({action:'receiverReply',id:'x',accept:true}).success,false);
  assert.equal(mediaAction.safeParse({action:'receiverForget',address:'AA:BB:CC:DD:EE:0F'}).success,true);
  for (const address of ['aa:bb:cc:dd:ee:0f','AA:BB:CC:DD:EE','AA:BB:CC:DD:EE:0F; rm'])
    assert.equal(mediaAction.safeParse({action:'receiverDisconnect',address}).success,false);
});

test('cửa sổ ghép đôi đi qua mở, xác nhận mã, ghép xong rồi tự đóng',()=>{
  let state:ReceiverWindow={id,state:'starting'};
  state=windowEvent(state,'{"state":"open","until":1800000000}');
  assert.deepEqual(state,{id,state:'open',until:1800000000000});
  state=windowEvent(state,JSON.stringify({state:'confirm',code:'042137',device:{name:'Điện thoại mẫu',address:'AA:BB:CC:DD:EE:0F'}}));
  assert.equal(state.code,'042137');
  assert.equal(state.device?.name,'Điện thoại mẫu');
  state=windowEvent(state,'{"state":"pairing","device":{"name":"Điện thoại mẫu","address":"AA:BB:CC:DD:EE:0F"}}');
  assert.equal(state.code,undefined);
  state=windowEvent(state,'{"state":"paired"}');
  assert.deepEqual(state,{id,state:'paired',device:{name:'Điện thoại mẫu',address:'AA:BB:CC:DD:EE:0F'}});
});

test('cửa sổ ghép đôi bỏ dòng lạ, mã sai dạng và báo lỗi từ bộ trợ giúp',()=>{
  const open:ReceiverWindow={id,state:'open',until:1800000000000};
  assert.equal(windowEvent(open,'not json'),open);
  assert.equal(windowEvent(open,'{"state":"hacked"}'),open);
  const confirm=windowEvent(open,'{"state":"confirm","code":"12<b>","device":{"name":"x","address":"bad"}}');
  assert.equal(confirm.code,undefined);
  assert.equal(confirm.device?.address,'');
  const rejected=windowEvent(confirm,'{"state":"open"}');
  assert.equal(rejected.device,undefined);
  assert.equal(rejected.until,open.until);
  assert.deepEqual(windowEvent(open,'{"state":"expired"}'),{id,state:'expired'});
  assert.deepEqual(windowEvent(open,'{"message":"Máy chưa bật nhận âm thanh Bluetooth."}'),
    {id,state:'failed',message:'Máy chưa bật nhận âm thanh Bluetooth.'});
});

test('chỉ luồng Bluetooth đi vào máy được báo là đang nhận',()=>{
  const sinks=[{index:67,description:'DotoApp_USB_Audio'},{index:71,description:'XDOBO Prince 1995 II'}];
  const streams=bluetoothStreams([
    {index:1,sink:67,properties:{'device.api':'bluez5','api.bluez5.address':'AA:BB:CC:DD:EE:0F','device.description':'Điện thoại mẫu'}},
    {index:2,sink:71,properties:{'application.process.binary':'chromium','media.name':'Playback'}},
    {index:3,sink:99,properties:{'api.bluez5.address':'not-an-address','node.description':'Máy tính mẫu'}},
  ],sinks);
  assert.deepEqual(streams,[
    {address:'AA:BB:CC:DD:EE:0F',name:'Điện thoại mẫu',output:'DotoApp USB Audio'},
    {address:null,name:'Máy tính mẫu',output:null},
  ]);
});

test('thẻ nhận Bluetooth hiện trạng thái ẩn, hỏi xác nhận mã và luồng đang nhận',async ()=>{
  const {createElement}=await import('react');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {Receiver}=await import('../packages/ui/host-media.js');
  const base={hardware:true,ready:true,sink:true,powered:true,name:'IGAM3 M1 A',discoverable:false,pairable:false,devices:[],streams:[]};
  const output={id:'doto_usb_audio',label:'DotoApp USB Audio',kind:'usb' as const,ports:[],port:null,volume:60,default:true};
  const html=(receiver:object)=>renderToStaticMarkup(createElement(Receiver,{receiver:receiver as never,output,busy:false,change:async ()=>undefined}));
  const hidden=html(base);
  assert.match(hidden,/Đang ẩn · tên IGAM3 M1 A/);
  assert.match(hidden,/Mở ghép đôi/);
  assert.doesNotMatch(hidden,/Đóng ghép đôi/);
  const confirm=html({...base,discoverable:true,pairable:true,
    window:{id,state:'confirm',until:Date.now()+60_000,code:'042137',device:{name:'Điện thoại mẫu',address:'AA:BB:CC:DD:EE:0F'}}});
  assert.match(confirm,/Điện thoại mẫu muốn ghép đôi/);
  assert.match(confirm,/<strong>042137<\/strong>/);
  assert.match(confirm,/Cho phép/);
  assert.match(confirm,/Đóng ghép đôi/);
  assert.doesNotMatch(confirm,/Mở ghép đôi</);
  const playing=html({...base,devices:[{address:'AA:BB:CC:DD:EE:0F',name:'Điện thoại mẫu',connected:true,trusted:true}],
    streams:[{address:'AA:BB:CC:DD:EE:0F',name:'Điện thoại mẫu',output:'DotoApp USB Audio'}]});
  assert.match(playing,/Đang nhận từ Điện thoại mẫu → DotoApp USB Audio/);
  assert.match(playing,/Ngắt/);
  assert.match(html({...base,sink:false}),/Chưa bật nhận âm thanh/);
  assert.match(html({...base,hardware:false,ready:false}),/chưa có bộ thu Bluetooth/);
});
