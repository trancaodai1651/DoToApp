import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { browserAction } from '../packages/contracts/shop-browser.js';
import { sellerDestination } from '../apps/worker/shop-egress.js';

test('kênh đăng nhập giới hạn đích HTTPS và chỉ nhận thao tác của người dùng',()=>{
  assert.equal(sellerDestination('TIKTOK_SHOP','seller-vn.tiktok.com:443'),'seller-vn.tiktok.com');
  assert.equal(sellerDestination('SHOPEE','banhang.shopee.vn:443'),'banhang.shopee.vn');
  for (const address of ['banhang.shopee.vn:80','banhang.shopee.vn.test:443','127.0.0.1:443','100.64.0.5:443','[::1]:443']) {
    assert.equal(sellerDestination('SHOPEE',address),undefined);
  }
  assert.equal(sellerDestination('SHOPEE','seller-vn.tiktok.com:443'),undefined);
  const action={action:'input',id:randomUUID(),controller:randomUUID()};
  assert.equal(browserAction.safeParse({...action,gesture:{type:'text',text:'fixture'}}).success,true);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'click',x:1200,y:0}}).success,false);
  assert.equal(browserAction.safeParse({...action,gesture:{type:'goto',url:'https://example.invalid'}}).success,false);
});
