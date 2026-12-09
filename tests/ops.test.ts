import assert from 'node:assert/strict';
import { chmod,lstat,mkdtemp,mkdir,readFile,rename,rm,statfs,symlink,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import test from 'node:test';
import { Storage } from '../apps/host-agent/storage.js';
import { FolderReplicas } from '../apps/host-agent/folder-replicas.js';
import { FolderPairs } from '../apps/host-agent/folder-pairs.js';
import { filePath,type SyncEntry } from '../packages/contracts/host-ops.js';
import { readPilot } from '../packages/adapters/shop-pilot.js';
import { contains,effective,type Permission } from '../apps/api/file-access.js';
import { syncFoldersOverlap } from '../apps/api/folder-syncs.js';
import { compareSyncVersions } from '../apps/api/bidirectional-sync.js';
import { conflictCopyPath } from '../apps/api/conflict-resolution.js';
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

test('bản xuất Shopee đi qua cùng bước đối soát và loại dữ liệu người nhận',()=>{
  const header='Mã đơn hàng,Mã SKU phân loại hàng,Trạng thái đơn hàng,Số lượng,Người nhận';
  const lines=['S-1,SKU-1,Hoàn thành,2,Tài khoản mẫu','S-2,SKU-2,Đang giao,1,Tài khoản mẫu'];
  const report=readPilot('SHOPEE',[header,...lines].join('\n'));
  assert.equal(report.totals.orders,2);
  assert.equal(report.totals.units,3);
  assert.equal(report.fingerprint,readPilot('SHOPEE',[header,...lines.slice().reverse()].join('\n')).fingerprint);
  assert.doesNotMatch(JSON.stringify(report.records),/Tài khoản mẫu/);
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

test('bản sao thư mục cập nhật tệp đổi, giữ tệp bị bỏ và dọn lượt truyền lỗi',
  {skip:process.platform!=='linux'},async context=>{
    const root=await mkdtemp(join(tmpdir(),'doto-sync-test-'));
    const id='60ad1d9b-121a-4fe6-8062-71f880395727';
    try {
      const {bsize,bavail}=await statfs(root,{bigint:true});
      if (bsize*bavail<5n*1024n**3n+32n) {context.skip('Cần dung lượng thử lớn hơn 5 GiB.');return;}
      const destination=new FolderReplicas(root);
      const path='Thư mục/dữ liệu.txt';
      const entries:SyncEntry[]=[{path:'Thư mục',type:'directory'},{path,type:'file',size:3,ref:'one'}];
      assert.deepEqual(await destination.plan(id,entries),{missing:[1]});
      await destination.upload(id,path,Readable.from([Buffer.from('one')]),3);
      await destination.finish(id,entries);
      assert.deepEqual(await destination.plan(id,entries),{missing:[]});
      const changed:SyncEntry[]=[entries[0]!,{path,type:'file',size:3,ref:'two'}];
      assert.deepEqual(await destination.plan(id,changed),{missing:[1]});
      await assert.rejects(destination.upload(id,path,Readable.from([Buffer.from('x')]),3));
      assert.equal(await readFile(join(root,id,path),'utf8'),'one');
      await destination.upload(id,path,Readable.from([Buffer.from('two')]),3);
      await destination.finish(id,changed);
      await destination.plan(id,[]);
      await destination.finish(id,[]);
      assert.equal(await readFile(join(root,id,path),'utf8'),'two');
      await assert.rejects(destination.plan(id,[{path,type:'directory'}]));
    } finally {
      await rm(root,{recursive:true,force:true});
    }
  });

test('lịch cặp nhận diện thư mục lồng nhau qua các vùng lưu trữ và tách riêng từng máy',()=>{
  const origin={node:'master',root:'disk-system',path:'home/operator/data',scope:'/home/operator/data',ref:'a'};
  const child={node:'master',root:'data',path:'child',scope:'/home/operator/data/child',ref:'b'};
  assert.equal(syncFoldersOverlap(origin,child),true);
  assert.equal(syncFoldersOverlap(origin,{...child,node:'backup'}),false);
  assert.equal(syncFoldersOverlap(origin,{...child,scope:'/home/operator/dataset'}),false);
  assert.equal(syncFoldersOverlap(origin,{...origin,path:origin.path+'/child',scope:null,ref:'c'}),true);
  assert.equal(syncFoldersOverlap(origin,{...child,scope:'/alias/data',ref:'a'}),true);
});

test('đồng bộ hai chiều nhận thay đổi từ từng máy và tách bản sửa đồng thời để so sánh',()=>{
  const baseline={leftRef:'a',rightRef:'b'};
  assert.equal(compareSyncVersions('a','b',baseline,false),'skip');
  assert.equal(compareSyncVersions('x','b',baseline,false),'left');
  assert.equal(compareSyncVersions('a','y',baseline,false),'right');
  assert.equal(compareSyncVersions('x','y',baseline,false),'compare');
  assert.equal(compareSyncVersions('a','b',undefined,false),'compare');
  assert.equal(compareSyncVersions('x','b',baseline,true),'compare');
  assert.equal(compareSyncVersions(undefined,'b',baseline,false),'right');
  assert.equal(compareSyncVersions('a',undefined,baseline,true),'left');
});

test('giữ hai bản tạo tên tệp ổn định trong cùng thư mục và tuân giới hạn phân vùng',()=>{
  const id='83ee6b04-b1d8-4146-a862-eadb8515dbff';
  assert.equal(conflictCopyPath('Dự án/tệp.tar.gz',id),'Dự án/tệp - xung-dot-83ee6b04-b1d.tar.gz');
  const copy=conflictCopyPath('Dự án/'+'ả'.repeat(210)+'.txt',id);
  assert.equal(filePath.safeParse(copy).success,true);
  assert.ok(Buffer.byteLength(copy.split('/').at(-1)!)<=255);
  assert.notEqual(conflictCopyPath('tệp.txt',id),conflictCopyPath('tệp.txt','97aa7d04-b1d8-4146-a862-eadb8515dbff'));
});

test('tìm tệp đã mất hỗ trợ thư mục con bị xóa và giữ ranh giới của cặp',
  {skip:process.platform!=='linux'},async()=>{
    const root=await mkdtemp(join(tmpdir(),'doto-lost-versions-test-'));
    try {
      const pair=join(root,'pair');
      await mkdir(pair);
      await mkdir(join(pair,'occupied'));
      await writeFile(join(pair,'live.txt'),'live');
      await symlink(root,join(pair,'alias'));
      const storage=new Storage([{id:'data',label:'Test',path:root,writable:true}]);
      const location={root:'data',path:'pair'};
      const anchor={...location,ref:(await storage.syncReference(location)).ref};
      assert.deepEqual(await storage.missingVersionPaths(anchor,
        ['lost.txt','gone/report.txt','live.txt','live.txt/branch.txt','alias/lost.txt','occupied','credentials.json']),
      {absent:['lost.txt','gone/report.txt'],rootMissing:false});
      await rename(pair,pair+'-old');
      await mkdir(pair);
      await assert.rejects(storage.missingVersionPaths(anchor,['lost.txt']),/Thư mục của cặp đã đổi/);
    } finally {await rm(root,{recursive:true,force:true});}
  });

test('dựng lại gốc cặp ghi nhận đúng thư mục và chặn thay thế bằng thư mục khác',
  {skip:process.platform!=='linux'},async()=>{
    const root=await mkdtemp(join(tmpdir(),'doto-root-recovery-test-'));
    try {
      const original=join(root,'nested','pair');
      await mkdir(original,{recursive:true});
      const storage=new Storage([{id:'data',label:'Test',path:root,writable:true}]);
      const folder={root:'data',path:'nested/pair'};
      const anchor={...folder,ref:(await storage.syncReference(folder)).ref};
      await rename(join(root,'nested'),join(root,'old'));
      assert.deepEqual(await storage.missingVersionPaths(anchor,['report.txt']),{absent:['report.txt'],rootMissing:true});
      let receipt:Parameters<Storage['recoverSyncRoot']>[1];
      const recovered=await storage.recoverSyncRoot(anchor,undefined,async mark=>{receipt=mark;});
      assert.notEqual(recovered.ref,anchor.ref);
      assert.deepEqual(await storage.recoverSyncRoot(anchor,receipt,async()=>{throw Error('Biên nhận phải được tái sử dụng');}),recovered);
      await assert.rejects(storage.recoverSyncRoot(anchor,undefined,async()=>{}),/thư mục khác/);
      assert.equal((await storage.syncReference(folder)).ref,recovered.ref);
    } finally {await rm(root,{recursive:true,force:true});}
  });

test('cặp thư mục giữ dữ liệu đích riêng, nhận tệp giống nhau và bảo vệ thay đổi ở đích',
  {skip:process.platform!=='linux'},async context=>{
    const root=await mkdtemp(join(tmpdir(),'doto-paired-test-'));
    const id='60ad1d9b-121a-4fe6-8062-71f880395727';
    try {
      const {bsize,bavail}=await statfs(root,{bigint:true});
      if (bsize*bavail<5n*1024n**3n+32n) {context.skip('Cần dung lượng thử lớn hơn 5 GiB.');return;}
      const copies=join(root,'replicas'),data=join(root,'data'),dest=join(data,'dest');
      await mkdir(copies,{mode:0o700});
      await mkdir(dest,{recursive:true,mode:0o700});
      const storage=new Storage([{id:'data',label:'Test',path:data,writable:true}]);
      const pairs=new FolderPairs(storage,new FolderReplicas(copies));
      const selected={root:'data',path:'dest'};
      const binding={...selected,ref:(await storage.syncReference(selected,true)).ref};
      await writeFile(join(dest,'keep.txt'),'data only on destination');
      await writeFile(join(dest,'match.txt'),'same');
      await writeFile(join(dest,'clash.txt'),'left');
      const matchInode=(await lstat(join(dest,'match.txt'))).ino;
      const entry=(path:string,data:string,ref:string) => ({path,type:'file' as const,size:Buffer.byteLength(data),ref});
      const upload=(path:string,data:string,ref:string)=>pairs.upload(id,path,ref,Readable.from([Buffer.from(data)]),Buffer.byteLength(data));
      const first=[entry('match.txt','same','first'),entry('managed.txt','new','created')];
      assert.deepEqual(await pairs.plan(id,binding,first),{missing:[0,1]});
      await upload('match.txt','same','first');
      await upload('managed.txt','new','created');
      assert.equal((await lstat(join(dest,'match.txt'))).ino,matchInode);
      assert.deepEqual(await pairs.plan(id,binding,first),{missing:[]});
      assert.deepEqual(await pairs.plan(id,binding,[entry('clash.txt','diff','source')]),{missing:[0]});
      await assert.rejects(upload('clash.txt','diff','source'),/Tệp đích đã có nội dung khác/);
      assert.equal(await readFile(join(dest,'clash.txt'),'utf8'),'left');
      await pairs.plan(id,binding,[entry('managed.txt','updated','next')]);
      await upload('managed.txt','updated','next');
      assert.equal(await readFile(join(dest,'managed.txt'),'utf8'),'updated');
      await writeFile(join(dest,'managed.txt'),'manual edit');
      await assert.rejects(pairs.plan(id,binding,[entry('managed.txt','updated','next')]),/đã được chỉnh sửa/);
      assert.equal(await readFile(join(dest,'managed.txt'),'utf8'),'manual edit');
      assert.equal(await readFile(join(dest,'keep.txt'),'utf8'),'data only on destination');
      await rename(dest,dest+'-old');
      await mkdir(dest);
      await assert.rejects(pairs.plan(id,binding,[]),/Thư mục đích đã đổi/);
    } finally {await rm(root,{recursive:true,force:true});}
  });

test('chép hai chiều xác thực phiên bản đích và lưu nguyên bản xung đột', {skip:process.platform!=='linux'},async context=>{
  const root=await mkdtemp(join(tmpdir(),'doto-both-test-'));
  const pairId='60ad1d9b-121a-4fe6-8062-71f880395727',copyId='8f972fc7-be9a-4f77-a5f1-5d34d22673b6';
  try {
    const {bsize,bavail}=await statfs(root,{bigint:true});
    if (bsize*bavail<5n*1024n**3n+32n) {context.skip('Cần dung lượng thử lớn hơn 5 GiB.');return;}
    const copies=join(root,'replicas'),data=join(root,'data');
    await mkdir(copies,{mode:0o700});
    await mkdir(data,{mode:0o700});
    const storage=new Storage([{id:'data',label:'Test',path:data,writable:true}]);
    const replicas=new FolderReplicas(copies);
    const pairs=new FolderPairs(storage,replicas);
    const dest={root:'data',path:''};
    const binding={...dest,ref:(await storage.syncReference(dest,true)).ref};
    await pairs.bind(pairId,binding,['empty']);
    const asStream=(body:string)=>Readable.from([Buffer.from(body)]);
    const first=await pairs.exchange(pairId,'note.txt',undefined,asStream('one'),3);
    await assert.rejects(pairs.exchange(pairId,'note.txt',undefined,asStream('two'),3),/đã được chỉnh sửa/);
    const file={root:'data',path:'note.txt'};
    const opened=await storage.download(file,first.ref,true);
    await replicas.snapshot(copyId,opened.name,opened.stream,opened.size,async()=>{
      assert.equal((await storage.object(file)).ref,first.ref);
    });
    const stale=await storage.download(file,first.ref,true);
    await pairs.exchange(pairId,'note.txt',first.ref,asStream('two'),3);
    await assert.rejects(stale.stream.toArray(),/Tệp nguồn đang thay đổi/);
    await assert.rejects(pairs.exchange(pairId,'note.txt',first.ref,asStream('bad'),3),/đã được chỉnh sửa/);
    assert.equal(await readFile(join(data,'note.txt'),'utf8'),'two');
    assert.equal(await readFile(join(copies,copyId,'note.txt'),'utf8'),'one');
  } finally {await rm(root,{recursive:true,force:true});}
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
