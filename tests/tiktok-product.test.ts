import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import { Commerce } from '../apps/api/commerce.js';
import { database } from '../apps/api/db.js';
import { setAccount } from '../apps/api/identity.js';
import { Inventory } from '../apps/api/inventory.js';
import { migrate } from '../apps/api/migrate.js';
import { TikTokProductUpdates } from '../apps/api/tiktok-product-updates.js';
import { signTikTok,TikTokProducts,type TikTokGrant } from '../packages/adapters/tiktok-product.js';
import { createMarketplaceDraft } from '../packages/contracts/commerce.js';
import type { UpdateField } from '../packages/contracts/tiktok-product-update.js';

test('ký yêu cầu TikTok bằng đúng thứ tự tham số và nội dung gửi',()=>{
  const params=new URLSearchParams('shop_cipher=shop&timestamp=1660000000&access_token=omit&app_key=app&sign=ignore');
  const reordered=new URLSearchParams('app_key=app&timestamp=1660000000&shop_cipher=shop');
  const body='{"title":"fixture"}';
  assert.equal(signTikTok('test','/product/1',params,body),signTikTok('test','/product/1',reordered,body));
  assert.notEqual(signTikTok('test','/product/1',params,body),signTikTok('test','/product/1',params));
});

test('TikTok chỉ gửi sau xác nhận và đọc lại ảnh, nội dung đang duyệt, tồn SKU',{
  skip:!process.env.TEST_DATABASE_URL,timeout:45_000,
},async()=>{
  const url=new URL(process.env.TEST_DATABASE_URL!);
  const management=new pg.Pool({connectionString:url.href});
  const name='doto_tiktok_'+randomUUID().replaceAll('-','');
  await management.query('CREATE DATABASE '+name);
  url.pathname='/'+name;
  process.env.DATABASE_URL=url.href;
  const db=database();
  const actor='tiktok-fixture',shop='FIXTUREVN',product='900001',draftId=randomUUID();
  const grant:TikTokGrant={actor,shop,appKey:'fixture-key',appSecret:'fixture-secret',accessToken:'fixture-token',
    expiresAt:new Date(Date.now()+3_600_000).toISOString(),scopes:['seller.authorization.info','seller.product.basic','seller.product.write']};
  const source={platform:'TIKTOK_SHOP',shop,product};
  const picture='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=';
  const productUri='tos/fixture-main',variantUri='tos/fixture-color';
  const photo=(uri:string)=>({uri,urls:['https://example.invalid/'+uri+'.webp']});
  const baseSku=(id:string,seller_sku:string,value_id:string)=>({id,seller_sku,inventory:[{warehouse_id:'30',quantity:4}],
    price:{currency:'VND',sale_price:'45000'},sales_attributes:[{id:'11',value_id,value_name:seller_sku,sku_img:photo('old/'+id)}]});
  const live={id:product,title:'Tên cũ của sản phẩm thử nghiệm',description:'<p>Mô tả cũ</p>',status:'ACTIVATE',audit:{status:'APPROVED'},
    main_images:[photo('tos/old')],skus:[baseSku('101','DO','91'),baseSku('102','XANH','92')]};
  let review:typeof live|undefined;
  let writes=0,uploads=0,stockWrites=0,simulateLostResponse=false;
  const fetcher:typeof fetch=async(input,options)=>{
    const target=new URL(String(input));
    const json=typeof options?.body==='string'?options.body:'';
    assert.equal(target.hostname,'open-api.tiktokglobalshop.com');
    assert.equal(target.searchParams.get('sign'),signTikTok(grant.appSecret,target.pathname,target.searchParams,json));
    assert.equal(new Headers(options?.headers).get('x-tts-access-token'),grant.accessToken);
    const reply=(data:unknown)=>Response.json({code:0,data,request_id:'fixture-request'});
    if(target.pathname==='/authorization/202309/shops') return reply({shops:[{code:shop,cipher:'fixture-cipher',region:'VN'}]});
    if(target.pathname.endsWith('/images/upload')) {
      uploads++;
      assert.ok(options?.body instanceof FormData);
      return reply({uri:options.body.get('use_case')==='MAIN_IMAGE'?productUri:variantUri});
    }
    assert.equal(target.searchParams.get('shop_cipher'),'fixture-cipher');
    if(target.pathname.endsWith('/partial_edit')) {
      writes++;
      const body=JSON.parse(json);
      assert.equal(body.category_version,'v2');
      assert.deepEqual(body.skus.map((sku:{id:string;seller_sku:string})=>[sku.id,sku.seller_sku]),[['101','DO'],['102','XANH']]);
      assert.ok(body.skus.every((sku:object)=>!('inventory' in sku)&&!('price' in sku)));
      assert.deepEqual(body.main_images,[{uri:productUri}]);
      review={...structuredClone(live),title:body.title,description:body.description,main_images:[photo(productUri)],audit:{status:'AUDITING'}};
      review.skus[0]!.sales_attributes[0]!.sku_img=photo(variantUri);
      live.audit.status='AUDITING';
      return reply({});
    }
    if(target.pathname.endsWith('/inventory/update')) {
      stockWrites++;
      const body=JSON.parse(json);
      for(const changed of body.skus) {
        assert.deepEqual(changed.inventory.map((row:{warehouse_id:string})=>row.warehouse_id),['30']);
        const sku=live.skus.find(item=>item.id===changed.id)!;
        sku.inventory[0]!.quantity=changed.inventory[0].quantity;
      }
      if(simulateLostResponse) throw new Error('fixture dropped response');
      return reply({});
    }
    assert.ok(target.pathname.endsWith('/'+product));
    return reply(target.searchParams.has('return_under_review_version')?review??live:live);
  };

  try {
    await migrate(db);
    await setAccount(db,actor,'tiktok fixture password only','ADMIN');
    await db.query(`INSERT INTO shop_tiktok_observations VALUES($1,'PRODUCTS',$2,'{}',now())`,[shop,product]);
    const variants=[{id:randomUUID(),name:'Đỏ',sku:'DO',quantity:6,image:picture},
      {id:randomUUID(),name:'Xanh',sku:'XANH',quantity:3}];
    const draft=createMarketplaceDraft.parse({id:draftId,title:'Tiêu đề đầy đủ cho sản phẩm tổng hợp',description:'Mới & rõ\nDung tích 300 ml',
      priceVnd:45000,quantity:9,images:[picture],details:{variants},targets:[],source});
    const commerce=new Commerce(db),inventory=new Inventory(db);
    await commerce.draft(actor,draft);
    await db.query(`INSERT INTO stock(sku,name,warehouse,unit,on_hand,safety) VALUES('RED','Đỏ','A','cái',20,1),('BLUE','Xanh','A','cái',20,1)`);
    await db.query(`INSERT INTO mappings VALUES('TIKTOK_SHOP',$1,$2,'101','RED'),('TIKTOK_SHOP',$1,$2,'102','BLUE')`,[shop,product]);
    await db.query(`INSERT INTO allocations VALUES('RED','TIKTOK_SHOP',$1,8),('BLUE','TIKTOK_SHOP',$1,8)`,[shop]);
    const updates=new TikTokProductUpdates(db,()=>grant,value=>new TikTokProducts(value,fetcher));
    const disabled=new TikTokProductUpdates(db,()=>undefined);
    assert.equal((await disabled.state(actor,draftId)).available,false);
    const fields:UpdateField[]=['title','description','images','variantImages','quantity'];
    const input={draftId,version:1,fields,stockEvidence:'Phiếu kiểm thử và tệp đơn đã đối chiếu'};
    await assert.rejects(updates.preview(actor,input),/nhập đơn đã đối soát/);
    await db.query(`INSERT INTO import_watermarks VALUES('TIKTOK_SHOP',$1,now(),now())`,[shop]);
    const old=await updates.preview(actor,input);
    assert.equal(writes+stockWrites+uploads,0);
    await db.query('UPDATE marketplace_product_drafts SET version=2 WHERE id=$1',[draftId]);
    await assert.rejects(updates.confirm(actor,old.id),/đã thay đổi/);
    const view=await updates.preview(actor,{...input,version:2});
    assert.deepEqual(view.plan.quantity?.map(item=>[item.id,item.before,item.after]),[['101',4,6],['102',4,3]]);
    assert.equal((await updates.confirm(actor,view.id)).state,'READY');
    assert.equal((await updates.confirm(actor,view.id)).state,'READY');
    await assert.rejects(inventory.allocate(actor,{sku:'RED',platform:'TIKTOK_SHOP',shop,quantity:4,version:1,
      observedAt:new Date().toISOString(),evidence:'Bằng chứng thử nghiệm'}),/đang có yêu cầu/);
    assert.deepEqual((await Promise.all([updates.work(),updates.work()])).sort(),[false,true]);
    assert.deepEqual([writes,uploads,stockWrites],[1,2,1]);
    const pending=(await updates.state(actor,draftId)).update!;
    assert.equal(pending.state,'PENDING_REVIEW');
    assert.deepEqual(pending.result?.fields,{title:'IN_REVIEW',description:'IN_REVIEW',images:'IN_REVIEW',variantImages:'IN_REVIEW',quantity:'MATCH'});
    assert.ok(review);
    const approved=review as typeof live;
    Object.assign(live,{title:approved.title,description:approved.description,main_images:approved.main_images,audit:{status:'APPROVED'}});
    live.skus[0]!.sales_attributes=approved.skus[0]!.sales_attributes;
    live.skus[0]!.inventory[0]!.quantity=5;
    await updates.recheck(actor,view.id);
    await updates.work();
    const checked=(await updates.state(actor,draftId)).update;
    assert.equal(checked?.state,'VERIFIED');
    assert.equal(checked?.result?.fields?.quantity,'MATCH_EARLIER');
    assert.deepEqual([writes,uploads,stockWrites],[1,2,1]);

    const quantities=[{...variants[0],quantity:4},variants[1]];
    await db.query(`UPDATE marketplace_product_drafts SET details=$2,quantity=7,version=3 WHERE id=$1`,[draftId,{variants:quantities}]);
    const stock=await updates.preview(actor,{draftId,version:3,fields:['quantity']});
    await updates.confirm(actor,stock.id);
    simulateLostResponse=true;
    await updates.work();
    assert.equal((await updates.state(actor,draftId)).update?.state,'VERIFIED');
    assert.equal(stockWrites,2);
    assert.equal(live.skus[0]!.inventory[0]!.quantity,4);
    const allocations=await db.query(`SELECT free FROM allocations WHERE shop=$1 ORDER BY sku`,[shop]);
    assert.deepEqual(allocations.rows.map(row=>row.free),[8,8]);

    await db.query(`UPDATE marketplace_product_drafts SET title='Tiêu đề đã được sửa sau lượt trước',version=4 WHERE id=$1`,[draftId]);
    const revoked=await updates.preview(actor,{draftId,version:4,fields:['title','images']});
    await updates.confirm(actor,revoked.id);
    await db.query('UPDATE accounts SET active=false WHERE login=$1',[actor]);
    await updates.work();
    assert.equal((await updates.state(actor,draftId)).update?.state,'REJECTED');
    assert.deepEqual([writes,uploads,stockWrites],[1,2,2]);
  } finally {
    await db.end();
    await management.query('DROP DATABASE '+name);
    await management.end();
  }
});
