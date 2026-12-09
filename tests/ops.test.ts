import assert from 'node:assert/strict';
import { chmod,mkdtemp,mkdir,readFile,rm,symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import test from 'node:test';
import { Storage } from '../apps/host-agent/storage.js';
import { filePath } from '../packages/contracts/host-ops.js';
import { readPilot } from '../packages/adapters/shop-pilot.js';
import { contains,effective,type Permission } from '../apps/api/file-access.js';
import { diskNavigationBoundary,diskNestedMount,diskPathAllowed,type DiskVolume } from '../apps/host-agent/disks.js';

test('lưu dữ liệu tối thiểu từ CSV TikTok Shop và nhận dạng bản xuất trùng',()=>{
  const header='Order ID,SKU ID,Quantity,Order Status,Recipient,Phone #';
  const first='ORD-1,SKU-1,2,Đã hoàn tất,Người thử nghiệm,0900000000';
  const second='ORD-2,SKU-2,1,Đã hủy,Người thử nghiệm,0900000001';
  const pilot=readPilot('TIKTOK_SHOP',[header,first,second].join('\n'));
  assert.deepEqual(pilot.totals,{lines:2,orders:2,units:3,skuCount:2,mixedStates:0,byState:{'Đã hoàn tất':1,'Đã hủy':1}});
  assert.equal(pilot.fingerprint,readPilot('TIKTOK_SHOP',[header,second,first].join('\n')).fingerprint);
  assert.doesNotMatch(JSON.stringify(pilot.records),/0900000000|Người thử nghiệm/);
  assert.throws(()=>readPilot('SHOPEE',[header,first].join('\n')));
});

test('quyền thư mục lấy quy tắc gần nhất và chỉ khớp theo thành phần đường dẫn',()=>{
  const grants:{path:string;permission:Permission}[]=[
    {path:'Hồ sơ',permission:'WRITE'},
    {path:'Hồ sơ/Kín',permission:'DENY'},
    {path:'Hồ sơ/Kín/Chia sẻ',permission:'READ'},
  ];
  assert.equal(effective(grants,'Hồ sơ/Ảnh/tệp.jpg'),'WRITE');
  assert.equal(effective(grants,'Hồ sơ/Kín/tệp.txt'),'DENY');
  assert.equal(effective(grants,'Hồ sơ/Kín/Chia sẻ/kết quả.txt'),'READ');
  assert.equal(effective(grants,'Hồ sơ khác/tệp.txt'),'DENY');
  assert.equal(contains('a/b','a/b2/file'),false);
});

test('ổ hệ thống mở vùng dữ liệu nhưng giữ ranh giới cho đường dẫn hệ thống và mount lồng',
  {skip:process.platform!=='linux'},()=>{
    const volume:DiskVolume={id:'disk-system',mount:'/',device:'8:3',system:true,home:'/home/operator'};
    assert.equal(diskPathAllowed(volume,'/home/operator/Dự án/Bản vẽ.pdf'),true);
    assert.equal(diskPathAllowed(volume,'/home/operator/Tải về'),true);
    assert.equal(diskNavigationBoundary(volume,'/home/operator'),true);
    assert.equal(diskPathAllowed(volume,'/home/operator/.ssh'),false);
    assert.equal(diskPathAllowed(volume,'/home/operator/Dự án/credentials.json'),false);
    assert.equal(diskPathAllowed(volume,'/home/operator/doto-v70-stage/media'),false);
    assert.equal(diskPathAllowed(volume,'/home/operator2/Documents'),false);
    assert.equal(diskPathAllowed(volume,'/etc'),false);
    assert.equal(diskNestedMount(volume,'/mnt/backup/file',[{path:'/mnt/backup',sourceRoot:'/',device:'8:4'}]),true);
    assert.equal(diskNestedMount(volume,'/mnt/backup-note',[{path:'/mnt/backup',sourceRoot:'/',device:'8:4'}]),false);
  });

test('tải lên độc quyền và khôi phục trong vùng chia sẻ, chặn liên kết tượng trưng',async()=>{
  const root=await mkdtemp(join(tmpdir(),'doto-agent-test-'));
  const folder=join(root,'shared');
  try {
    await mkdir(folder);
    await chmod(folder,0o700);
    const storage=new Storage([{id:'shared',label:'Test',path:folder,writable:true}]);
    const file={root:'shared',path:'receipt.txt'};
    assert.equal(filePath.safeParse('../private').success,false);
    assert.equal(filePath.safeParse('.dotoapp-trash/a').success,false);
    await storage.upload(file,Readable.from([Buffer.from('synthetic')]),9);
    await assert.rejects(storage.upload(file,Readable.from([Buffer.from('bad')]),3));
    await assert.rejects(storage.upload({root:'shared',path:'incomplete.txt'},Readable.from([Buffer.from('a')]),2));
    const {ticket}=await storage.mutate({operation:'trash',...file});
    assert.ok(ticket);
    await storage.mutate({operation:'restore',...file,ticket:ticket!});
    assert.equal(await readFile(join(folder,file.path),'utf8'),'synthetic');
    await symlink(root,join(folder,'external'),'junction');
    await assert.rejects(storage.list({root:'shared',path:'external'}));
    assert.deepEqual((await storage.list({root:'shared',path:''})).entries.map(item=>item.name),['receipt.txt']);
  } finally {
    await rm(root,{recursive:true,force:true});
  }
});

test('nén và khôi phục thư mục lồng nhau trong vùng lưu trữ',{skip:process.platform!=='linux'},async()=>{
  const folder=await mkdtemp(join(tmpdir(),'doto-archive-test-'));
  try {
    const storage=new Storage([{id:'data',label:'Test',path:folder,writable:true}]);
    await storage.mutate({operation:'mkdir',root:'data',path:'source'});
    await storage.upload({root:'data',path:'source/readme.txt'},Readable.from([Buffer.from('hello')]),5);
    await storage.mutate({operation:'chmod',root:'data',path:'source/readme.txt',mode:'640'});
    assert.equal((await storage.list({root:'data',path:'',q:'readme',recursive:'1'})).entries[0]?.mode,'640');
    await storage.mutate({operation:'archive',root:'data',path:'source',destination:{root:'data',path:'proof.tar.gz'}});
    await storage.mutate({operation:'extract',root:'data',path:'proof.tar.gz',destination:{root:'data',path:'output'}});
    assert.equal(await readFile(join(folder,'output','source','readme.txt'),'utf8'),'hello');
  } finally {
    await rm(folder,{recursive:true,force:true});
  }
});
