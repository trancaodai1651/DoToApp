import assert from 'node:assert/strict';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import type { CarrierTracking,OrderFulfillment } from '../packages/contracts/marketplace-order.js';

export async function testCarrier(pool:pg.Pool,refresh:()=>Promise<CarrierTracking>,failure:()=>Promise<unknown>,detail:()=>Promise<OrderFulfillment>) {
  const env={JT_TRACKING_MODE:'VERIFIED',JT_TRACKING_SHOP:'FIXTUREVN',JT_TRACKING_ACCOUNT:'0001',
    JT_TRACKING_CUSTOMER_CODE:'FIXTURE',JT_TRACKING_KEY:'fake-key',JT_TRACKING_PASSWORD:'fake-password'};
  const prior=new Map(Object.keys(env).map(key=>[key,process.env[key]]));
  Object.assign(process.env,env);
  const nativeFetch=globalThis.fetch;
  let requests=0,unavailable=false;
  globalThis.fetch=async(url,init)=>{
    if(!String(url).startsWith('https://')) return nativeFetch(url,init);
    requests++;
    assert.equal(String(url),'https://ylopenapi.jtexpress.my/webopenplatformapi/api/logistics/trace');
    assert.equal(init?.redirect,'error');
    const params=init?.body as URLSearchParams;
    const content=params.get('bizContent')!;
    assert.deepEqual(JSON.parse(content),{customerCode:'FIXTURE',password:'fake-password',billCode:'TEST-TRACK-OLD'});
    const headers=new Headers(init?.headers);
    assert.equal(headers.get('apiAccount'),'0001');
    assert.equal(headers.get('digest'),createHash('md5').update(content+'fake-key').digest('base64'));
    if(unavailable) return new Response(null,{status:503});
    return Response.json({code:'1',data:[{billCode:'TEST-TRACK-OLD',details:[
      {scanTime:'2026-10-03 13:00:00',scanTypeCode:106},
      {scanTime:'2026-10-04 15:30:00',timeZone:'GMT+07:00',scanTypeCode:'113',
        scanNetworkCity:'Hà Nội',scanNetworkProvince:'Hà Nội',staffContact:'0000000000',pictureUrl:['https://example.test/private']},
    ]}]});
  };
  try {
    const first=await refresh();
    assert.deepEqual(first.events,[
      {at:'2026-10-04T08:30:00.000Z',title:'Đã giao hàng',location:'Hà Nội'},
      {at:'2026-10-03T06:00:00.000Z',title:'Đã lấy hàng'},
    ]);
    const cached=await refresh();
    assert.equal(Date.parse(cached.checkedAt),Date.parse(first.checkedAt));
    assert.deepEqual(cached.events,first.events);
    assert.equal(requests,1);
    await pool.query("UPDATE marketplace_carrier_tracking SET checked_at=now()-interval '1 minute'");
    unavailable=true;
    await failure();
    assert.equal(requests,2);
    assert.deepEqual((await detail()).tracking['TEST-TRACK-OLD']?.events,first.events);
  } finally {
    globalThis.fetch=nativeFetch;
    for(const [key,value] of prior) {
      if(value===undefined) delete process.env[key]; else process.env[key]=value;
    }
  }
}
