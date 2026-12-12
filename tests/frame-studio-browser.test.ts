import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp,readdir,rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import pg from 'pg';
import { chromium,type Browser,type Page } from 'playwright';
import { build } from 'vite';
import { setAccount } from '../apps/api/identity.js';
import { migrate } from '../apps/api/migrate.js';
import { makeApp } from '../apps/api/server.js';

const studioPath='/ghep-khung-san-pham';
const actor='frame-browser-fixture', password='synthetic owner password';
const queue=(page:Page)=>page.locator('.frame-studio-queue-list > li');
const status=(page:Page)=>page.locator('.frame-studio-status');
async function importPhotos(page:Page,prefix:string,count:number) {
  await page.evaluate(async ({prefix,count})=>{
    const clipboard=new DataTransfer();
    for(let i=0;i<count;i++) {
      const canvas=document.createElement('canvas');
      canvas.width=i%2===0?170:80;
      canvas.height=i%2===0?90:180;
      const draw=canvas.getContext('2d')!;
      draw.fillStyle='#fff';
      draw.fillRect(0,0,canvas.width,canvas.height);
      draw.fillStyle='#c71462';
      draw.beginPath();
      draw.arc(canvas.width*.5,canvas.height*.5,canvas.width*.29,0,Math.PI*2);
      draw.fill();
      draw.fillStyle='#fff';
      draw.beginPath();
      draw.arc(canvas.width*.5,canvas.height*.5,canvas.width*.085,0,Math.PI*2);
      draw.fill();
      const src=await new Promise<Blob>(resolve=>canvas.toBlob(blob=>resolve(blob!)));
      clipboard.items.add(new File([src],prefix+'-'+i+'.png',{type:'image/png'}));
    }
    const dest=document.querySelector('.frame-studio')!;
    dest.dispatchEvent(prefix==='bulk'?new DragEvent('drop',{dataTransfer:clipboard,bubbles:true,cancelable:true}):
      new ClipboardEvent('paste',{clipboardData:clipboard,bubbles:true,cancelable:true}));
  },{prefix,count});
}
async function countQueue(page:Page,expected:number) {
  await page.waitForFunction(count=>document.querySelectorAll('.frame-studio-queue-list > li').length===count,expected);
}
function pngSize(bytes:Uint8Array) {
  assert.deepEqual([...bytes.slice(0,8)],[137,80,78,71,13,10,26,10]);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  return [view.getUint32(16),view.getUint32(20)];
}
async function readDownload(page:Page,count:number) {
  const exportPanel=page.getByRole('region',{name:'Tùy chọn xuất ảnh'});
  const [received]=await Promise.all([page.waitForEvent('download'),exportPanel.getByRole('button',{name:'Xuất '+count+' ảnh'}).click()]);
  const contents:Buffer[]=[];
  const stream=await received.createReadStream();
  for await (const chunk of stream) contents.push(chunk);
  return {name:received.suggestedFilename(),data:Buffer.concat(contents)};
}

test('Frame Studio browser checks storage, editing, 4096 PNG, ZIP, and real local AI with retry',{
  skip:!process.env.TEST_DATABASE_URL||!process.env.TEST_BROWSER_CHANNEL, timeout:210_000,
},async(t)=>{
  const dbUrl=new URL(process.env.TEST_DATABASE_URL!);
  const management=new pg.Pool({connectionString:dbUrl.href});
  const name='doto_frame_'+randomUUID().replaceAll('-','');
  const frontend=await mkdtemp(join(tmpdir(),'.doto-frame-browser-'));
  const desktopFrontend=await mkdtemp(join(tmpdir(),'.doto-frame-desktop-'));
  let pool:pg.Pool|undefined,app:Awaited<ReturnType<typeof makeApp>>|undefined,browser:Browser|undefined;
  let created=false;
  try {
    await management.query('CREATE DATABASE '+name);
    created=true;
    dbUrl.pathname='/'+name;
    pool=new pg.Pool({connectionString:dbUrl.href});
    await migrate(pool);
    await setAccount(pool,actor,password,'OPERATOR');
    await build({configFile:fileURLToPath(new URL('../apps/web/vite.config.ts',import.meta.url)),logLevel:'error',
      build:{outDir:frontend,emptyOutDir:true}});
    const assets=await readdir(join(frontend,'assets'));
    assert.ok(!assets.some(file=>/\.onnx$|^ort[.-]|^background-removal-/.test(file)));
    app=await makeApp(pool,frontend);
    await app.listen(0,'127.0.0.1');
    const base='http://127.0.0.1:'+(app.getHttpServer().address() as AddressInfo).port;
    process.env.PUBLIC_ORIGIN=base;
    browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL,args:['--disable-webgpu']});
    const context=await browser.newContext({viewport:{width:1450,height:980},acceptDownloads:true});
    await context.addInitScript(`(() => {
      const active = new Set(), create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
      Reflect.set(window, '__dotoObjectUrls', active);
      URL.createObjectURL = blob => { const url = create(blob); active.add(url); return url; };
      URL.revokeObjectURL = url => { active.delete(url); revoke(url); };
    })()`);
    const page=await context.newPage();
    page.setDefaultTimeout(12_000);
    const imageUploads:string[]=[];
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if (url.origin!==base) {
        if(url.protocol==='blob:') await route.continue();
        else {imageUploads.push(req.url());await route.abort();}
        return;
      }
      if(req.resourceType()!=='document'&&req.method()==='POST'&&url.pathname!=='/api/auth/login') imageUploads.push(req.url());
      await route.continue();
    });
    const login=await context.request.post(base+'/api/auth/login',{headers:{origin:base},data:{login:actor,password}});
    assert.equal(login.status(),200);
    assert.equal((await page.goto(base+'/tong-quan'))?.status(),200);
    await page.getByRole('link',{name:'Ghép khung sản phẩm'}).click();
    assert.equal(new URL(page.url()).pathname,studioPath);
    await page.getByRole('heading',{name:'Thả ảnh sản phẩm vào đây'}).waitFor();
    assert.equal(await page.getByLabel('Tách nền tự động').count(),0);
    assert.equal((await context.request.get(base+'/frame-studio/models/u2netp.onnx')).status(),404);
    await importPhotos(page,'sample',10);
    await countQueue(page,10);
    await importPhotos(page,'bulk',95);
    await countQueue(page,105);
    assert.equal(await page.getByRole('button',{name:'Tách nền ảnh này',exact:true}).count(),0);
    assert.equal(await page.getByText('Sửa mặt nạ',{exact:true}).count(),0);

    await t.test('loads separate frame settings and preserves the original logo during edit and export',async()=>{
      await page.getByRole('button',{name:'Viền tiêu chuẩn',exact:true}).click();
      await page.getByRole('button',{name:'Áp dụng khung cho tất cả'}).click();
      await queue(page).nth(1).getByRole('button').click();
      assert.equal(await page.locator('.frame-studio-preview-bar small').textContent(),'Viền tiêu chuẩn');
      await page.getByRole('button',{name:'Bục kem',exact:true}).click();
      await queue(page).nth(0).getByRole('button').click();
      assert.equal(await page.locator('.frame-studio-preview-bar small').textContent(),'Viền tiêu chuẩn');
      await page.getByRole('button',{name:'Bục kem',exact:true}).click();

      const canvas=page.locator('.frame-studio-canvas canvas');
      await page.waitForFunction(()=>{
        const node=document.querySelector<HTMLCanvasElement>('.frame-studio-canvas canvas');
        return node?.getContext('2d')?.getImageData(4,4,1,1).data[3]===255;
      });
      await canvas.scrollIntoViewIfNeeded();
      const bounds=(await canvas.boundingBox())!;
      const original=Number(await page.getByLabel('X (%)',{exact:true}).inputValue());
      await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.48);
      await page.mouse.down();
      await page.mouse.move(bounds.x+bounds.width*.62,bounds.y+bounds.height*.48,{steps:6});
      await page.mouse.up();
      assert.notEqual(Number(await page.getByLabel('X (%)',{exact:true}).inputValue()),original);
      await page.getByRole('button',{name:'Hoàn tác',exact:true}).click();
      assert.equal(Number(await page.getByLabel('X (%)',{exact:true}).inputValue()),original);
      await page.getByRole('button',{name:'Làm lại',exact:true}).click();
      await page.getByRole('button',{name:'Căn ngang'}).click();
      const resize=page.getByRole('button',{name:'Kéo để đổi kích thước'});
      await resize.scrollIntoViewIfNeeded();
      const handle=(await resize.boundingBox())!;
      await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
      await page.mouse.down();
      await page.mouse.move(handle.x+34,handle.y+24,{steps:5});
      await page.mouse.up();
      assert.notEqual(await page.getByLabel('Rộng (%)',{exact:true}).inputValue(),'100');
      await canvas.focus();
      await page.keyboard.press('Shift+ArrowRight');
      assert.ok(Number(await page.getByLabel('X (%)',{exact:true}).inputValue())>50);
      await page.getByRole('button',{name:'Căn ngang'}).click();

      await page.getByRole('button',{name:'Xuất ảnh',exact:true}).click();
      await page.getByLabel('Kích thước',{exact:true}).selectOption('4096');
      const png=await readDownload(page,1);
      assert.deepEqual(pngSize(png.data),[4096,4096]);
      await status(page).getByText('Đã xuất 1 ảnh.').waitFor();
      await page.getByLabel('Kích thước',{exact:true}).selectOption('native');
      const native=await readDownload(page,1);
      assert.deepEqual(pngSize(native.data),[1254,1254]);
      const matches=await page.evaluate(async bytes=>{
        const source=await (await fetch('/frame-studio/templates/doto-01.png')).blob();
        const composite=new Blob([Uint8Array.from(atob(bytes),char=>char.charCodeAt(0))],{type:'image/png'});
        const [before,after]=await Promise.all([source,composite].map(async blob=>{
          const bitmap=await createImageBitmap(blob);
          const canvas=document.createElement('canvas');canvas.width=1254;canvas.height=1254;
          const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();
          return [...ctx.getImageData(330,40,550,105).data];
        }));
        return before?.every((byte,i)=>byte===after?.[i])??false;
      },native.data.toString('base64'));
      assert.equal(matches,true);
      await status(page).getByText('Đã xuất 1 ảnh.').waitFor();
      await page.getByLabel('Định dạng',{exact:true}).selectOption('webp');
      const webp=await readDownload(page,1);
      assert.equal(webp.data.subarray(8,16).toString(),'WEBPVP8L');
      await page.getByLabel('Định dạng',{exact:true}).selectOption('png');
      await status(page).getByText('Đã xuất 1 ảnh.').waitFor();
      await page.getByRole('checkbox',{name:'Chọn sample-0.png',exact:true}).check();
      await page.getByRole('checkbox',{name:'Chọn sample-1.png',exact:true}).check();
      await page.getByLabel('Phạm vi').selectOption('selected');
      const zip=await readDownload(page,2);
      const entries=Object.entries(unzipSync(zip.data));
      assert.equal(entries.length,2);
      assert.ok(entries.every(([,bytes])=>pngSize(bytes).join()==='1254,1254'));
      await status(page).getByText('Đã xuất 2 ảnh.').waitFor();
      await page.getByRole('button',{name:'Đóng',exact:true}).last().click();
      await page.reload();
      await countQueue(page,105);
      assert.equal(await page.locator('.frame-studio-preview-bar small').textContent(),'Bục kem');
    });

    await t.test('packs AI only for Desktop and processes ten local masks after retry',async()=>{
      await page.getByRole('link',{name:'Tổng quan',exact:true}).click();
      await page.waitForFunction(()=>Reflect.get(window,'__dotoObjectUrls').size===0);
      await context.close();
      await app?.close();
      assert.ok(pool&&browser);
      await build({configFile:fileURLToPath(new URL('../apps/web/vite.config.ts',import.meta.url)),
        mode:'desktop',logLevel:'error',build:{outDir:desktopFrontend,emptyOutDir:true}});
      app=await makeApp(pool,desktopFrontend);
      await app.listen(0,'127.0.0.1');
      const desktopBase='http://127.0.0.1:'+(app.getHttpServer().address() as AddressInfo).port;
      process.env.PUBLIC_ORIGIN=desktopBase;
      const desktopContext=await browser.newContext();
      await desktopContext.addInitScript(`Reflect.set(window, '__TAURI_INTERNALS__', {
        async invoke(command, args) {
          if (command !== 'api_request') return null;
          const payload = args.payload;
          const response = await fetch('/api' + args.path, payload == null ? undefined : {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
          });
          return {status:response.status, body:await response.json()};
        },
      });`);
      let modelFetches=0;
      await desktopContext.route('**/*',async route=>{
        const request=route.request(), url=new URL(request.url());
        if (url.origin!==desktopBase) {
          if (url.protocol==='blob:') await route.continue();
          else { imageUploads.push(url.href);await route.abort(); }
          return;
        }
        if (request.method()==='POST') imageUploads.push(url.href);
        if (/\/u2netp-[^/]+\.onnx$/.test(url.pathname)&&++modelFetches===1) {await route.abort();return;}
        await route.continue();
      });
      assert.equal((await desktopContext.request.post(desktopBase+'/api/auth/login',{
        headers:{origin:desktopBase},data:{login:actor,password},
      })).status(),200);
      const desktopPage=await desktopContext.newPage();
      desktopPage.setDefaultTimeout(12_000);
      await desktopPage.goto(desktopBase+'/#'+studioPath);
      await desktopPage.getByRole('heading',{name:'Thả ảnh sản phẩm vào đây'}).waitFor();
      assert.equal(await desktopPage.getByLabel('Tách nền tự động').isChecked(),false);
      await importPhotos(desktopPage,'first',1);
      await countQueue(desktopPage,1);
      await desktopPage.getByRole('button',{name:'Tách nền ảnh này',exact:true}).click();
      await status(desktopPage).getByText(/1 ảnh cần thử lại/).waitFor();
      assert.equal(await queue(desktopPage).first().getByText('Cần thử lại').count(),1);
      await desktopPage.getByRole('button',{name:'Thử tách nền lại',exact:true}).click();
      await status(desktopPage).getByText('Đã tách nền 1/1 ảnh.').waitFor({timeout:65_000});
      assert.equal(await queue(desktopPage).first().getByText('Đã tách nền').count(),1);
      await desktopPage.getByLabel('Tách nền tự động').check();
      await importPhotos(desktopPage,'ai',9);
      await countQueue(desktopPage,10);
      await status(desktopPage).getByText(/Đã tách nền 9\/9 ảnh/).waitFor({timeout:90_000});
      assert.equal(await desktopPage.locator('.frame-studio-queue-list small').getByText('Đã tách nền',{exact:true}).count(),10);
      assert.equal(modelFetches,2);
      assert.deepEqual(imageUploads,[]);
    });
  } finally {
    await browser?.close();
    await app?.close();
    await pool?.end();
    if (created) await management.query('DROP DATABASE '+name+' WITH (FORCE)');
    await management.end();
    await rm(frontend,{recursive:true,force:true,maxRetries:3});
    await rm(desktopFrontend,{recursive:true,force:true,maxRetries:3});
  }
});
