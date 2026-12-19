const $=id=>document.getElementById(id)
const vocabulary={
 production:['Sản xuất','Production'],spool:['Nhập cuộn','Register spool'],batch:['Ghi nhận lô','Record batch'],schedule:['Lên lịch','Schedule'],finishTask:['Đã bảo trì','Mark serviced'],
 sku:['Mã SKU','SKU'],price:['Giá mua ₫','Price VND'],grams:['Khối lượng (g)','Weight (g)'],low:['Báo sắp hết (g)','Low (g)'],
 reel:['Mã cuộn','Spool ID'],good:['Đạt','Good'],failed:['Lỗi','Rejected'],skipped:['Bỏ qua','Skipped'],electricity:['Điện','Power'],depreciation:['Khấu hao','Depreciation'],labor:['Nhân công','Labor'],parts:['Phụ kiện','Parts'],packaging:['Bao bì','Packaging'],rejects:['Phí lỗi bổ sung','Other loss'],printer:['Máy','Printer'],task:['Công việc','Task'],due:['Hạn','Due date'],expense:['Chi phí','Expense'],save:['Lưu','Save'],today:['Hôm nay','Today'],unit:['Giá vốn/đạt','Unit cost'],replace:['In bù','Reprint'],invalid:['Chưa xác nhận lưu. Kiểm tra dữ liệu và tải lại trước khi thử tiếp.','Save unconfirmed. Refresh before retrying.'],
 login:['Đăng nhập','Sign in'],account:['Tài khoản','Account'],password:['Mật khẩu','Password'],logout:['Thoát','Sign out'],
 title:['Xưởng in 3D','Print farm'],history:['Dữ liệu gần nhất','Recent readings'],all:['Tất cả','All'],
 search:['Tìm tên máy, nhóm, tệp…','Search printer, group, file…'],brand:['Dòng máy','Model'],state:['Trạng thái','State'],
 live:['Đang kết nối với trung tâm','Central connected'],lost:['Mất kết nối · Dữ liệu cũ','Disconnected · Stale data'],
 empty:['Chưa có máy phù hợp','No matching printers'],denied:['Không đăng nhập được. Kiểm tra tài khoản hoặc thử lại sau.','Could not sign in. Check credentials or retry later.'],
 PRINTING:['Đang in','Printing'],PAUSED:['Tạm dừng','Paused'],OFFLINE:['Mất kết nối','Offline'],FAILED:['Lỗi','Failed'],
 UNKNOWN:['Chưa rõ','Unknown'],IDLE:['Sẵn sàng','Idle'],COMPLETED:['Hoàn tất','Completed'],CANCELLED:['Đã hủy','Cancelled'],
 HEATING:['Gia nhiệt','Heating'],PREPARING:['Chuẩn bị','Preparing'],CALIBRATING:['Hiệu chỉnh','Calibrating'],MAINTENANCE:['Bảo trì','Maintenance'],
 grid:['Lưới','Grid'],list:['Danh sách','List'],detail:['Chi tiết','Details'],file:['Tệp','File'],left:['Còn lại','Remaining'],layer:['Lớp','Layer'],
 bed:['Bàn in','Bed'],nozzle:['Đầu in','Nozzle'],chamber:['Buồng in','Chamber'],seen:['Nhận lúc','Last update'],
 waiting:['Chưa nhận được ảnh','No recent image'],locked:['Chỉ đọc · Chưa xác minh điều khiển','Read only · Controls unverified'],
 error:['Mã lỗi','Error codes'],material:['Nhựa','Filament'],finish:['Dự kiến xong','Expected finish']
}
let lang=Number(localStorage.lang==='en'),rows=[],ws,timer,list=false,wall=false,page=0,selected,online=false,session=0
const t=k=>vocabulary[k]?.[lang]??k
const fmt=n=>n??'—'
const time=v=>v?new Date(v).toLocaleString(lang?'en-GB':'vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—'
const temp=v=>v==null?'—':v+' °C'
const duration=n=>n==null?'—':Math.floor(n/3600)+'h '+Math.floor(n/60)%60+'m'
const node=(tag,txt,cls)=>{const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e}
const pins=new Set(JSON.parse(localStorage.pins||'[]'))
function options(id,items){
 const e=$(id),prior=e.value
 e.replaceChildren(new Option(t(id),''))
 for(const k of new Set(items))e.add(new Option(t(k),k))
 e.value=prior
}
function translate(){
 document.documentElement.lang=lang?'en':'vi'
 $('language').textContent=lang?'VI':'EN'
 for(const e of document.querySelectorAll('[data-t]'))e.textContent=t(e.dataset.t)
 $('search').placeholder=t('search')
 options('brand',rows.map(p=>p.model))
 options('state',Object.keys(vocabulary).filter(k=>k===k.toUpperCase()))
 render()
}
function detail(p){
 const dl=node('dl','')
 const entries={state:t(p.state),file:fmt(p.job),layer:fmt(p.layer)+' / '+fmt(p.layers),left:duration(p.remaining),finish:p.remaining!=null?time(p.at+p.remaining*1000):'—',
 nozzle:p.nozzle?.map((v,i)=>temp(v)+' / '+temp(p.targets?.[i])).join(' · ')||'—',bed:temp(p.bed)+' / '+temp(p.bedTarget),chamber:temp(p.chamber),
 material:p.slots?.map(s=>[s.id,s.material,s.color].join(' ')).join(', ')||'—',error:[...(p.errors||[]),...(p.flags||[])].join(', ')||'—',seen:time(p.at)}
 for(const [k,v] of Object.entries(entries))dl.append(node('dt',t(k)),node('dd',v))
 $('info').replaceChildren(dl,node('small',t('locked')))
}
async function openDetail(p){
 selected=p.id
 $('details').querySelector('h2').textContent=p.name
 detail(p)
 $('records').replaceChildren()
 $('details').showModal()
 const r=await fetch('/api/printers/'+p.id+'/history')
 const readings=r.ok?await r.json():[]
 if(selected===p.id)for(const x of readings)$('records').append(node('p',time(x.at)+' · '+t(x.state)+' · '+fmt(x.percent)+'%'))
}
const cameras=new Map()
function release(id){
 const img=cameras.get(id)
 if(img?.src)URL.revokeObjectURL(img.src)
 cameras.delete(id)
}
async function refresh(id,img){
 if(img.busy||document.hidden)return
 img.busy=true
 try{
   const r=await fetch('/camera/'+id)
   if(r.status!==200)throw Error()
   const b=await r.blob()
   if(cameras.get(id)!==img)return
   if(img.src)URL.revokeObjectURL(img.src)
   img.src=URL.createObjectURL(b)
 }catch{if(img.src)URL.revokeObjectURL(img.src);img.removeAttribute('src');img.alt=t('waiting')}
 finally{img.busy=false}
}
setInterval(()=>{for(const [id,img] of cameras)void refresh(id,img)},2500)
function render(){
 $('connection').textContent=t(online?'live':'lost')
 $('connection').className=online?'':'bad'
 $('stats').replaceChildren()
 for(const state of ['all','PRINTING','IDLE','PAUSED','FAILED','OFFLINE']){
   const box=node('div','')
   box.append(node('small',t(state)),node('b',rows.filter(p=>state==='all'||p.state===state).length))
   $('stats').append(box)
 }
 $('layout').textContent=t(list?'grid':'list')
 $('cards').className=list&&!wall?'list':''
 $('wall').className=wall?'active':''
 $('size').hidden=$('next').hidden=!wall
 const q=$('search').value.toLowerCase()
 let items=rows.filter(p=>(!wall||p.camera)&&(!$('brand').value||p.model===$('brand').value)&&(!$('state').value||p.state===$('state').value)&&[p.name,p.job,p.group].join(' ').toLowerCase().includes(q))
 items.sort((a,b)=>Number(pins.has(b.id))-Number(pins.has(a.id))||a.name.localeCompare(b.name))
 const count=Number($('size').value)
 page%=Math.ceil(items.length/count)||1
 if(wall)items=items.slice(page*count,(page+1)*count)
 for(const id of cameras.keys())if(!wall||!items.some(p=>p.id===id))release(id)
 $('empty').textContent=items.length?'':t('empty')
 const cards=[]
 for(const p of items){
   const el=node('article',''),top=node('div','','line'),pin=node('button',pins.has(p.id)?'★':'☆')
   pin.onclick=()=>{if(pins.has(p.id))pins.delete(p.id);else pins.add(p.id);localStorage.pins=JSON.stringify([...pins]);render()}
   top.append(pin,node('small',[p.group,p.model].filter(Boolean).join(' · ')),node('span',t(p.state),'tag '+(['FAILED','OFFLINE','UNKNOWN'].includes(p.state)?'bad':'')))
   if(p.flags?.length)top.append(node('span',p.flags.join(' '),'tag bad'))
   const title=node('div','')
   title.append(top,node('h2',p.name))
   el.append(title)
   if(wall){
     if(!cameras.has(p.id)){const img=new Image();img.alt=t('waiting');cameras.set(p.id,img);void refresh(p.id,img)}
     el.append(cameras.get(p.id))
   }
   const data=node('div','')
   if(p.percent!=null){const bar=document.createElement('progress');bar.max=100;bar.value=p.percent;data.append(bar)}
   data.append(node('p',fmt(p.job)+(p.percent==null?'':' · '+p.percent+'%')),node('small',t('left')+' '+duration(p.remaining)+' · '+t('bed')+' '+temp(p.bed)))
   const bottom=node('div',''),button=node('button',t('detail'))
   button.onclick=()=>openDetail(p)
   bottom.append(node('p',time(p.at)),button)
   el.append(data,bottom)
   cards.push(el)
   if(selected===p.id)detail(p)
 }
 $('cards').replaceChildren(...cards)
}
function end(){
 $('production').hidden=true;$('ops').close();$('opbody').replaceChildren()
 session++;selected=null;clearTimeout(timer);if(ws){ws.onclose=null;ws.close()}
 $('workspace').hidden=$('out').hidden=true
 $('login').hidden=false
 $('details').close();$('records').replaceChildren();$('info').replaceChildren()
 rows=[];online=false;translate()
}
async function start(){
 const token=++session
 try{
   const r=await fetch('/api/printers')
   if(token!==session)return
   if(r.status===401)return end()
   if(!r.ok)throw Error()
   const data=await r.json()
   if(token!==session)return
   rows=data
   void refreshOps(token)
   $('workspace').hidden=$('out').hidden=false;$('login').hidden=true
   translate()
   ws=new WebSocket('wss://'+location.host+'/ws/')
   ws.onmessage=e=>{if(token===session){online=true;rows=JSON.parse(e.data);render()}}
   ws.onclose=()=>{if(token===session){online=false;render();timer=setTimeout(start,5000)}}
 }catch{if(token===session){online=false;render();$('login').hidden=false;$('login').querySelector('aside').textContent=t('lost');timer=setTimeout(start,5000)}}
}
$('login').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target
 try{
   const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
   form.reset()
   if(!r.ok)throw Error()
   form.querySelector('aside').textContent=''
   clearTimeout(timer);await start()
 }catch{form.querySelector('aside').textContent=t('denied')}
}
$('out').onclick=async()=>{end();await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})}
$('close').onclick=()=>$('details').close()
$('details').onclose=()=>{selected=null}
$('language').onclick=()=>{lang=1-lang;localStorage.lang=lang?'en':'vi';translate()}
document.body.classList.toggle('dark',localStorage.dark==='true')
$('theme').onclick=()=>{localStorage.dark=String(document.body.classList.toggle('dark'))}
$('layout').onclick=()=>{list=!list;wall=false;render()}
$('wall').onclick=()=>{wall=!wall;page=0;render()}
$('next').onclick=()=>{page++;render()}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
for(const id of ['search','state','brand','size'])$(id).oninput=()=>{page=0;render()}
let summary
async function refreshOps(token){
 try{
  const res=await fetch('/api/production')
  if(!res.ok)return
  const info=await res.json()
  if(token!==session)return
  summary=info
  $('production').hidden=false
  if($('ops').open)buildOps()
 }catch{}
}
$('production').onclick=()=>{buildOps();$('ops').showModal();void refreshOps(session)}
$('opclose').onclick=()=>$('ops').close()
function buildOps(){
 const root=$('opbody')
 root.replaceChildren()
 const tabs=node('div','','line'),area=node('div','')
 root.append(tabs,area)
 for(const kind of ['spool','batch','schedule']){
   const b=node('button',t(kind))
   b.onclick=()=>edit(kind)
   tabs.append(b)
 }
 function edit(kind,id=crypto.randomUUID()){
   const form=node('form','')
   const fields={spool:['sku','material','grams','price','low'],batch:['sku','reel','grams','good','failed','skipped','electricity','depreciation','labor','parts','packaging','rejects'],schedule:['printer','task','due'],finish:['expense']}[kind]
   for(const k of fields){
     const label=node('label',t(k))
     const e=document.createElement(['reel','printer'].includes(k)?'select':'input')
     e.name=k==='reel'?'spool':k;e.required=true
     if(k==='reel')for(const x of summary.spools)e.add(new Option(x.sku+' · '+x.remaining_g+'g',x.sku))
     else if(k==='printer')for(const x of rows)e.add(new Option(x.name,x.id))
     else if(k==='due')e.type='date'
     else if(!['sku','material','task'].includes(k)){e.type='number';e.min=0;e.value=0}
     label.append(e);form.append(label)
   }
   const button=node('button',t('save'),'primary')
   form.append(button)
   form.onsubmit=async event=>{
    event.preventDefault()
    button.disabled=true
    const data={kind,id}
    for(const entry of form.elements)if(entry.name)data[entry.name]=entry.type==='number'?entry.valueAsNumber:entry.value
    try{
      const response=await fetch('/api/production',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      if(!response.ok)throw Error()
      await refreshOps(session)
    }catch{form.append(node('p',t('invalid')));button.disabled=false}
   }
   area.replaceChildren(form)
 }
 for(const x of summary.spools)root.append(node('p',x.sku+' · '+x.material+' · '+x.remaining_g+' g'+(x.low?' ⚠':'')))
 for(const x of summary.products)root.append(node('p',x.sku+' · '+['today','good','failed','skipped','replace','unit'].map(k=>t(k)+' '+fmt(x[k])).join(' · ')+' ₫'))
 for(const x of summary.tasks){
   const b=node('button',t('finishTask'))
   b.onclick=()=>edit('finish',x.id)
   root.append(node('p',x.due+' · '+x.printer+' · '+x.task),b)
 }
}
translate()
void start()
