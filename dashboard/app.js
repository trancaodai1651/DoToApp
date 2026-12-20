import {attachDesktop} from './orca-desktop.js'
import {parsePrinterCsv} from './printer-import.js'
import {readGeometry,readToolpath} from './orca-preview.js'
import {createViewport} from './orca-viewport.js'

const LANG_KEY='doto_lang'
const THEME_KEY='doto_theme'

const I18N={
  vi:{
    loginTitle:'Chào mừng trở lại!',
    loginSubtitle:'Đăng nhập để theo dõi xưởng in 3D, camera và hàng đợi sản xuất theo thời gian thực.',
    username:'Tên đăng nhập',
    password:'Mật khẩu',
    signIn:'Đăng nhập',
    loginShield:'Bảo vệ phiên HTTPS / Cloudflare Access · Doto Print Farm',
    navOverview:'Tổng quan',
    navPrinters:'Máy in',
    navCameras:'Camera',
    navQueue:'Hàng đợi',
    navModels:'Kho mẫu',
    navProduction:'Sản xuất',
    navAlerts:'Cảnh báo',
    navSettings:'Cài đặt',
    liveOnline:'Trực tuyến',
    liveReconnecting:'Đang kết nối lại',
    liveOffline:'Ngoại tuyến',
    accountTitle:'Tài khoản & Bảo mật',
    signOut:'Đăng xuất',
    changePassword:'Đổi mật khẩu đăng nhập',
    currentPassword:'Mật khẩu hiện tại',
    newPassword:'Mật khẩu mới (tối thiểu 6 ký tự)',
    confirmPassword:'Nhập lại mật khẩu mới',
    cancel:'Đóng',
    savePassword:'Lưu mật khẩu mới',
    overviewTitle:'Xưởng in của tôi',
    addPrinter:'+ Thêm máy',
    kpiTotal:'máy in',
    kpiPrinting:'đang in',
    kpiReady:'sẵn sàng',
    kpiAttention:'cần kiểm tra',
    noPrintersTitle:'Chưa có máy in nào trong xưởng',
    noPrintersDesc:'Thêm máy in LAN qua dotoaicloud02 hoặc xác nhận máy chờ từ Gateway để bắt đầu theo dõi.',
    statusPrinting:'Đang in',
    statusIdle:'Sẵn sàng',
    statusPaused:'Tạm dừng',
    statusAttention:'Cần kiểm tra',
    statusCompleted:'Hoàn tất',
    statusOffline:'Mất kết nối',
    statusPreparing:'Đang chuẩn bị',
    statusHeating:'Đang gia nhiệt',
    statusCalibrating:'Đang cân chỉnh',
    statusFailed:'Lỗi',
    statusCancelled:'Đã hủy',
    statusMaintenance:'Bảo trì',
    statusUnknown:'Chưa có dữ liệu'
  },
  en:{
    loginTitle:'Welcome back!',
    loginSubtitle:'Sign in to monitor your 3D print farm, cameras, and production queue in real time.',
    username:'Username',
    password:'Password',
    signIn:'Sign in',
    loginShield:'Protected via HTTPS / Cloudflare Access · Doto Print Farm',
    navOverview:'Overview',
    navPrinters:'Printers',
    navCameras:'Cameras',
    navQueue:'Queue',
    navModels:'Models',
    navProduction:'Production',
    navAlerts:'Alerts',
    navSettings:'Settings',
    liveOnline:'Live',
    liveReconnecting:'Reconnecting',
    liveOffline:'Offline',
    accountTitle:'Account & Security',
    signOut:'Sign out',
    changePassword:'Change sign-in password',
    currentPassword:'Current password',
    newPassword:'New password (min 6 characters)',
    confirmPassword:'Confirm new password',
    cancel:'Close',
    savePassword:'Save new password',
    overviewTitle:'My print farm',
    addPrinter:'+ Add printer',
    kpiTotal:'printers',
    kpiPrinting:'printing',
    kpiReady:'ready',
    kpiAttention:'needs check',
    noPrintersTitle:'No printers registered yet',
    noPrintersDesc:'Add a LAN printer via dotoaicloud02 or approve a staged gateway printer to begin monitoring.',
    statusPrinting:'Printing',
    statusIdle:'Ready',
    statusPaused:'Paused',
    statusAttention:'Needs check',
    statusCompleted:'Completed',
    statusOffline:'Offline',
    statusPreparing:'Preparing',
    statusHeating:'Heating',
    statusCalibrating:'Calibrating',
    statusFailed:'Failed',
    statusCancelled:'Cancelled',
    statusMaintenance:'Maintenance',
    statusUnknown:'No telemetry'
  }
}

const BAMBU_MODELS=['A1','A1 Mini','P1S','P1P','X1C']
const FLASHFORGE_MODELS=['Creator 5 Pro','Creator 5']
const SNAPMAKER_MODELS=['Snapmaker U1','Snapmaker J1','Snapmaker Artisan','Snapmaker 2.0']
const isBambuModel=m=>BAMBU_MODELS.includes(m)
const isFlashforgeModel=m=>FLASHFORGE_MODELS.includes(m)
const isSnapmakerModel=m=>SNAPMAKER_MODELS.includes(m)
function modelOptionsHtml(selected){
  const groups=[
    ['Flashforge',[['Creator 5 Pro','Flashforge Creator 5 Pro'],['Creator 5','Flashforge Creator 5']]],
    ['Bambu Lab',[['A1','Bambu Lab A1'],['A1 Mini','Bambu Lab A1 Mini'],['P1S','Bambu Lab P1S'],['P1P','Bambu Lab P1P'],['X1C','Bambu Lab X1C']]],
    ['Snapmaker',[['Snapmaker U1','Snapmaker U1'],['Snapmaker J1','Snapmaker J1 / J1s'],['Snapmaker Artisan','Snapmaker Artisan'],['Snapmaker 2.0','Snapmaker 2.0']]]
  ]
  return groups.map(([label,opts])=>`<optgroup label="${label}">${opts.map(([val,text])=>`<option value="${val}" ${selected===val?'selected':''}>${text}</option>`).join('')}</optgroup>`).join('')
}
const SWATCHES=[
  {cls:'swatch-black',name:'Đen',hex:'#18181B'},
  {cls:'swatch-white',name:'Trắng',hex:'#F8FAFC'},
  {cls:'swatch-gray',name:'Xám',hex:'#64748B'},
  {cls:'swatch-blue',name:'Xanh dương',hex:'#2563EB'},
  {cls:'swatch-red',name:'Đỏ',hex:'#DC2626'},
  {cls:'swatch-orange',name:'Cam',hex:'#EA580C'},
  {cls:'swatch-yellow',name:'Vàng',hex:'#EAB308'},
  {cls:'swatch-green',name:'Xanh lá',hex:'#16A34A'},
  {cls:'swatch-purple',name:'Tím',hex:'#7C3AED'},
  {cls:'swatch-pink',name:'Hồng',hex:'#DB2777'},
  {cls:'swatch-brown',name:'Nâu',hex:'#92400E'},
  {cls:'swatch-cyan',name:'Xanh ngọc',hex:'#0891B2'}
]
const swatchClassForHex=hex=>{
  const up=String(hex||'').toUpperCase()
  return SWATCHES.find(s=>s.hex===up)?.cls||'swatch-gray'
}
function validHexColor(raw){
  const s=String(raw||'').trim().replace(/^#/,'')
  if(/^[0-9a-fA-F]{6}$/.test(s))return '#'+s.toUpperCase()
  if(/^[0-9a-fA-F]{8}$/.test(s))return '#'+s.slice(0,6).toUpperCase()
  return ''
}
function colorNameForHex(hex){
  const h=validHexColor(hex)
  if(!h)return ''
  const exact=SWATCHES.find(s=>s.hex===h)
  if(exact)return exact.name
  const r=parseInt(h.slice(1,3),16), g=parseInt(h.slice(3,5),16), b=parseInt(h.slice(5,7),16)
  let best=null, bestDist=Infinity
  for(const sw of SWATCHES){
    const sr=parseInt(sw.hex.slice(1,3),16), sg=parseInt(sw.hex.slice(3,5),16), sb=parseInt(sw.hex.slice(5,7),16)
    const d=(r-sr)**2+(g-sg)**2+(b-sb)**2
    if(d<bestDist){bestDist=d;best=sw}
  }
  return bestDist<4200?best.name:h
}
function colorDotSvg(hex){
  const h=validHexColor(hex)||'#CBD5E1'
  return `<svg class="swatch-svg" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="${h}" stroke="#94A3B8" stroke-width="1.2"/></svg>`
}
function resolveToolheads(p){
  const fwSlots=Array.isArray(p?.slots)?p.slots:[]
  const dbSpools=Array.isArray(state.printerSpools)?state.printerSpools:[]
  const tSlotCount=fwSlots.filter(s=>/^T\d+$/i.test(String(s.id||''))||Number.isInteger(s.tool)).length
  const count=Math.max(1,(p?.nozzle||[]).length,(p?.nozzleDiameters||[]).length,tSlotCount)
  return Array.from({length:count},(_,i)=>{
    const slotId='T'+i
    const fw=fwSlots.find(s=>String(s.id||'').toUpperCase()===slotId)||fwSlots.find(s=>s.tool===i)||fwSlots[i]||null
    const db=dbSpools.find(s=>String(s.slotId||'').toUpperCase()===slotId)||null
    const fwHasData=Boolean(fw&&(fw.material||fw.color||fw.subType))
    const material=fwHasData?(fw.material||''):(db?.material||'')
    const subType=fwHasData?(fw.subType||fw.vendor||''):(db?.profile||'')
    const colorHex=validHexColor(fwHasData?(fw.color||''):(db?.colorHex||''))
    const colorName=fwHasData?(colorNameForHex(colorHex)||''):(db?.colorName||colorNameForHex(colorHex)||'')
    const nozzleMm=fw?.nozzle??p?.nozzleDiameters?.[i]??null
    const tempVal=p?.nozzle?.[i]
    const targetVal=p?.targets?.[i]
    const temp=tempVal!=null?`${Math.round(tempVal)}°${targetVal>0?' / '+Math.round(targetVal)+'°C':'C'}`:'Sẵn sàng'
    const source=fwHasData?'firmware':(db?'manual':'empty')
    return {idx:i,id:slotId,material,subType,colorHex,colorName,nozzleMm,temp,source,loaded:Boolean(material)}
  })
}

const state={
  lang:localStorage.getItem(LANG_KEY)==='en'?'en':'vi',
  theme:localStorage.getItem(THEME_KEY)==='dark'?'dark':'light',
  session:null,
  view:'overview',
  overviewFilter:'all',
  overviewPage:0,
  printers:[],
  enrollment:{gatewayReady:false,devices:[]},
  alerts:{items:[],openCount:0,activeCount:0},
  selectedAlertId:null,
  queue:[],
  queueFilter:'ALL',
  models:[],
  editingModelId:null,
  modelDraft:null,
  sliceResult:null,
  production:null,
  productionAccess:null,
  productionTab:'qc',
  qcState:{
    queueId:'',sku:'',productName:'',spool:'',grams:160,
    goodCount:10,skippedCount:2,failedCount:0,
    electricity:12000,depreciation:8000,labor:10000,parts:0,packaging:6000,rejects:0
  },
  systemStatus:null,
  selectedPrinterId:null,
  printerHistory:[],
  printerSearch:'',
  printerListPage:0,
  printerAudit:[],
  printerSpools:[],
  printerRules:null,
  controlTab:'temp',
  tempDraft:{tool:0,nozzle:220,bed:65},
  tuningDraft:{speed:100,fan:60,flow:100},
  toolDraft:{targetTool:1,point:'layer_end'},
  spoolDraft:{slotId:'T0',material:'PETG',profile:'Tiêu chuẩn',colorName:'Xanh dương',colorHex:'#2563EB'},
  filamentStep:1,
  filamentTemp:230,
  sdState:{dir:'',search:'',sort:'newest',loading:false,error:null,files:[],selectedFile:null,step:'list',bedChecked:false,bedLevel:true},
  jogStep:1,
  rulesDraft:{filamentRunout:'AUTO_PAUSE',aiDetachment:'WARN_CONFIRM',cameraLost:'WARN_ONLY',printerOffline:'WARN_ONLY'},
  printerFormMode:null, // null | 'add' | 'edit'
  printerFormData:null,
  probeState:{status:'idle',message:'',detail:null},
  skipSelection:new Set(),

  lastSkipResult:null,
  cameraLayout:'bento',
  cameraPage:0,
  camFrames:new Map(),
  ws:null,
  wsStatus:'offline',
  lastUpdatedAt:Date.now(),
  renderedOverviewKey:'',
  renderedCameraKey:'',
  renderedDetailId:''
}

const $=id=>document.getElementById(id)
const t=k=>(I18N[state.lang]||I18N.vi)[k]||I18N.vi[k]||k
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const canOperate=()=>['Super Admin','Admin','Operator'].includes(state.session?.role)
const isSuper=()=>state.session?.role==='Super Admin'

function toast(msg,kind='info'){
  const el=document.createElement('div')
  el.className='toast '+kind
  el.textContent=msg
  $('toast-region').appendChild(el)
  setTimeout(()=>{el.remove()},4200)
}

function applyTheme(){
  document.documentElement.dataset.theme=state.theme
  localStorage.setItem(THEME_KEY,state.theme)
}

function applyLang(){
  document.documentElement.lang=state.lang
  localStorage.setItem(LANG_KEY,state.lang)
  for(const el of document.querySelectorAll('[data-t]')){
    const key=el.getAttribute('data-t')
    if(key)el.textContent=t(key)
  }
}

function initials(name){
  const parts=String(name||'AD').trim().split(/[\s._-]+/).filter(Boolean)
  if(parts.length>=2)return (parts[0][0]+parts[parts.length-1][0]).toUpperCase()
  return String(name||'AD').slice(0,2).toUpperCase()
}

function fmtVnd(n){
  if(n==null||!Number.isFinite(Number(n)))return '—'
  return Math.round(Number(n)).toLocaleString('vi-VN')+' ₫'
}

function fmtTime(ts){
  if(!ts)return '—'
  const d=new Date(ts)
  if(Number.isNaN(d.getTime()))return '—'
  return d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
}

function fmtShortTime(ts){
  const d=new Date(ts||Date.now())
  return d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',hour12:false})
}

function fmtDuration(sec){
  if(sec==null||!Number.isFinite(sec)||sec<0)return '—'
  const mins=Math.round(sec/60)
  if(mins<60)return mins+' phút'
  const h=Math.floor(mins/60)
  const m=mins%60
  return m?`${h} giờ ${m} phút`:`${h} giờ`
}

function fmtEtaClock(sec){
  if(sec==null||!Number.isFinite(sec)||sec<=0)return '—'
  const d=new Date(Date.now()+sec*1000)
  return d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',hour12:false})
}

function fmtDayShift(){
  const now=new Date()
  const days=['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7']
  const h=now.getHours()
  const shift=h<12?'Ca sáng':(h<18?'Ca chiều':'Ca tối')
  const dd=String(now.getDate()).padStart(2,'0')
  const mm=String(now.getMonth()+1).padStart(2,'0')
  return `${days[now.getDay()]}, ${dd}/${mm}/${now.getFullYear()} · ${shift} · Cập nhật lúc ${fmtShortTime(state.lastUpdatedAt)}`
}

function printerHasAlert(p){
  const open=state.alerts.items.find(a=>a.printerId===p.id&&a.status!=='RESOLVED')
  if(open)return open
  if((p.flags&&p.flags.length)||(p.errors&&p.errors.length)||p.state==='FAILED'){
    return {id:null,printerId:p.id,title:p.flags?.includes('POSSIBLE_STALL')?'Nghi bong mẫu':'Cảnh báo lỗi máy',status:'OPEN'}
  }
  return null
}

function statusMeta(p){
  const alert=printerHasAlert(p)
  if(alert&&alert.status==='OPEN'&&p.state!=='FAILED')return {cls:'pill-warn',label:t('statusAttention'),bar:'warn'}
  switch(p.state){
    case 'PRINTING': return {cls:'pill-ok',label:t('statusPrinting'),bar:''}
    case 'IDLE': return {cls:'pill-neutral',label:t('statusIdle'),bar:'ok'}
    case 'PAUSED': return {cls:'pill-warn',label:t('statusPaused'),bar:'warn'}
    case 'COMPLETED': return {cls:'pill-ok',label:t('statusCompleted'),bar:'ok'}
    case 'FAILED': return {cls:'pill-danger',label:t('statusFailed'),bar:'danger'}
    case 'CANCELLED': return {cls:'pill-neutral',label:t('statusCancelled'),bar:''}
    case 'PREPARING': return {cls:'pill-primary',label:t('statusPreparing'),bar:''}
    case 'HEATING': return {cls:'pill-warn',label:t('statusHeating'),bar:'warn'}
    case 'CALIBRATING': return {cls:'pill-primary',label:t('statusCalibrating'),bar:''}
    case 'MAINTENANCE': return {cls:'pill-neutral',label:t('statusMaintenance'),bar:''}
    case 'OFFLINE': return {cls:'pill-danger',label:t('statusOffline'),bar:'danger'}
    default: return {cls:'pill-neutral',label:t('statusUnknown'),bar:''}
  }
}

function queueStatusBadge(status){
  switch(status){
    case 'PENDING_CONFIRM': return {cls:'pill-primary',label:'Chờ xác nhận'}
    case 'WAITING_PRINTER': return {cls:'pill-neutral',label:'Chờ máy rảnh'}
    case 'LOW_FILAMENT': return {cls:'pill-warn',label:'Thiếu nhựa'}
    case 'PRINTING': return {cls:'pill-ok',label:'Đang in'}
    case 'COMPLETED': return {cls:'pill-ok',label:'Hoàn tất'}
    case 'STOCKED': return {cls:'pill-neutral',label:'Đã nhập kho'}
    case 'CANCELLED': return {cls:'pill-danger',label:'Đã hủy'}
    default: return {cls:'pill-neutral',label:status}
  }
}

async function api(path,body){
  const opts=body===undefined
    ? {method:'GET',credentials:'same-origin'}
    : {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}
  const res=await fetch(path,opts)
  if(res.status===401&&path!=='/api/login'&&path!=='/api/account/password'){
    showLogin()
    throw Object.assign(new Error('UNAUTHORIZED'),{status:401})
  }
  const text=await res.text()
  let data={}
  try{data=text?JSON.parse(text):{}}catch{data={}}
  if(!res.ok)throw Object.assign(new Error(data.error||'HTTP_'+res.status),{status:res.status,data})
  return data
}

function setLiveStatus(status){
  state.wsStatus=status
  const dot=$('live-dot')
  const txt=$('live-text')
  if(!dot||!txt)return
  dot.className='live-dot'+(status==='reconnecting'?' warn':(status==='offline'?' err':''))
  txt.textContent=status==='live'?t('liveOnline'):(status==='reconnecting'?t('liveReconnecting'):t('liveOffline'))
}

function updateAlertBadges(){
  const n=state.alerts.openCount||0
  const b=$('alerts-badge')
  const mb=$('mobile-alerts-badge')
  if(b){b.hidden=n===0;b.textContent=n>9?'9+':String(n)}
  if(mb){mb.hidden=n===0}
}

function cameraStreamUrl(printerId,bust=false){
  return '/camera/'+encodeURIComponent(printerId)+'/stream'+(bust?'?r='+Date.now():'')
}

function releaseStreamsIn(root){
  if(!root)return
  for(const img of root.querySelectorAll('img[data-cam-stream]')){
    if(img._retryTimer){clearTimeout(img._retryTimer);img._retryTimer=null}
    img.removeAttribute('src')
  }
}

function bindStreamImages(root){
  if(!root)return
  for(const img of root.querySelectorAll('img[data-cam-stream]')){
    if(img.dataset.bound==='1')continue
    img.dataset.bound='1'
    const id=img.dataset.camStream
    img.addEventListener('load',()=>{
      img.hidden=false
      const ph=img.parentElement?.querySelector('.thumb-placeholder')
      if(ph)ph.hidden=true
      for(const badge of root.querySelectorAll(`[data-cam-time="${CSS.escape(id)}"]`)){
        badge.textContent='● Trực tiếp'
        badge.classList.add('live')
      }
    })
    img.addEventListener('error',()=>{
      if(!img.isConnected)return
      const sec=img.closest('.view-section')
      if(sec&&sec.hidden)return
      if(img._retryTimer)clearTimeout(img._retryTimer)
      img._retryTimer=setTimeout(()=>{
        img._retryTimer=null
        if(!img.isConnected)return
        const s=img.closest('.view-section')
        if(s&&s.hidden)return
        img.src=cameraStreamUrl(id,true)
      },2500)
    })
  }
}

function overviewCards(list){
  const matches=list.filter(p=>{
    if(state.overviewFilter==='printing')return p.state==='PRINTING'
    if(state.overviewFilter==='ready')return ['IDLE','COMPLETED'].includes(p.state)
    if(state.overviewFilter==='attention')return Boolean(printerHasAlert(p)||['PAUSED','FAILED','OFFLINE'].includes(p.state))
    return true
  })
  const pageSize=24,pages=Math.max(1,Math.ceil(matches.length/pageSize))
  const page=state.overviewPage=Math.min(state.overviewPage,pages-1)
  const filtered=matches.slice(page*pageSize,(page+1)*pageSize)
  const key=[state.overviewFilter,page,pages,filtered.map(p=>p.id+':'+(p.camera?'1':'0')).join(',')].join('|')
  return {filtered,key,pages,page}
}

function patchOverviewLive(){
  const host=$('view-overview')
  const list=state.printers
  const {filtered,key}=overviewCards(list)
  if(key!==state.renderedOverviewKey){renderOverview();return}
  const sub=host.querySelector('[data-live-shift]')
  if(sub)sub.textContent=fmtDayShift()
  const counts={
    all:list.length,
    printing:list.filter(p=>p.state==='PRINTING').length,
    ready:list.filter(p=>['IDLE','COMPLETED'].includes(p.state)).length,
    attention:list.filter(p=>printerHasAlert(p)||['PAUSED','FAILED','OFFLINE'].includes(p.state)).length
  }
  for(const [k,v] of Object.entries(counts)){
    const el=host.querySelector(`[data-kpi-val="${k}"]`)
    if(el)el.textContent=String(v)
  }
  for(const p of filtered){
    const card=host.querySelector(`[data-printer-card="${CSS.escape(p.id)}"]`)
    if(!card)continue
    const st=statusMeta(p)
    const pct=p.percent??0
    const tempLabel=(p.nozzle?.[0]!=null?`${Math.round(p.nozzle[0])}°`:'')+(p.bed!=null?` / ${Math.round(p.bed)}°`:'')
    const tChip=card.querySelector('[data-live-temp]')
    if(tChip){tChip.textContent=tempLabel;tChip.hidden=!tempLabel}
    const pill=card.querySelector('[data-live-pill]')
    if(pill){pill.className='pill '+st.cls;pill.innerHTML=`<span class="pill-dot"></span>${esc(st.label)}`}
    const layerEl=card.querySelector('[data-live-layer]')
    if(layerEl)layerEl.textContent=p.layer!=null&&p.layers!=null?`Lớp ${p.layer}/${p.layers}`:(p.group||p.model)
    const jobEl=card.querySelector('[data-live-job]')
    if(jobEl)jobEl.textContent=p.job||'Chưa có bản in đang chạy'
    const pctEl=card.querySelector('[data-live-pct]')
    if(pctEl)pctEl.textContent=p.percent!=null?p.percent+'%':'—'
    const bar=card.querySelector('progress.bar')
    if(bar){bar.className='bar '+st.bar;bar.value=pct}
  }
}

function patchCamerasLive(){
  const host=$('view-cameras')
  const cams=state.printers.filter(p=>p.camera)
  const perPage=state.cameraLayout==='grid3'?9:(state.cameraLayout==='grid2'?4:3)
  const slice=cams.slice(state.cameraPage*perPage,(state.cameraPage+1)*perPage)
  const key=state.cameraLayout+'|'+state.cameraPage+'|'+slice.map(p=>p.id).join(',')
  if(key!==state.renderedCameraKey){renderCameras();return}
  for(const p of slice){
    const pill=host.querySelector(`[data-cam-status="${CSS.escape(p.id)}"]`)
    if(pill){const st=statusMeta(p);pill.className='pill '+st.cls;pill.textContent=st.label}
  }
}

function patchPrinterDetailLive(){
  const host=$('view-printer-detail')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p||state.renderedDetailId!==p.id){renderPrinterDetail();return}
  const st=statusMeta(p)
  const activeTool=p.activeTool||'T0'
  const toolIdx=Number(String(activeTool).replace(/\D/g,''))||0
  const heads=resolveToolheads(p)
  const curHead=heads[toolIdx]||heads[0]
  const curNoz=p.nozzle?.[toolIdx]??p.nozzle?.[0]
  const tarNoz=p.targets?.[toolIdx]??p.targets?.[0]
  const nozzleStr=curNoz!=null?`${Math.round(curNoz)}°${tarNoz!=null?' / '+Math.round(tarNoz)+'°C':'C'}`:'—'
  const bedStr=p.bed!=null?`${Math.round(p.bed)}°${p.bedTarget!=null?' / '+Math.round(p.bedTarget)+'°C':'C'}`:'—'
  const speedStr=p.speed!=null?`${Math.round(p.speed)}%`:'100%'
  const fanStr=p.fan!=null?`${Math.round(p.fan)}%`:'—'
  const flowStr=p.flow!=null?`${Math.round(p.flow)}%`:'100%'
  const filamentStr=curHead?.material
    ? `${curHead.material}${curHead.subType?' '+curHead.subType:''}${curHead.colorName?' · '+curHead.colorName:''}`
    : 'Chưa đọc được từ máy'

  const set=(sel,text)=>{const el=host.querySelector(sel);if(el)el.textContent=text}
  const pill=host.querySelector('[data-detail-pill]')
  if(pill){pill.className='pill '+st.cls;pill.innerHTML=`<span class="pill-dot"></span>${esc(st.label)}`}
  set('[data-detail-eta]',p.remaining!=null?'Xong lúc '+fmtEtaClock(p.remaining):'Cập nhật '+fmtTime(p.at))
  set('[data-detail-pct]',p.percent!=null?p.percent+'%':'—')
  set('[data-detail-layer]',p.layer!=null&&p.layers!=null?`Lớp ${p.layer} / ${p.layers}`:(p.remaining!=null?'Còn '+fmtDuration(p.remaining):'Chưa có dữ liệu lớp'))
  const bar=host.querySelector('[data-detail-bar]')
  if(bar){bar.className='bar bar-lg '+st.bar;bar.value=p.percent??0}
  set('[data-detail-nozzle]',nozzleStr+' ›')
  set('[data-detail-bed]',bedStr+' ›')
  set('[data-detail-speed]',speedStr+' ›')
  set('[data-detail-fan]',fanStr+' ›')
  set('[data-detail-fansub]',`Quạt mẫu ${fanStr} · Lưu lượng ${flowStr}`)
  set('[data-detail-filament]',filamentStr+' ›')
}

function connectWs(){
  if(state.ws){try{state.ws.close()}catch{} state.ws=null}
  if(!state.session)return
  const proto=location.protocol==='https:'?'wss://':'ws://'
  try{
    const ws=new WebSocket(proto+location.host+'/ws/')
    state.ws=ws
    ws.onopen=()=>setLiveStatus('live')
    ws.onmessage=ev=>{
      try{
        const rows=JSON.parse(ev.data)
        if(Array.isArray(rows)){
          state.printers=rows
          state.lastUpdatedAt=Date.now()
          if(state.view==='overview')patchOverviewLive()
          else if(state.view==='cameras')patchCamerasLive()
          else if(state.view==='printer-detail')patchPrinterDetailLive()
          else if(state.view==='printers'&&!state.printerFormMode&&document.activeElement?.id!=='printer-search')renderPrinters()
        }
      }catch{}
    }
    ws.onerror=()=>setLiveStatus('reconnecting')
    ws.onclose=()=>{
      if(state.session){
        setLiveStatus('reconnecting')
        setTimeout(()=>{if(state.session)connectWs()},4000)
      }
    }
  }catch{setLiveStatus('offline')}
}

function pollVisibleCameras(){}

async function refreshAllData(){
  if(!state.session)return
  const jobs=[
    api('/api/printers').then(r=>{state.printers=r;state.lastUpdatedAt=Date.now()}).catch(()=>{}),
    api('/api/alerts').then(r=>{state.alerts=r;updateAlertBadges()}).catch(()=>{}),
    api('/api/queue').then(r=>{state.queue=r}).catch(()=>{}),
    api('/api/models').then(r=>{state.models=r}).catch(()=>{})
  ]
  if(isSuper()){
    jobs.push(api('/api/printer-enrollment').then(r=>{state.enrollment=r}).catch(()=>{}))
    jobs.push(api('/api/system/status').then(r=>{state.systemStatus=r}).catch(()=>{}))
    jobs.push(api('/api/production').then(r=>{state.production=r;state.productionAccess=true;syncDefaultSpool()}).catch(err=>{
      if(err.status===403)state.productionAccess=false
    }))
  }else{
    state.productionAccess=false
  }
  await Promise.all(jobs)
  renderCurrentView()
  pollVisibleCameras()
}

function syncDefaultSpool(){
  if(!state.qcState.spool&&state.production?.spools?.length){
    state.qcState.spool=state.production.spools[0].sku
  }
}

function showLogin(){
  state.session=null
  state.editingModelId=null
  state.modelDraft=null
  $('view-models').replaceChildren()
  $('view-orca').replaceChildren()
  $('entity-dialog').close()
  $('entity-dialog-body').replaceChildren()
  if(state.ws){try{state.ws.close()}catch{} state.ws=null}
  releaseStreamsIn(document)
  state.renderedOverviewKey=''
  state.renderedCameraKey=''
  state.renderedDetailId=''
  $('app-shell').hidden=true
  $('login-screen').hidden=false
  $('login-error').hidden=true
  $('login-user').focus()
}

function showApp(session){
  state.session=session
  $('login-screen').hidden=true
  $('app-shell').hidden=false
  const init=initials(session.name)
  $('account-initials').textContent=init
  $('account-avatar-lg').textContent=init
  $('account-name-text').textContent=session.name
  $('account-role-text').textContent=session.role
  $('account-modal-sub').textContent=`${session.name} · ${session.role}`
  applyLang()
  connectWs()
  if(/^\/OrcaSlicer\/?$/.test(location.pathname))setView('orca')
  else{
    const query=new URLSearchParams(location.search)
    if(query.get('view')==='models'){
      state.editingModelId=query.get('model')
      setView('models')
    }else setView('overview')
  }
  void refreshAllData()
}

function setView(view,opts={}){
  if(view!=='orca'&&/^\/OrcaSlicer\/?$/.test(location.pathname))history.replaceState(null,'',view==='models'?'/?view=models':'/')
  document.title=view==='orca'?'OrcaSlicer · DoToPrintFarm':'doto · Print Farm'
  state.view=view
  if(opts.printerId)state.selectedPrinterId=opts.printerId
  if(opts.alertId)state.selectedAlertId=opts.alertId
  if(opts.formMode!==undefined)state.printerFormMode=opts.formMode
  if(opts.formData!==undefined)state.printerFormData=opts.formData
  if(view==='skip-objects'){
    delete $('view-skip-objects').dataset.plate
    state.skipSelection=new Set()
  }
  if(opts.controlTab)state.controlTab=opts.controlTab
  for(const sec of document.querySelectorAll('.view-section')){
    if(sec.id!=='view-'+view)releaseStreamsIn(sec)
    sec.hidden=true
  }
  if(view!=='overview')state.renderedOverviewKey=''
  if(view!=='cameras')state.renderedCameraKey=''
  if(view!=='printer-detail')state.renderedDetailId=''
  const target=$('view-'+view)
  if(target)target.hidden=false

  const navMap={'printer-detail':'overview','printer-control':'overview','skip-objects':'overview'}
  const activeKey=navMap[view]||view
  for(const btn of document.querySelectorAll('.nav-pill,.tab-item,.chip-nav')){
    btn.classList.toggle('active',btn.dataset.view===activeKey)
  }
  $('nav-alerts-btn').classList.toggle('active',view==='alerts')
  $('nav-system-btn').classList.toggle('active',view==='system')

  if((view==='printer-detail'||view==='printer-control')&&state.selectedPrinterId){
    void loadPrinterHistory(state.selectedPrinterId)
    void loadPrinterControlMeta(state.selectedPrinterId)
  }
  if(view==='printer-control'&&state.selectedPrinterId){
    syncControlDrafts(state.selectedPrinterId)
    if(state.controlTab==='sd-files'&&!state.sdState.files.length)void loadSdFiles(state.selectedPrinterId,state.sdState.dir)
  }
  if(view==='system'&&isSuper()){
    void loadSystemStatus()
  }
  if(view==='production'&&isSuper()){
    void loadProduction()
  }
  if(view==='queue'){
    void api('/api/queue').then(r=>{state.queue=r;if(state.view==='queue')renderQueue()}).catch(()=>{})
  }
  if(view==='models'){
    void api('/api/models').then(r=>{state.models=r;if(state.view==='models')renderModels()}).catch(()=>{})
  }
  if(view==='alerts'){
    void api('/api/alerts').then(r=>{state.alerts=r;updateAlertBadges();if(state.view==='alerts')renderAlerts()}).catch(()=>{})
  }
  renderCurrentView()
  pollVisibleCameras()
  window.scrollTo({top:0,behavior:'instant'})
}

async function loadPrinterHistory(id){
  try{
    state.printerHistory=await api('/api/printers/'+encodeURIComponent(id)+'/history')
    if(state.view==='printer-detail'&&state.selectedPrinterId===id){
      const list=$('view-printer-detail')?.querySelector('[data-detail-history]')
      if(list){
        list.innerHTML=state.printerHistory.length
          ? state.printerHistory.slice(0,8).map(h=>`<div class="history-row"><strong>${esc(h.state)}</strong><span class="muted">${esc(h.job||'—')}</span><span>${h.percent!=null?h.percent+'%':'—'}</span><span class="small muted">${fmtTime(h.at)}</span></div>`).join('')
          : '<p class="muted small">Chưa có lịch sử telemetry cho máy in này.</p>'
      }
    }
  }catch{state.printerHistory=[]}
}

async function loadPrinterControlMeta(id){
  const p=state.printers.find(x=>x.id===id)
  const jobs=[
    api('/api/printers/'+encodeURIComponent(id)+'/spools').then(r=>{
      state.printerSpools=r.items||[]
      const slotKey=state.spoolDraft.slotId||'T0'
      const fw=(p?.slots||[]).find(s=>String(s.id||'').toUpperCase()===slotKey.toUpperCase())
      const db=state.printerSpools.find(s=>s.slotId===slotKey)||state.printerSpools[0]
      if(fw&&(fw.material||fw.color)){
        const hex=validHexColor(fw.color)||'#E5E7EB'
        state.spoolDraft={slotId:fw.id,material:fw.material||'PLA',profile:fw.subType||fw.vendor||'Basic',colorName:colorNameForHex(hex)||hex,colorHex:hex}
      }else if(db){
        state.spoolDraft={slotId:db.slotId,material:db.material,profile:db.profile,colorName:db.colorName,colorHex:db.colorHex}
      }
    }).catch(()=>{state.printerSpools=[]}),
    api('/api/printers/'+encodeURIComponent(id)+'/rules').then(r=>{
      state.printerRules=r
      state.rulesDraft={
        filamentRunout:r.filamentRunout||'AUTO_PAUSE',
        aiDetachment:r.aiDetachment||'WARN_CONFIRM',
        cameraLost:r.cameraLost||'WARN_ONLY',
        printerOffline:r.printerOffline||'WARN_ONLY'
      }
    }).catch(()=>{}),
    api('/api/printers/'+encodeURIComponent(id)+'/audit?limit=40').then(r=>{
      state.printerAudit=r.items||[]
    }).catch(()=>{state.printerAudit=[]})
  ]
  await Promise.all(jobs)
  if(state.selectedPrinterId===id){
    if(state.view==='printer-detail')patchPrinterDetailLive()
    if(state.view==='printer-control')renderPrinterControl()
  }
}

function syncControlDrafts(id){
  const p=state.printers.find(x=>x.id===id)
  if(!p)return
  const curTool=Number(String(p.activeTool||'T0').replace(/\D/g,''))||0
  const curNoz=Math.round(p.targets?.[curTool]??p.nozzle?.[curTool]??220)
  const curBed=Math.round(p.bedTarget??p.bed??65)
  state.tempDraft={tool:curTool,nozzle:curNoz,bed:curBed}
  state.tuningDraft={
    speed:Math.round(p.speed??100),
    fan:Math.round(p.fan??60),
    flow:Math.round(p.flow??100)
  }
  state.toolDraft={targetTool:curTool===0?1:0,point:'layer_end'}
}

async function loadSdFiles(id,dir=''){
  state.sdState={...state.sdState,dir,loading:true,error:null}
  if(state.view==='printer-control')renderPrinterControl()
  try{
    const q=dir?`?dir=${encodeURIComponent(dir)}`:''
    const res=await api('/api/printers/'+encodeURIComponent(id)+'/files'+q)
    state.sdState={
      ...state.sdState,
      loading:false,
      dir:res.dir??dir,
      files:Array.isArray(res.files)?res.files:[],
      error:res.ok?null:(res.error||'UNABLE_TO_LIST')
    }
  }catch(err){
    state.sdState={...state.sdState,loading:false,error:err.data?.error||err.message,files:[]}
  }
  if(state.view==='printer-control')renderPrinterControl()
}

async function loadSystemStatus(){
  try{
    state.systemStatus=await api('/api/system/status')
    if(state.view==='system')renderSystem()
  }catch{}
}

async function loadProduction(){
  try{
    state.production=await api('/api/production')
    state.productionAccess=true
    syncDefaultSpool()
  }catch(err){
    if(err.status===403)state.productionAccess=false
  }
  if(state.view==='production')renderProduction()
}

function renderCurrentView(){
  switch(state.view){
    case 'overview': renderOverview(); break
    case 'printers': renderPrinters(); break
    case 'printer-detail': renderPrinterDetail(); break
    case 'printer-control': renderPrinterControl(); break
    case 'skip-objects': renderSkipObjects(); break
    case 'cameras': renderCameras(); break
    case 'alerts': renderAlerts(); break
    case 'queue': renderQueue(); break
    case 'models': renderModels(); break
    case 'orca': renderOrca(); break
    case 'production': renderProduction(); break
    case 'system': renderSystem(); break
  }
}

/* SVG HELPERS */
function printerVisualSvg(model){
  const label=isBambuModel(model)?'Bambu Lab '+model:model
  return `<svg viewBox="0 0 80 64" fill="none" aria-hidden="true">
    <rect x="14" y="10" width="52" height="44" rx="8" stroke="currentColor" stroke-width="2.4"/>
    <path d="M22 44H58" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M40 16V34" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M35 32L40 38L45 32" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="26" y="40" width="28" height="4" rx="2" fill="currentColor" opacity="0.35"/>
  </svg>
  <span class="small">${esc(label)}</span>`
}

function camThumbHtml(p){
  const tempLabel=(p.nozzle?.[0]!=null?`${Math.round(p.nozzle[0])}°`:'')+(p.bed!=null?` / ${Math.round(p.bed)}°`:'')
  return `<div class="printer-thumb" data-open-printer="${esc(p.id)}">
    ${p.camera?`<img data-cam-stream="${esc(p.id)}" src="${esc(cameraStreamUrl(p.id))}" alt="${esc(p.name)}" hidden>`:''}
    <div class="thumb-placeholder">
      ${printerVisualSvg(p.model)}
      <span class="small muted">${p.camera?'Đang kết nối luồng video từ dotoaicloud02…':'Chưa bật camera'}</span>
    </div>
    <div class="thumb-overlay-top">
      <span class="thumb-chip">${esc(p.model)}</span>
      <span class="thumb-chip" data-live-temp="1" ${tempLabel?'':'hidden'}>${esc(tempLabel)}</span>
    </div>
  </div>`
}

/* ============================================================
   PAGE 1: OVERVIEW (TỔNG QUAN)
   ============================================================ */
function renderOverview(){
  const host=$('view-overview')
  const list=state.printers
  const total=list.length
  const printing=list.filter(p=>p.state==='PRINTING').length
  const ready=list.filter(p=>['IDLE','COMPLETED'].includes(p.state)).length
  const attention=list.filter(p=>printerHasAlert(p)||['PAUSED','FAILED','OFFLINE'].includes(p.state)).length

  const {filtered,key,pages,page}=overviewCards(list)
  state.renderedOverviewKey=key

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(t('overviewTitle'))}</h1>
        <p class="page-subtitle" data-live-shift="1">${esc(fmtDayShift())}</p>
      </div>
      <div class="page-actions">
        ${isSuper()?`<button type="button" class="btn btn-primary" data-go-add-printer="1">${esc(t('addPrinter'))}</button>`:''}
      </div>
    </div>

    <div class="kpi-grid">
      <button type="button" class="kpi-card ${state.overviewFilter==='all'?'active':''}" data-kpi-filter="all">
        <span class="kpi-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 21h8M12 18v3"/></svg></span>
        <div><div class="kpi-value" data-kpi-val="all">${total}</div><div class="kpi-label">${esc(t('kpiTotal'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='printing'?'active':''}" data-kpi-filter="printing">
        <span class="kpi-icon ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="6 4 20 12 6 20 6 4"/></svg></span>
        <div><div class="kpi-value" data-kpi-val="printing">${printing}</div><div class="kpi-label">${esc(t('kpiPrinting'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='ready'?'active':''}" data-kpi-filter="ready">
        <span class="kpi-icon neutral"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 6 9 17l-5-5"/></svg></span>
        <div><div class="kpi-value" data-kpi-val="ready">${ready}</div><div class="kpi-label">${esc(t('kpiReady'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='attention'?'active':''}" data-kpi-filter="attention">
        <span class="kpi-icon warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16.5h.01"/></svg></span>
        <div><div class="kpi-value" data-kpi-val="attention">${attention}</div><div class="kpi-label">${esc(t('kpiAttention'))}</div></div>
      </button>
    </div>

    ${pages>1?`<div class="page-actions">
      <button type="button" class="btn btn-ghost btn-sm" data-overview-page="${page-1}" ${!page?'disabled':''}>Trang trước</button>
      <span class="small muted">Trang ${page+1} / ${pages}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-overview-page="${page+1}" ${page+1===pages?'disabled':''}>Trang sau</button>
    </div>`:''}
    ${filtered.length?`<div class="printer-grid">
      ${filtered.map(p=>{
        const st=statusMeta(p)
        const alert=printerHasAlert(p)
        const pct=p.percent??0
        const layerText=p.layer!=null&&p.layers!=null?`Lớp ${p.layer}/${p.layers}`:(p.group||p.model)
        return `<article class="printer-card ${alert?'has-alert':''}" data-printer-card="${esc(p.id)}">
          ${camThumbHtml(p)}
          <div class="printer-card-body">
            <div class="printer-card-head">
              <div>
                <h2 class="printer-card-title">${esc(p.name)}</h2>
                <div class="printer-card-sub" data-live-layer="1">${esc(layerText)}</div>
              </div>
              <span class="pill ${st.cls}" data-live-pill="1"><span class="pill-dot"></span>${esc(st.label)}</span>
            </div>

            <div class="job-row">
              <span class="job-name" data-live-job="1" title="${esc(p.job||'')}">${esc(p.job||'Chưa có bản in đang chạy')}</span>
              <span class="job-pct" data-live-pct="1">${p.percent!=null?p.percent+'%':'—'}</span>
            </div>

            <progress class="bar ${st.bar}" value="${pct}" max="100"></progress>

            <div class="printer-card-foot">
              ${alert
                ? `<button type="button" class="card-alert-btn" data-open-alert="${esc(alert.id||'')}" data-alert-printer="${esc(p.id)}">⚠ ${esc(alert.title.length>26?alert.title.slice(0,26)+'…':alert.title)}</button>`
                : `<button type="button" class="card-foot-btn" data-open-printer="${esc(p.id)}">🕒 ${p.remaining!=null?'Còn '+esc(fmtDuration(p.remaining)):(p.lanHost?esc(p.lanHost):'Xem chi tiết')}</button>`}
              <button type="button" class="chevron-btn" data-open-printer="${esc(p.id)}" aria-label="Chi tiết ${esc(p.name)}">›</button>
            </div>
          </div>
        </article>`
      }).join('')}
    </div>`:`<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 21h8M12 18v3"/></svg>
      <h3>${esc(t('noPrintersTitle'))}</h3>
      <p class="muted">${esc(t('noPrintersDesc'))}</p>
      ${isSuper()?`<button type="button" class="btn btn-primary" data-go-add-printer="1">${esc(t('addPrinter'))}</button>`:''}
    </div>`}
  `
  bindStreamImages(host)
}

/* ============================================================
   PAGE 3: PRINTERS LIST & ADD / EDIT PRINTER WITH LIVE LAN PROBE
   ============================================================ */
const enrollmentErrors={
  INVALID_INPUT:'Thiếu tên máy hoặc mã định danh chưa hợp lệ.',
  INVALID_LAN_CONFIG:'Kiểm tra IP nội bộ, Serial và mã xác thực của dòng máy.',
  PRINTER_EXISTS:'Mã định danh đã được sử dụng.',
  LAN_HOST_EXISTS:'Địa chỉ LAN đã được đăng ký. Mở máy đã có để chỉnh sửa.',
  PRINTER_SAVE_FAILED:'Central chưa xác nhận đã lưu. Kiểm tra danh sách trước khi thử lại.',
  WRONG_BRAND:'Model khác hãng đã chọn.',
  INVALID_ROW:'Số cột không khớp dòng tiêu đề CSV.',
  INVALID_CAMERA:'Cột camera chỉ nhận true, false, yes, no, 1 hoặc 0.',
  INVALID_HEADER:'Cần hai cột name và host. Dùng tệp mẫu để kiểm tra tên cột.',
  INVALID_CSV:'Tệp CSV có dấu nháy chưa đóng hoặc cột không hợp lệ.',
  IMPORT_ROW_LIMIT:'CSV cần từ 1 đến 10.000 dòng máy in.'
}
const enrollmentError=code=>enrollmentErrors[code]||code

function openPrinterImport(){
  const dialog=$('entity-dialog'),host=$('entity-dialog-body')
  $('entity-dialog-title').textContent='Nhập máy in hàng loạt'
  $('entity-dialog-sub').textContent='Chọn một hãng qua model mặc định, rồi nhập tệp CSV UTF-8.'
  host.innerHTML=`<form id="printer-import-form" class="stack-form">
    <div class="field-row-2">
      <div class="field"><label for="bulk-model">Model mặc định</label>
        <select id="bulk-model" name="model">${modelOptionsHtml('Creator 5 Pro')}</select></div>
      <div class="field"><label for="bulk-group">Nhóm mặc định</label><input name="group" id="bulk-group" maxlength="120"></div>
    </div>
    <div class="field"><label for="bulk-file">Danh sách máy in (CSV)</label>
      <input id="bulk-file" class="file-upload" name="csv" type="file" accept=".csv,text/csv" required>
      <span class="field-hint">Tối đa 10.000 máy mỗi tệp. Giữ cột code dưới dạng văn bản để bảo toàn số 0 ở đầu.</span>
    </div>
    <label class="check-row"><input type="checkbox" name="camera">Bật camera cho dòng không có giá trị riêng</label>
    <div class="page-actions">
      <a class="btn btn-soft" href="data:text/csv;charset=utf-8,name%2Chost%2Cserial%2Ccode%2Cmodel%2Cgroup%2Ccamera%2Cid%0D%0A" download="mau-nhap-may-in.csv">Tải CSV mẫu</a>
      <button class="btn btn-primary" type="submit">Nhập danh sách</button>
    </div>
    <p id="bulk-feedback" class="form-feedback" role="status" hidden></p>
    <div id="bulk-results" class="stack-form"></div>
  </form>`
  const form=$('printer-import-form'),feedback=$('bulk-feedback'),result=$('bulk-results')
  const submit=form.querySelector('button[type=submit]')
  form.onsubmit=async event=>{
    event.preventDefault()
    const file=form.elements.csv.files[0]
    if(!file||submit.disabled)return
    submit.disabled=true
    feedback.hidden=false
    feedback.className='form-feedback'
    result.replaceChildren()
    const rowsSeen=[]
    try{
      if(file.size>2*1024*1024)throw Error('Tệp CSV tối đa 2 MiB.')
      const rows=parsePrinterCsv(await file.text())
      const settings={model:form.elements.model.value,group:form.elements.group.value.trim(),camera:form.elements.camera.checked}
      for(let start=0;start<rows.length;start+=100){
        if(!dialog.open||!form.isConnected)break
        const page=rows.slice(start,start+100)
        const valid=page.filter(row=>!row.error)
        rowsSeen.push(...page.filter(row=>row.error).map(({number,error})=>({number,error})))
        feedback.textContent='Đang xử lý '+Math.min(start+page.length,rows.length)+' / '+rows.length+' máy…'
        if(!valid.length)continue
        const reply=await api('/api/printers/import',{...settings,rows:valid})
        rowsSeen.push(...reply.results)
      }
      feedback.className='form-feedback ok'
      const done=rowsSeen.filter(row=>row.ok).length
      feedback.textContent='Đã thêm '+done+' máy. '+(rowsSeen.length-done)+' dòng cần xem lại.'
    }catch(err){
      feedback.className='form-feedback error'
      feedback.textContent=enrollmentError(err.message)+' Đã xử lý '+rowsSeen.length+' dòng. Có thể nhập lại cùng tệp để xử lý phần còn lại.'
    }finally{
      if(rowsSeen.length){
        const rejected=rowsSeen.filter(row=>!row.ok).sort((a,b)=>a.number-b.number)
        const lines=['row,status,id,error',...rowsSeen.sort((a,b)=>a.number-b.number).map(r=>[r.number,r.ok?'added':'rejected',r.id||'',r.error||''].join(','))]
        const download=document.createElement('a')
        download.className='btn btn-soft'
        download.download='ket-qua-nhap-may-in.csv'
        download.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
        download.addEventListener('click',()=>setTimeout(()=>URL.revokeObjectURL(download.href),5000),{once:true})
        dialog.addEventListener('close',()=>URL.revokeObjectURL(download.href),{once:true})
        result.innerHTML=rejected.length?`<ul class="small">${rejected.slice(0,30).map(row=>`<li>Dòng ${esc(row.number)} · ${esc(enrollmentError(row.error))}</li>`).join('')}</ul>`:''
        download.textContent='Tải kết quả đầy đủ'
        result.append(download)
        try{
          state.printers=await api('/api/printers')
          if(state.view==='printers'&&!state.printerFormMode)renderPrinters()
        }catch{}
      }
      submit.disabled=false
    }
  }
  dialog.showModal()
}


function startAddPrinter(){
  state.printerFormMode='add'
  state.printerFormData={id:'',name:'',model:'Creator 5 Pro',host:'',serial:'',code:'',group:'',camera:true,cameraUrl:'',ca:'',serverName:''}
  state.probeState={status:'idle',message:'Nhập địa chỉ LAN và mã xác thực rồi nhấn Kiểm tra kết nối để dotoaicloud02 thử đọc trạng thái máy in.',detail:null}
  setView('printers')
}

function startEditPrinter(id){
  const p=state.printers.find(x=>x.id===id)
  if(!p)return
  state.printerFormMode='edit'
  state.printerFormData={
    id:p.id,name:p.name,model:p.model,host:p.lanHost||'',serial:p.lanSerial||'',code:'',
    group:p.group||'',camera:p.cameraEnabled===true,cameraUrl:p.lanCameraUrl||'',ca:'',serverName:'',hasLanConfig:p.hasLanConfig
  }
  state.probeState={status:'idle',message:'Để trống Mã xác thực nếu muốn giữ nguyên mã đã mã hóa trước đó.',detail:null}
  setView('printers')
}

function renderPrinters(){
  const host=$('view-printers')
  if(state.printerFormMode==='add'||state.printerFormMode==='edit'){
    renderPrinterFormView(host)
    return
  }
  const staged=state.enrollment?.devices||[]
  const query=state.printerSearch.trim().toLowerCase()
  const matches=state.printers.filter(p=>!query||[p.name,p.model,p.group,p.id,p.lanHost,p.lanSerial].some(value=>String(value||'').toLowerCase().includes(query)))
  const pageSize=50,totalPages=Math.max(1,Math.ceil(matches.length/pageSize))
  state.printerListPage=Math.min(state.printerListPage,totalPages-1)
  const page=state.printerListPage
  const rows=matches.slice(page*pageSize,(page+1)*pageSize)
  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Máy in trong xưởng</h1>
        <p class="page-subtitle">Quản lý danh sách máy in, cấu hình LAN qua dotoaicloud02 và trạng thái giám sát.</p>
      </div>
      <div class="page-actions">
        ${isSuper()?`<button type="button" class="btn btn-soft" data-import-printers="1">Nhập CSV</button>
        <button type="button" class="btn btn-primary" data-go-add-printer="1">+ Thêm máy in</button>`:''}
      </div>
    </div>

    ${isSuper()&&staged.length?`<div class="card mt-16">
      <div class="card-title">
        <span>Máy chờ xác nhận từ Gateway (dotoaicloud02)</span>
        <span class="pill pill-primary">${staged.length} máy sẵn sàng</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Tên máy</th><th>Dòng máy</th><th>Nhóm</th><th>Camera</th><th></th></tr></thead>
          <tbody>
            ${staged.map(d=>`<tr>
              <td><strong>${esc(d.name)}</strong><div class="small muted mono">${esc(d.id)}</div></td>
              <td>${esc(d.model)}</td>
              <td>${esc(d.group||'—')}</td>
              <td>${d.camera?'Có':'Không'}</td>
              <td class="text-right"><button type="button" class="btn btn-primary btn-sm" data-enroll-id="${esc(d.id)}">Xác nhận thêm</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`:''}

    <div class="card mt-16">
      <div class="card-title">
        <span>Danh sách máy in (${matches.length} / ${state.printers.length})</span>
        <span class="pill pill-primary">Flashforge · Bambu Lab · Snapmaker</span>
      </div>
      ${totalPages>1?`<div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-printer-list-page="${page-1}" ${!page?'disabled':''}>Trang trước</button>
        <span class="small muted">Trang ${page+1} / ${totalPages}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-printer-list-page="${page+1}" ${page+1===totalPages?'disabled':''}>Trang sau</button>
      </div>`:''}
      <div class="field"><label for="printer-search">Tìm máy in</label><input type="search" id="printer-search" value="${esc(state.printerSearch)}" placeholder="Tên máy, model, nhóm hoặc địa chỉ LAN"></div>
      ${rows.length?`<div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Máy in</th><th>Dòng máy</th><th>Kết nối LAN</th><th>Trạng thái</th><th>Tiến độ</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${rows.map(p=>{
              const st=statusMeta(p)
              return `<tr>
                <td>
                  <div class="product-cell">
                    <span class="product-avatar">${esc(p.name.slice(0,2).toUpperCase())}</span>
                    <div><strong>${esc(p.name)}</strong><div class="small muted">${esc(p.group||'Mặc định')} · <span class="mono">${esc(p.id)}</span></div></div>
                  </div>
                </td>
                <td>${esc(p.model)}</td>
                <td>${p.hasLanConfig?`<span class="mono">${esc(p.lanHost||'LAN')}</span><div class="small muted">${p.lanSerial?'SN: '+esc(p.lanSerial):'Mã hóa AES-256'}</div>`:'<span class="muted">Chưa gán LAN</span>'}</td>
                <td><span class="pill ${st.cls}"><span class="pill-dot"></span>${esc(st.label)}</span></td>
                <td>${p.percent!=null?`<strong>${p.percent}%</strong>`:'—'}</td>
                <td>
                  <div class="page-actions">
                    <button type="button" class="btn btn-ghost btn-sm" data-open-printer="${esc(p.id)}">Chi tiết</button>
                    ${isSuper()&&p.managed?`<button type="button" class="btn btn-soft btn-sm" data-edit-printer="${esc(p.id)}">Sửa</button>
                    <button type="button" class="btn btn-soft-danger btn-sm" data-delete-printer="${esc(p.id)}">Ẩn</button>`:''}
                  </div>
                </td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
      </div>`:`<div class="empty-state">
        <h3>Chưa có máy in nào</h3>
        <p class="muted">Nhấn "+ Thêm máy in" để nhập thông số LAN cho Flashforge, Bambu Lab hoặc Snapmaker.</p>
      </div>`}
    </div>
  `
}

function renderPrinterFormView(host){
  const f=state.printerFormData
  const isEdit=state.printerFormMode==='edit'
  const isBambu=isBambuModel(f.model)
  const isSnap=isSnapmakerModel(f.model)
  const pr=state.probeState
  const stageCls=pr.status==='ok'?'ok':(pr.status==='error'?'error':(pr.status==='testing'?'testing':''))
  const camDesc=isBambu
    ? 'Bật luồng camera Bambu Lab (TLS :6000) qua dotoaicloud02'
    : (isSnap ? 'Bật luồng camera Snapmaker (Moonraker / ustreamer / URL nội bộ) qua dotoaicloud02' : 'Bật luồng camera Flashforge (MJPEG :8080) qua dotoaicloud02')
  const portDesc=isBambu?'MQTTS :8883 + Camera TLS :6000 + FTPS :990':(isSnap?'Moonraker :7125 / HTTP :8080 + Webcam':'HTTP :8898 + TCP :8899 + MJPEG :8080')
  const reqDesc=isBambu?'IP LAN + Access Code':(isSnap?'IP LAN (API Key tùy chọn)':'IP LAN + Serial + Check Code')

  host.innerHTML=`
    <button type="button" class="back-link" data-cancel-printer-form="1">← Quay lại danh sách máy in</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">${isEdit?'Chỉnh sửa máy in':'Thêm máy in'}</h1>
        <p class="page-subtitle">Máy chủ dotoaicloud02 sẽ kiểm tra kết nối trong mạng LAN trước khi lưu máy vào xưởng.</p>
      </div>
    </div>

    <div class="split-2">
      <form id="printer-page-form" class="card stack-form" method="post" action="/api/printers">
        <h2 class="card-title">Thông tin kết nối</h2>
        <div class="field-row-2">
          <div class="field">
            <label for="pf-name">Tên máy</label>
            <input id="pf-name" name="name" value="${esc(f.name)}" placeholder="VD: Bambu A1 #01 / Snapmaker U1" required>
          </div>
          <div class="field">
            <label for="pf-model">Dòng máy</label>
            <select id="pf-model" name="model" ${isEdit?'disabled':''}>
              ${modelOptionsHtml(f.model)}
            </select>
          </div>
        </div>

        <div class="field-row-2">
          <div class="field">
            <label for="pf-host">Địa chỉ LAN (RFC1918)</label>
            <input id="pf-host" value="${esc(f.host)}" placeholder="192.168.1.50" required>
            <span class="field-hint">Chỉ chấp nhận IP nội bộ 10.x, 172.16-31.x, 192.168.x</span>
          </div>
          <div class="field">
            <label for="pf-code">${isBambu?'Access Code (Bambu LAN Only)':(isSnap?'API Key / Token (tùy chọn)':'Check Code (Flashforge)')}</label>
            <div class="input-with-btn">
              <input id="pf-code" type="password" value="${esc(f.code)}" placeholder="${isSnap?'Để trống nếu Moonraker không đặt khóa':(isEdit&&f.hasLanConfig?'Để trống để giữ mã cũ':'Nhập mã trên màn hình máy in')}" ${(isSnap||(isEdit&&f.hasLanConfig))?'':'required'}>
              <button type="button" class="icon-inside" data-toggle-pass="pf-code" aria-label="Hiện mã">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>
          </div>
        </div>

        ${isBambu?`<details class="details-box">
          <summary>Tùy chọn nâng cao cho Bambu Lab (Serial / Chứng chỉ CA)</summary>
          <div class="stack-form mt-12">
            <p class="small muted">Bambu Lab ở chế độ LAN Only chỉ cần IP LAN và Access Code — hệ thống tự nhận diện Serial từ chứng chỉ TLS nội bộ, tải bản đồ vật thể từ .3mf qua FTPS :990 và mở camera qua TLS :6000.</p>
            <div class="field-row-2">
              <div class="field">
                <label for="pf-serial">Serial (tùy chọn)</label>
                <input id="pf-serial" value="${esc(f.serial)}" placeholder="Tự phát hiện">
              </div>
              <div class="field">
                <label for="pf-serverName">TLS Server Name (tùy chọn)</label>
                <input id="pf-serverName" value="${esc(f.serverName)}" placeholder="Mặc định theo Serial">
              </div>
            </div>
            <div class="field">
              <label for="pf-ca">Chứng chỉ CA PEM hoặc đường dẫn /certs/...</label>
              <textarea id="pf-ca" placeholder="Để trống nếu dùng TLS tự ký trong LAN">${esc(f.ca)}</textarea>
            </div>
          </div>
        </details>`:(isSnap?`<div class="field">
          <label for="pf-serial">Số Serial / Tên máy Klipper (tùy chọn)</label>
          <input id="pf-serial" value="${esc(f.serial)}" placeholder="VD: SM-U1-01 (tùy chọn)">
        </div>`:`<div class="field">
          <label for="pf-serial">Số Serial (SN) — bắt buộc với Flashforge</label>
          <input id="pf-serial" value="${esc(f.serial)}" placeholder="VD: SNFC5P001234" required>
        </div>`)}

        <div class="field-row-2">
          <div class="field">
            <label for="pf-group">Khu vực / Nhóm</label>
            <input id="pf-group" name="group" value="${esc(f.group)}" placeholder="VD: Kệ A · Khu Bambu / Snapmaker">
          </div>
          <div class="field">
            <label for="pf-id">Mã định danh (tùy chọn)</label>
            <input id="pf-id" value="${esc(f.id)}" pattern="[a-z0-9_\\-]{1,48}" placeholder="Tự tạo từ kết nối LAN" ${isEdit?'disabled':''}>
          </div>
        </div>

        <div class="field">
          <label for="pf-camera-url">URL Camera nội bộ tùy chỉnh (tùy chọn)</label>
          <input id="pf-camera-url" value="${esc(f.cameraUrl||'')}" placeholder="${isSnap?'Mặc định tự dò /webcam/stream.mjpg và :8080':'Để trống để dùng camera tích hợp của máy in'}">
          <span class="field-hint">Chỉ chấp nhận http:// tới IP LAN nội bộ (hữu ích khi dùng camera USB/IP gắn ngoài cho Snapmaker).</span>
        </div>

        <label class="check-row">
          <input type="checkbox" id="pf-camera" name="camera" ${f.camera?'checked':''}>
          <span>${esc(camDesc)}</span>
        </label>

        <div class="lock-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg>
          <span>Thông số LAN được mã hóa AES-256-GCM và chỉ đồng bộ riêng qua Tailscale tới dotoaicloud02.</span>
        </div>

        <p id="pf-error" class="form-error" hidden></p>

        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel-printer-form="1">Hủy</button>
          <button type="button" id="pf-test-btn" class="btn btn-soft" data-test-lan="1">${pr.status==='testing'?'Đang kiểm tra…':'Kiểm tra kết nối'}</button>
          <button type="submit" id="pf-save-btn" class="btn btn-primary">${isEdit?'Lưu thay đổi':'Lưu máy in'}</button>
        </div>
      </form>

      <aside class="card probe-card">
        <div class="card-title">
          <span>Kiểm tra qua dotoaicloud02</span>
          <span class="pill ${pr.status==='ok'?'pill-ok':(pr.status==='error'?'pill-warn':(pr.status==='testing'?'pill-primary':'pill-neutral'))}">
            ${pr.status==='ok'?'Kết nối thành công':(pr.status==='error'?'Máy chưa phản hồi':(pr.status==='testing'?'Đang kiểm tra':'Chưa kiểm tra'))}
          </span>
        </div>

        <div class="probe-stage ${stageCls}">
          <span class="probe-icon">
            ${pr.status==='ok'
              ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6 9 17l-5-5"/></svg>'
              : (pr.status==='error'
                ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16.5h.01"/></svg>'
                : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>')}
          </span>
          <div class="probe-title">
            ${pr.status==='ok'?'Máy in đã phản hồi trong LAN'
              :(pr.status==='error'?'Máy chưa phản hồi'
              :(pr.status==='testing'?'Đang gửi gói kiểm tra tới dotoaicloud02…':'Sẵn sàng kiểm tra kết nối LAN'))}
          </div>
          <p class="probe-msg">${esc(pr.message)}</p>
          ${pr.status==='error'?`<button type="button" class="btn btn-primary btn-sm mt-8" data-test-lan="1">Thử lại</button>`:''}
        </div>

        ${pr.detail?`<div class="kv-list">
          ${pr.detail.latencyMs!=null?`<div class="kv-row"><span class="kv-key">Độ trễ LAN</span><span class="kv-val">${pr.detail.latencyMs} ms</span></div>`:''}
          ${pr.detail.state?`<div class="kv-row"><span class="kv-key">Trạng thái đọc được</span><span class="kv-val">${esc(pr.detail.state)}</span></div>`:''}
          ${pr.detail.serial?`<div class="kv-row"><span class="kv-key">Serial phát hiện</span><span class="kv-val mono">${esc(pr.detail.serial)}</span></div>`:''}
        </div>`:`<div class="kv-list">
          <div class="kv-row"><span class="kv-key">Cổng giao tiếp</span><span class="kv-val">${esc(portDesc)}</span></div>
          <div class="kv-row"><span class="kv-key">Thông số bắt buộc</span><span class="kv-val">${esc(reqDesc)}</span></div>
          <div class="kv-row"><span class="kv-key">Điều khiển &amp; Camera</span><span class="kv-val">Hỗ trợ đầy đủ qua dotoaicloud02</span></div>
        </div>`}
      </aside>
    </div>
  `
  host.querySelector('#printer-page-form').onsubmit=savePrinterForm
}

async function savePrinterForm(ev){
  ev.preventDefault()
  const f=readPrinterForm()
  const errEl=$('pf-error')
  errEl.hidden=true
  $('pf-save-btn').disabled=true
  try{
    const payload={
      id:f.id||undefined,name:f.name,model:f.model,group:f.group,camera:f.camera,
      host:f.host,serial:f.serial,code:f.code,cameraUrl:f.cameraUrl,ca:f.ca,serverName:f.serverName
    }
    if(state.printerFormMode==='edit'){
      await api('/api/printers/update',payload)
      toast(`Đã cập nhật máy in ${f.name}.`,'ok')
    }else{
      const {printer}=await api('/api/printers',payload)
      state.printers=[printer,...state.printers.filter(p=>p.id!==printer.id)]
      state.printerSearch=printer.id
      state.printerListPage=0
      toast(`Đã lưu máy in ${f.name}. Gateway sẽ kết nối trong nền.`,'ok')
    }
    state.printerFormMode=null
    await refreshAllData()
  }catch(err){
    const map={
      INVALID_LAN_CONFIG:'Thông số LAN chưa hợp lệ (cần IP nội bộ 10.x / 172.16-31.x / 192.168.x và đủ mã xác thực).',
      PRINTER_EXISTS:enrollmentErrors.PRINTER_EXISTS,
      LAN_HOST_EXISTS:enrollmentErrors.LAN_HOST_EXISTS,
      PRINTER_SAVE_FAILED:enrollmentErrors.PRINTER_SAVE_FAILED
    }
    errEl.textContent=map[err.data?.error]||('Không thể lưu máy in: '+err.message)
    errEl.hidden=false
  }finally{const b=$('pf-save-btn');if(b)b.disabled=false}
}

function readPrinterForm(){
  const form=$('printer-page-form')
  if(!form)return state.printerFormData
  const f={
    id:state.printerFormMode==='edit'?state.printerFormData.id:(form.querySelector('#pf-id')?.value.trim()||''),
    name:form.querySelector('#pf-name')?.value.trim()||'',
    model:state.printerFormMode==='edit'?state.printerFormData.model:(form.querySelector('#pf-model')?.value||'Creator 5 Pro'),
    host:form.querySelector('#pf-host')?.value.trim()||'',
    serial:form.querySelector('#pf-serial')?.value.trim()||'',
    code:form.querySelector('#pf-code')?.value||'',
    group:form.querySelector('#pf-group')?.value.trim()||'',
    camera:Boolean(form.querySelector('#pf-camera')?.checked),
    cameraUrl:form.querySelector('#pf-camera-url')?.value.trim()||'',
    ca:form.querySelector('#pf-ca')?.value.trim()||'',
    serverName:form.querySelector('#pf-serverName')?.value.trim()||'',
    hasLanConfig:state.printerFormData?.hasLanConfig
  }
  state.printerFormData=f
  return f
}

async function runLanProbe(){
  const f=readPrinterForm()
  if(state.probeState.status==='testing')return
  const pending={status:'testing',message:'Đang chờ dotoaicloud02 kiểm tra kết nối LAN…',detail:null}
  state.probeState=pending
  renderPrinters()
  const form=$('printer-page-form')
  for(const field of form.elements)field.disabled=true
  try{
    const res=await api('/api/printers/test-connection',{
      id:state.printerFormMode==='edit'?f.id:undefined,
      model:f.model,host:f.host,serial:f.serial,code:f.code,cameraUrl:f.cameraUrl,ca:f.ca,serverName:f.serverName
    })
    if(state.probeState!==pending)return
    if(res.ok){
      if(res.serial&&!f.serial)state.printerFormData.serial=res.serial
      state.probeState={status:'ok',message:'Máy đã phản hồi. Nhập tên máy rồi nhấn Lưu máy in.',detail:res}
      toast('Kết nối LAN thành công!','ok')
    }else{
      const map={
        GATEWAY_OFFLINE:'Máy chủ dotoaicloud02 hiện chưa kết nối tới Central. Các thông tin vừa nhập vẫn được giữ lại — bạn vẫn có thể lưu máy trước.',
        GATEWAY_TIMEOUT:'Quá thời gian chờ dotoaicloud02 phản hồi. Kiểm tra dịch vụ edge trên dotoaicloud02 và thử lại.',
        AUTH_REJECTED:'Máy in từ chối mã xác thực (Access Code / Check Code). Kiểm tra lại mã trên màn hình máy in.',
        SERIAL_MISMATCH:'Số Serial không khớp với máy in phản hồi ở địa chỉ IP này.',
        PRINTER_UNREACHABLE:'Kiểm tra địa chỉ IP và chế độ LAN của máy in. Các thông tin vừa nhập vẫn được giữ lại.'
      }
      state.probeState={status:'error',message:map[res.error]||map.PRINTER_UNREACHABLE,detail:null}
    }
  }catch(err){
    if(state.probeState!==pending)return
    state.probeState={status:'error',message:err.message==='INVALID_LAN_CONFIG'?'Thông số LAN chưa hợp lệ (cần IP nội bộ RFC1918 và đủ mã kết nối). Các thông tin vừa nhập vẫn được giữ lại.':'Không thể thực hiện kiểm tra kết nối lúc này.',detail:null}
  }
  renderPrinters()
}

/* ============================================================
   PAGE 4, 14 & 27: PRINTER DETAIL & LIVE CONTROL HUB
   ============================================================ */
function renderPrinterDetail(){
  const host=$('view-printer-detail')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p){setView('overview');return}
  state.renderedDetailId=p.id
  const st=statusMeta(p)
  const alert=printerHasAlert(p)
  const matchedBatch=state.queue.find(q=>q.printerId===p.id&&q.status==='PRINTING')||state.queue.find(q=>q.printerId===p.id)
  const activeTool=p.activeTool||'T0'
  const toolIdx=Number(String(activeTool).replace(/\D/g,''))||0
  const heads=resolveToolheads(p)
  const curHead=heads[toolIdx]||heads[0]
  const curNoz=p.nozzle?.[toolIdx]??p.nozzle?.[0]
  const tarNoz=p.targets?.[toolIdx]??p.targets?.[0]
  const nozzleStr=curNoz!=null?`${Math.round(curNoz)}°${tarNoz!=null?' / '+Math.round(tarNoz)+'°C':'C'}`:'—'
  const bedStr=p.bed!=null?`${Math.round(p.bed)}°${p.bedTarget!=null?' / '+Math.round(p.bedTarget)+'°C':'C'}`:'—'
  const speedStr=p.speed!=null?`${Math.round(p.speed)}%`:'100%'
  const fanStr=p.fan!=null?`${Math.round(p.fan)}%`:'—'
  const flowStr=p.flow!=null?`${Math.round(p.flow)}%`:'100%'
  const filamentStr=curHead?.material
    ? `${curHead.material}${curHead.subType?' '+curHead.subType:''}${curHead.colorName?' · '+curHead.colorName:''}`
    : ((p.slots||[]).map(s=>s.material).filter(Boolean).join(', ')||'Chưa đọc được từ máy')
  const isPaused=p.state==='PAUSED'
  const realCount=(p.objects&&p.objects.length)?p.objects.length:(p.objectCount||null)

  host.innerHTML=`
    <button type="button" class="back-link" data-nav-view="overview">← Quay lại Tổng quan</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(p.name)}</h1>
        <p class="page-subtitle">
          ${[...(p.errors||[]),...(p.warnings||[]),...(p.notices||[])].map(code=>'<span class="pill pill-warn">'+esc(code)+'</span> ').join('')}
          ${matchedBatch?`Lô ${esc(matchedBatch.batchCode)} · `:''}${esc(p.job||p.model)}${p.group?' · '+esc(p.group):''}${p.lanHost?' · '+esc(p.lanHost):''}
        </p>
      </div>
      <div class="page-actions">
        <span class="pill ${st.cls}" data-detail-pill="1"><span class="pill-dot"></span>${esc(st.label)}</span>
        ${realCount?`<span class="pill pill-primary">${realCount} mẫu trên bàn</span>`:''}
        ${isSuper()&&p.managed?`<button type="button" class="btn btn-ghost btn-sm" data-edit-printer="${esc(p.id)}">Sửa cấu hình</button>`:''}
      </div>
    </div>

    <div class="split-2">
      <div class="stack-form">
        <div class="card">
          <div class="detail-camera">
            ${p.camera?`<img data-cam-stream="${esc(p.id)}" src="${esc(cameraStreamUrl(p.id))}" alt="${esc(p.name)}" hidden>`:''}
            <div class="thumb-placeholder">
              ${printerVisualSvg(p.model)}
              <span class="small muted">${p.camera?'Đang mở luồng video trực tiếp từ dotoaicloud02…':'Máy chưa bật camera (nhấn Sửa cấu hình để bật)'}</span>
            </div>
            <div class="cam-overlay-bl">
              <span class="cam-time-badge" data-cam-time="${esc(p.id)}">${p.camera?'Đang kết nối luồng video…':'Chưa bật camera'}</span>
            </div>
            ${p.camera?`<div class="cam-overlay-br">
              <button type="button" class="cam-expand-btn" data-expand-cam="${esc(p.id)}" aria-label="Phóng to camera">⛶</button>
            </div>`:''}
          </div>

          <div class="action-bar-detail">
            <button type="button" class="btn btn-primary" data-cmd-confirm="${isPaused?'resumePrint':'pausePrint'}" data-cmd-printer="${esc(p.id)}">
              ${isPaused?'Tiếp tục in':'Tạm dừng'}
            </button>
            <button type="button" class="btn btn-soft" data-open-skip="${esc(p.id)}">${isFlashforgeModel(p.model)?'Sơ đồ vật thể':'Bỏ qua vật thể'}${realCount?` (${realCount})`:''}</button>
            ${canOperate()?`<button type="button" class="btn btn-soft" data-printer-files="${esc(p.id)}">Tệp in</button>`:''}
          </div>
          <div class="modal-actions mt-12">
            <button type="button" class="btn btn-soft-danger btn-sm" data-cmd-confirm="cancelPrint" data-cmd-printer="${esc(p.id)}">Hủy lô in</button>
            ${canOperate()?`<button type="button" class="btn btn-ghost btn-sm" data-report-alert="${esc(p.id)}">⚠ Báo cáo lỗi</button>`:''}
            <button type="button" class="btn btn-ghost btn-sm" data-nav-view="cameras">Tường Camera</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>Lịch sử telemetry gần đây</span>
            <button type="button" class="btn btn-ghost btn-sm" data-open-control="audit" data-control-printer="${esc(p.id)}">Nhật ký điều khiển ›</button>
          </div>
          <div class="history-list" data-detail-history="1">
          ${state.printerHistory.length?state.printerHistory.slice(0,8).map(h=>`<div class="history-row">
              <strong>${esc(h.state)}</strong>
              <span class="muted">${esc(h.job||'—')}</span>
              <span>${h.percent!=null?h.percent+'%':'—'}</span>
              <span class="small muted">${fmtTime(h.at)}</span>
            </div>`).join(''):'<p class="muted small">Chưa có lịch sử telemetry cho máy in này.</p>'}
          </div>
        </div>
      </div>

      <aside class="stack-form">
        <div class="card">
          <h2 class="card-title">
            <span>Tiến độ in</span>
            <span class="small muted" data-detail-eta="1">${p.remaining!=null?'Xong lúc '+fmtEtaClock(p.remaining):'Cập nhật '+fmtTime(p.at)}</span>
          </h2>
          <div class="big-pct-row">
            <span class="big-pct" data-detail-pct="1">${p.percent!=null?p.percent+'%':'—'}</span>
            <span class="muted" data-detail-layer="1">${p.layer!=null&&p.layers!=null?`Lớp ${p.layer} / ${p.layers}`:(p.remaining!=null?'Còn '+fmtDuration(p.remaining):'Chưa có dữ liệu lớp')}</span>
          </div>
          <progress class="bar bar-lg ${st.bar}" data-detail-bar="1" value="${p.percent??0}" max="100"></progress>

          ${alert?`<div class="mt-16">
            <button type="button" class="btn btn-soft-danger btn-block" data-open-alert="${esc(alert.id||'')}" data-alert-printer="${esc(p.id)}">
              ⚠ ${esc(alert.title)} — Xem cảnh báo
            </button>
          </div>`:''}
        </div>

        <div class="card">
          <div class="card-title">
            <span>Thông số trực tiếp</span>
            <span class="pill ${p.capabilities?.setTemp==='supported'?'pill-ok':'pill-neutral'}">${p.capabilities?.setTemp==='supported'?'Điều khiển trực tiếp':'Chờ kết nối LAN'}</span>
          </div>
          <div class="param-list">
            <button type="button" class="param-row" data-open-control="temp" data-control-printer="${esc(p.id)}">
              <div><div class="param-row-label">Đầu in ${esc(activeTool)}</div><div class="param-row-sub">Chạm để chỉnh nhiệt độ đầu phun</div></div>
              <span class="param-row-right" data-detail-nozzle="1">${esc(nozzleStr)} ›</span>
            </button>
            <button type="button" class="param-row" data-open-control="temp" data-control-printer="${esc(p.id)}">
              <div><div class="param-row-label">Bàn in</div><div class="param-row-sub">Chạm để đặt nhiệt độ bàn gia nhiệt</div></div>
              <span class="param-row-right" data-detail-bed="1">${esc(bedStr)} ›</span>
            </button>
            <button type="button" class="param-row" data-open-control="tuning" data-control-printer="${esc(p.id)}">
              <div><div class="param-row-label">Tốc độ in</div><div class="param-row-sub">Chế độ yên tĩnh / tiêu chuẩn / thể thao</div></div>
              <span class="param-row-right" data-detail-speed="1">${esc(speedStr)} ›</span>
            </button>
            <button type="button" class="param-row" data-open-control="tuning" data-control-printer="${esc(p.id)}">
              <div><div class="param-row-label">Quạt làm mát &amp; Lưu lượng</div><div class="param-row-sub" data-detail-fansub="1">Quạt mẫu ${esc(fanStr)} · Lưu lượng ${esc(flowStr)}</div></div>
              <span class="param-row-right" data-detail-fan="1">${esc(fanStr)} ›</span>
            </button>
            <button type="button" class="param-row" data-open-control="filament-meta" data-control-printer="${esc(p.id)}">
              <div><div class="param-row-label">Vật liệu đang nạp (${esc(activeTool)})</div><div class="param-row-sub">Cập nhật loại nhựa, màu sắc &amp; thay cuộn</div></div>
              <span class="param-row-right" data-detail-filament="1">${curHead?.colorHex?colorDotSvg(curHead.colorHex)+' ':''}${esc(filamentStr)} ›</span>
            </button>
          </div>

          <div class="control-shortcut-grid">
            <button type="button" class="btn btn-soft btn-sm" data-open-control="filament-change" data-control-printer="${esc(p.id)}">Đầu in &amp; nhựa</button>
            <button type="button" class="btn btn-soft btn-sm" data-open-control="sd-files" data-control-printer="${esc(p.id)}">Thẻ nhớ</button>
            <button type="button" class="btn btn-ghost btn-sm" data-open-control="manual" data-control-printer="${esc(p.id)}">Điều khiển thủ công</button>
            <button type="button" class="btn btn-ghost btn-sm" data-open-control="fault-rules" data-control-printer="${esc(p.id)}">Tự động tạm dừng</button>
            <button type="button" class="btn btn-ghost btn-sm" data-open-control="toolhead" data-control-printer="${esc(p.id)}">Chuyển đầu in</button>
            <button type="button" class="btn btn-ghost btn-sm" data-open-control="audit" data-control-printer="${esc(p.id)}">Nhật ký điều khiển</button>
          </div>
        </div>
      </aside>
    </div>
  `
  bindStreamImages(host)
}

/* ============================================================
   PAGE 7: COMMAND CONFIRMATION DIALOG & EXECUTION
   ============================================================ */
function openCommandConfirm(printerId,action){
  const p=state.printers.find(x=>x.id===printerId)
  if(!p)return
  const meta={
    pausePrint:{title:'Tạm dừng in?',desc:`Máy ${p.name} sẽ tạm dừng bản in hiện tại qua dotoaicloud02.`,cta:'Tạm dừng',danger:false},
    resumePrint:{title:'Tiếp tục in?',desc:`Yêu cầu máy ${p.name} tiếp tục in bản đang tạm dừng.`,cta:'Tiếp tục in',danger:false},
    cancelPrint:{title:'Hủy cả lô in?',desc:`Hành động này sẽ hủy toàn bộ lô in trên ${p.name} và không thể hoàn tác.`,cta:'Hủy cả lô',danger:true}
  }[action]
  if(!meta)return
  const dlg=$('command-dialog')
  $('command-dialog-body').innerHTML=`
    <div class="confirm-dialog-wrap">
      <span class="confirm-icon ${meta.danger?'danger':'primary'}">
        ${meta.danger
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16.5h.01"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'}
      </span>
      <h2>${esc(meta.title)}</h2>
      <p class="muted">${esc(meta.desc)}</p>
      <p id="cmd-modal-result" class="form-feedback" hidden></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-ghost" data-close="command-dialog">Quay lại</button>
        <button type="button" class="btn ${meta.danger?'btn-danger':'btn-primary'}" id="cmd-exec-btn" data-cmd-exec="${esc(action)}" data-cmd-printer="${esc(p.id)}">${esc(meta.cta)}</button>
      </div>
    </div>
  `
  dlg.showModal()
}

function friendlyCommandError(code){
  const map={
    UNVERIFIED:'Máy in này chưa báo cáo khả năng điều khiển LAN trực tiếp từ dotoaicloud02 (kiểm tra kết nối LAN máy in).',
    DENIED:'Tài khoản hiện tại không có quyền gửi lệnh điều khiển này.',
    BAD_STATE:'Trạng thái máy in hiện tại không phù hợp để thực hiện lệnh này.',
    GATEWAY_OFFLINE:'Máy chủ dotoaicloud02 hiện chưa kết nối tới Central.',
    GATEWAY_TIMEOUT:'Quá thời gian chờ dotoaicloud02 phản hồi từ máy in.',
    INVALID_MAPPING:'Danh sách vật thể bỏ qua chưa khớp hoặc không thể bỏ qua toàn bộ bàn in.',
    BED_CHECK_REQUIRED:'Cần xác nhận đã kiểm tra bàn in trống và sạch trước khi bắt đầu in.',
    PRINTER_OFFLINE:'Máy in đang mất kết nối trên dotoaicloud02.'
  }
  return map[code]||('Không thể thực hiện lệnh: '+code)
}

async function executeCommand(printerId,action,params={}){
  const fb=$('cmd-modal-result')
  try{
    const res=await api('/api/command',{id:printerId,action,params})
    toast('Đã gửi lệnh thành công tới máy in!','ok')
    $('command-dialog')?.close()
    if(state.selectedPrinterId===printerId)void loadPrinterControlMeta(printerId)
    return {ok:true,res}
  }catch(err){
    const code=err.data?.error||err.message
    const msg=friendlyCommandError(code)
    if(fb){fb.textContent=msg;fb.className='form-feedback error';fb.hidden=false}
    toast(msg,'warn')
    if(state.selectedPrinterId===printerId)void loadPrinterControlMeta(printerId)
    return {ok:false,error:code,message:msg}
  }
}

/* ============================================================
   PAGE 8 & PAGE 20: SKIP OBJECTS PLATE VIEW & POST-SKIP RESULT
   ============================================================ */
function resolvePlateObjects(p){
  const skipped=new Set(p.skippedObjects||[])
  const items=(p.objects||[]).map((o,i)=>({...o,code:'#'+String(i+1).padStart(2,'0'),skipped:o.skipped||skipped.has(o.id)}))
  const placed=items.length>0&&items.every(o=>[o.x,o.y,o.w,o.h].every(Number.isFinite)&&o.w>0&&o.h>0&&o.x>=0&&o.y>=0&&o.x+o.w<=1.00001&&o.y+o.h<=1.00001)
  return {items,placed,verified:p.mappingVerified===true&&!p.stale&&!!p.job&&(!p.mappingId||placed)}
}

function creatorPlate(host,p){
  const key=JSON.stringify([p.id,p.job,p.state,p.stale,canOperate()])
  if(host.dataset.plate===key)return
  host.dataset.plate=key
  host.innerHTML=`<button type="button" class="back-link" data-open-printer="${esc(p.id)}">← Quay lại ${esc(p.name)}</button>
    <div class="page-head"><div><h1 class="page-title">Sơ đồ vật thể</h1><p class="page-subtitle">${esc(p.job||'Chưa có lô đang in')}</p></div>
    <span class="pill pill-warn">Chỉ xem · Flashforge</span></div>
    <div class="split-2"><section class="bed-stage"><div class="bed-edge-label">Mặt sau bàn in</div>
    <div id="reference-map"></div><div class="bed-edge-label">Mặt trước bàn in</div></section>
    <aside class="card stack-form"><h2 class="card-title">Đối chiếu với tệp 3MF</h2>
    <p>Để bỏ một vật thể, dùng Part Skip trên màn hình máy khi lô được cắt với Exclude Objects. Tính năng bỏ qua LAN của ${esc(p.model)} đang chờ xác minh.</p>
    ${canOperate()?`<label class="field">Bàn in<input type="number" id="reference-index" min="1" max="256"></label>
    <label class="field">Tệp trên máy tính<input id="reference-local" type="file" class="file-upload" accept=".3mf" aria-describedby="reference-local-hint"></label>
    <p id="reference-local-hint" class="small muted">Tối đa 96 MiB. Chỉ đọc để vẽ sơ đồ và không lưu vào Kho mẫu.</p>
    <label class="field">Hoặc chọn tệp trong Kho mẫu<select id="reference-file" disabled></select></label>
    <button type="button" class="btn btn-soft" id="reference-suggestion" hidden></button>
    <a class="btn btn-soft" href="/?view=models">Mở Kho mẫu</a>`:''}
    <p role="status" id="reference-note">Số thứ tự trên sơ đồ dùng để đối chiếu vị trí.</p></aside></div>`
  const map=$('reference-map'),select=$('reference-file'),plate=$('reference-index')
  const note=$('reference-note'),suggestion=$('reference-suggestion'),local=$('reference-local')
  const info=text=>{map.textContent=text}
  if(!select)return info('Cần quyền vận hành để xem sơ đồ từ tệp 3MF.')
  const hint=Number(/_plate_([1-9]\d{0,2})(?:\.gcode)?\.3mf$/i.exec(p.job||'')?.[1])
  if(!p.stale&&['PRINTING','PAUSED'].includes(p.state)&&hint<=256)plate.value=hint
  info('Chọn tệp 3MF trên máy tính hoặc trong Kho mẫu để xem sơ đồ.')
  let revision=0,files=[],previewRequest
  const load=async(index,source)=>{
    const version=++revision
    previewRequest?.abort()
    const f=files.find(row=>row.id===select.value)
    const upload=local.files[0]
    suggestion.hidden=true
    note.textContent={
      farm:'Tệp đối chiếu theo tên DoToPrintFarm gửi lên máy.',
      project:'Tệp dự án và số bàn đối chiếu theo tên tệp máy báo.',
      filename:'Tệp trong Kho mẫu có cùng tên với tệp máy báo.',
      suggestion:'Bạn đã chọn gợi ý từ tên tệp rút gọn.',
      manual:'Bạn đã chọn tệp trong Kho mẫu để đối chiếu.',
      local:'Tệp đối chiếu từ máy tính: '+(upload?.name||'')
    }[source]+' Sơ đồ thể hiện vị trí trong tệp 3MF.'
    if(!f&&!upload)return info('Chọn tệp 3MF để xem sơ đồ.')
    if(upload&&(!/\.3mf$/i.test(upload.name)||!upload.size||upload.size>96*1024*1024))
      return info('Chọn tệp 3MF hợp lệ, tối đa 96 MiB.')
    if(index!=='auto'&&(!plate.value||!plate.checkValidity()))return info('Chọn số bàn hợp lệ.')
    info('Đang đọc sơ đồ…')
    const query=new URLSearchParams({index})
    try{
      let result
      if(upload){
        previewRequest=new AbortController()
        query.set('preview','plate')
        query.set('name',upload.name)
        const response=await fetch('/api/models/files?'+query,{method:'POST',body:upload,
          headers:{'Content-Type':'application/octet-stream'},signal:previewRequest.signal})
        if(version!==revision||!select.isConnected)return
        if(response.status===401){showLogin();return}
        if(response.status===429)return info('Đang đọc tệp khác. Chọn lại tệp sau giây lát.')
        if(!response.ok)throw Error('PREVIEW_FAILED')
        result=await response.json()
      }else{
        for(const [key,value] of Object.entries({modelId:f.modelId,id:f.id,kind:f.kind}))query.set(key,value)
        result=await api('/api/models/plates?'+query)
      }
      if(version!==revision||!select.isConnected)return
      const {index:n,indexes,objects}=result
      plate.value=n??''
      if(n===null)return info('Chọn bàn trong tệp'+(indexes.length?': '+indexes.join(', '):'.'))
      if(indexes.length&&!indexes.includes(n))
        return info('Tệp chỉ có dữ liệu cho bàn '+indexes.join(', ')+'. Chọn tệp chứa bàn '+n+' để xem sơ đồ.')
      if(!objects.length)return info('Không đủ dữ liệu vị trí bàn '+n+(indexes.length?'. Các bàn có trong tệp: '+indexes.join(', ')+'.':'.'))
      map.innerHTML=`<h3>Bàn ${Number(n)} · ${objects.length} vật thể</h3>
        <svg class="plate-map" viewBox="0 0 1000 1000" aria-label="Sơ đồ tham khảo">
        ${objects.map((o,i)=>`<g><title>Vật thể ${i+1} · ID ${esc(o.id)}</title>
          <rect x="${o.x*1000}" y="${(1-o.y-o.h)*1000}" width="${o.w*1000}" height="${o.h*1000}" rx="6"/>
          <text x="${(o.x+o.w/2)*1000}" y="${(1-o.y-o.h/2)*1000}" font-size="${Math.min(36,440*o.w,600*o.h)}" text-anchor="middle" dominant-baseline="middle">${i+1}</text></g>`).join('')}
        </svg>`
    }catch{if(version===revision&&select.isConnected)info('Không đọc được sơ đồ. Kiểm tra lại tệp 3MF và bàn in.')}
  }
  plate.onchange=()=>void load(plate.value||'auto',local.files.length?'local':'manual')
  local.onchange=()=>{
    select.value=''
    void load(plate.value||'auto','local')
  }
  select.onchange=()=>{
    local.value=''
    void load(plate.value||'auto','manual')
  }
  void api('/api/models/plates?'+new URLSearchParams({printerId:p.id})).then(({files:rows,reference,plateHint})=>{
    if(!select.isConnected)return
    files=rows
    select.add(new Option(files.length?'Chọn tệp 3MF':'Kho mẫu chưa có tệp 3MF',''))
    for(const f of files)select.add(new Option(f.name+' · '+f.id.slice(0,8),f.id))
    select.disabled=!files.length
    if(revision)return
    plate.value=plateHint??''
    if(!reference){
      if(plateHint)info('Máy báo bàn '+plateHint+'. Chưa tìm được tệp khớp trong Kho mẫu. Chọn tệp 3MF để xem sơ đồ.')
      return
    }
    if(reference.source==='suggestion'){
      const file=files.find(f=>f.id===reference.id)
      suggestion.textContent='Xem bàn '+reference.index+' trong '+file.name
      suggestion.hidden=false
      suggestion.onclick=()=>{
        select.value=file.id
        plate.value=reference.index
        void load(plate.value,'suggestion')
      }
      note.textContent='Tên tệp máy báo đã bị rút gọn. Kiểm tra tệp gợi ý trước khi xem sơ đồ.'
      return
    }
    select.value=reference.id
    plate.value=reference.index??''
    void load(plate.value||'auto',reference.source)
  }).catch(()=>{if(!revision&&select.isConnected)note.textContent='Chưa tải được danh sách Kho mẫu. Bạn vẫn có thể mở tệp trên máy tính.'})
}

function renderSkipObjects(){
  const host=$('view-skip-objects')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p){setView('overview');return}
  if(isFlashforgeModel(p.model)&&p.capabilities?.skipObjects!=='supported')return creatorPlate(host,p)
  delete host.dataset.plate
  const plate=resolvePlateObjects(p)
  const items=plate.items
  const totalSlots=items.length
  const alreadySkipped=items.filter(o=>o.skipped)
  const key=JSON.stringify([p.id,p.job,p.mappingId,items.map(o=>o.id)])
  if(state.plateKey!==key){
    state.plateKey=key
    state.skipSelection.clear()
    state.lastSkipResult=null
  }
  for(const o of alreadySkipped)state.skipSelection.delete(o.id)
  const pending=(state.lastSkipResult?.skippedIds||[]).filter(id=>!alreadySkipped.some(o=>o.id===id))
  const permitted=plate.verified&&p.capabilities?.skipObjects==='supported'&&['PRINTING','PAUSED'].includes(p.state)&&!pending.length
  const selected=[...state.skipSelection]
  const activeCount=totalSlots-alreadySkipped.length
  const remaining=activeCount-selected.length
  const canConfirm=permitted&&selected.length>0&&remaining>=1

  host.innerHTML=`
    <button type="button" class="back-link" data-open-printer="${esc(p.id)}">← Quay lại ${esc(p.name)}</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">Chọn mẫu cần bỏ qua</h1>
        <p class="page-subtitle">${esc(p.name)} · ${esc(p.job||'Chưa có bản in')} · ${totalSlots?totalSlots+' vật thể':'Chưa có danh sách vật thể'}</p>
      </div>
      <div class="page-actions">
        <span class="pill ${plate.verified?'pill-ok':'pill-warn'}">${plate.verified?'Ánh xạ firmware thực tế':'Chưa xác minh được bàn in'}</span>
      </div>
    </div>

    <div class="split-2">
      <div class="bed-stage">
        ${plate.placed&&plate.verified?`<div class="bed-edge-label">Mặt sau bàn in</div>
          <svg class="plate-map" viewBox="0 0 1000 1000" aria-label="Vị trí vật thể trên bàn in">
            ${items.map(o=>`<g data-plate-id="${esc(o.id)}" class="${o.skipped?'skipped':state.skipSelection.has(o.id)?'selected':''}">
              <title>${esc(o.code+' · '+o.name)}</title>
              <rect x="${1000*o.x}" y="${1000*(1-o.y-o.h)}" width="${1000*o.w}" height="${1000*o.h}" rx="4"/>
              <text text-anchor="middle" dominant-baseline="middle" x="${1000*(o.x+o.w/2)}" y="${1000*(1-o.y-o.h/2)}" font-size="${Math.min(35,360*o.w,600*o.h)}">${esc(o.code)}</text>
            </g>`).join('')}
          </svg><div class="bed-edge-label">Mặt trước bàn in · Khung bao của từng vật thể</div>`:
          '<p>Chưa xác định được vị trí. Kiểm tra tệp 3MF, bàn đang in và quyền đọc thẻ nhớ.</p>'}
        <div class="plate-list">${items.map(o=>`<button class="btn btn-soft" type="button" data-toggle-skip="${esc(o.id)}"
           aria-pressed="${state.skipSelection.has(o.id)}" ${!permitted||o.skipped?'disabled':''}>${esc(o.code+' · '+o.name)} · ID ${esc(o.id)}
           ${o.skipped?' · Đã bỏ qua':''}</button>`).join('')}</div>
      </div>

      <aside class="card">
        ${state.lastSkipResult?`<p role="status">${pending.length?'Đã gửi yêu cầu. Đang chờ máy xác nhận.':'Máy đã xác nhận bỏ qua.'}</p>`:''}
        ${alreadySkipped.length?`<button type="button" class="btn btn-soft" data-reprint-skipped="${alreadySkipped.length}" data-reprint-printer="${esc(p.id)}">Tạo lô in bù (${alreadySkipped.length} mẫu)</button>`:''}
        <h2 class="card-title">Bỏ qua ${selected.length} trong ${totalSlots} mẫu?</h2>
        <p class="small muted">Không thể bỏ qua tất cả mẫu trên bàn in. Nếu toàn bộ bàn in lỗi, hãy dùng chức năng Hủy lô in.</p>

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Tổng số mẫu trên bàn</span><span class="kv-val">${totalSlots} mẫu</span></div>
          <div class="kv-row"><span class="kv-key">Đã bỏ qua trước đó</span><span class="kv-val">${alreadySkipped.length} mẫu</span></div>
          <div class="kv-row"><span class="kv-key">Mẫu vừa chọn bỏ qua</span><span class="kv-val">${selected.length} mẫu</span></div>
          <div class="kv-row"><span class="kv-key">Tiếp tục in</span><span class="kv-val"><strong>${remaining} mẫu</strong></span></div>
          <div class="kv-row"><span class="kv-key">Xác minh ánh xạ firmware</span><span class="kv-val"><span class="pill ${plate.verified?'pill-ok':'pill-warn'}">${plate.verified?'Đã xác minh (.3mf / Klipper)':'Chưa có manifest từ máy'}</span></span></div>
        </div>

        ${selected.length?`<div class="tag-list">
          ${selected.map(id=>{
            const found=items.find(x=>x.id===id)
            return `<span class="pill pill-warn">${esc(found?found.code:id)} · Đã chọn</span>`
          }).join('')}
        </div>`:''}

        <div class="stack-form mt-20">
          <button type="button" class="btn btn-primary btn-block" id="skip-confirm-btn" data-exec-skip="${esc(p.id)}" ${canConfirm?'':'disabled'}>
            Xác nhận bỏ qua ${selected.length} mẫu
          </button>
          <button type="button" class="btn btn-ghost btn-block" data-clear-skip="1" ${selected.length?'':'disabled'}>Bỏ chọn tất cả</button>
        </div>
        <p class="alert-note">Lệnh skipObjects sẽ được kiểm tra quyền, ánh xạ vật thể &amp; ghi nhật ký kiểm toán trên máy chủ.</p>
      </aside>
    </div>
  `
  if(permitted)for(const item of host.querySelectorAll('[data-plate-id]')){
    item.onclick=()=>[...host.querySelectorAll('[data-toggle-skip]')].find(btn=>btn.dataset.toggleSkip===item.dataset.plateId)?.click()
  }
}

/* ============================================================
   PAGES 15–19 & 21–26: COMPLETE PRINTER CONTROL SUITE
   ============================================================ */
function renderPrinterControl(){
  const host=$('view-printer-control')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p){setView('overview');return}
  const tabs=[
    ['temp','Nhiệt độ'],
    ['tuning','Tốc độ & Quạt'],
    ['toolhead','Đầu in'],
    ['filament-meta','Màu & Nhựa'],
    ['filament-change','Thay nhựa'],
    ['sd-files','Thẻ nhớ'],
    ['manual','Thủ công'],
    ['fault-rules','Tự động dừng'],
    ['audit','Nhật ký']
  ]
  const st=statusMeta(p)
  let body=''

  // PAGE 15: NOZZLE & BED TEMPERATURE
  if(state.controlTab==='temp'){
    const d=state.tempDraft
    const curNoz=Math.round(p.targets?.[d.tool]??p.nozzle?.[d.tool]??0)
    const liveNoz=p.nozzle?.[d.tool]!=null?Math.round(p.nozzle[d.tool]):'—'
    const curBed=Math.round(p.bedTarget??p.bed??0)
    const liveBed=p.bed!=null?Math.round(p.bed):'—'
    const nozChanged=d.nozzle!==curNoz
    const bedChanged=d.bed!==curBed
    const toolCount=Math.max(1,(p.nozzle||[]).length,isSnapmakerModel(p.model)||p.model==='Creator 5 Pro'?2:1)
    body=`
      <div class="split-2">
        <div class="card stack-form">
          <div class="card-title">
            <span>Đặt nhiệt độ</span>
            ${toolCount>1?`<div class="preset-row">
              ${Array.from({length:toolCount},(_,i)=>`<button type="button" class="preset-chip ${d.tool===i?'active':''}" data-temp-tool="${i}">Đầu in T${i}</button>`).join('')}
            </div>`:'<span class="pill pill-primary">Đầu in T0</span>'}
          </div>

          <div class="stepper-box">
            <div class="stepper-head">
              <strong>Đầu in T${d.tool}</strong>
              <span class="small muted">Hiện tại: ${liveNoz}°C · Mục tiêu: ${curNoz}°C</span>
            </div>
            <div class="stepper-row">
              <button type="button" class="step-btn" data-temp-delta="nozzle:-5">−5</button>
              <button type="button" class="step-btn" data-temp-delta="nozzle:-1">−</button>
              <input type="number" class="stepper-input" id="ctrl-nozzle" min="0" max="320" value="${d.nozzle}">
              <button type="button" class="step-btn" data-temp-delta="nozzle:1">+</button>
              <button type="button" class="step-btn" data-temp-delta="nozzle:5">+5</button>
            </div>
          </div>

          <div class="stepper-box">
            <div class="stepper-head">
              <strong>Bàn in gia nhiệt</strong>
              <span class="small muted">Hiện tại: ${liveBed}°C · Mục tiêu: ${curBed}°C</span>
            </div>
            <div class="stepper-row">
              <button type="button" class="step-btn" data-temp-delta="bed:-5">−5</button>
              <button type="button" class="step-btn" data-temp-delta="bed:-1">−</button>
              <input type="number" class="stepper-input" id="ctrl-bed" min="0" max="130" value="${d.bed}">
              <button type="button" class="step-btn" data-temp-delta="bed:1">+</button>
              <button type="button" class="step-btn" data-temp-delta="bed:5">+5</button>
            </div>
          </div>

          <div>
            <div class="small muted mb-6">Cài đặt nhanh theo vật liệu:</div>
            <div class="preset-row mt-8">
              <button type="button" class="preset-chip" data-temp-preset="210:60">PLA (210° / 60°)</button>
              <button type="button" class="preset-chip" data-temp-preset="235:75">PETG (235° / 75°)</button>
              <button type="button" class="preset-chip" data-temp-preset="255:100">ABS/ASA (255° / 100°)</button>
              <button type="button" class="preset-chip" data-temp-preset="0:0">Tắt gia nhiệt (0°)</button>
              <button type="button" class="preset-chip" data-temp-reset="1">Khôi phục thông số hiện tại</button>
            </div>
          </div>
        </div>

        <aside class="card">
          <h2 class="card-title">Kiểm tra thay đổi</h2>
          <div class="kv-list">
            <div class="kv-row">
              <span class="kv-key">Đầu in T${d.tool}</span>
              <span class="kv-val">${nozChanged?`${curNoz}°C <span class="diff-arrow">→ ${d.nozzle}°C</span>`:`Giữ nguyên (${d.nozzle}°C)`}</span>
            </div>
            <div class="kv-row">
              <span class="kv-key">Bàn in</span>
              <span class="kv-val">${bedChanged?`${curBed}°C <span class="diff-arrow">→ ${d.bed}°C</span>`:`Giữ nguyên (${d.bed}°C)`}</span>
            </div>
            <div class="kv-row"><span class="kv-key">Giới hạn an toàn</span><span class="kv-val">Đầu phun ≤ 320°C · Bàn ≤ 130°C</span></div>
          </div>
          <div class="stack-form mt-20">
            <button type="button" class="btn btn-primary btn-lg btn-block" data-apply-temp="${esc(p.id)}">Áp dụng nhiệt độ</button>
            <button type="button" class="btn btn-ghost btn-block" data-open-printer="${esc(p.id)}">Hủy</button>
          </div>
        </aside>
      </div>
    `
  }

  // PAGE 16: SPEED, FAN & FLOW
  else if(state.controlTab==='tuning'){
    const d=state.tuningDraft
    const curSpd=Math.round(p.speed??100)
    const curFan=Math.round(p.fan??60)
    const curFlow=Math.round(p.flow??100)
    const changes=[
      d.speed!==curSpd?`Tốc độ: ${curSpd}% → ${d.speed}%`:null,
      d.fan!==curFan?`Quạt: ${curFan}% → ${d.fan}%`:null,
      d.flow!==curFlow?`Lưu lượng: ${curFlow}% → ${d.flow}%`:null
    ].filter(Boolean)
    body=`
      <div class="split-2">
        <div class="card stack-form">
          <div class="card-title">
            <span>Tinh chỉnh khi in</span>
            <button type="button" class="btn btn-ghost btn-sm" data-tuning-reset="1">Đặt lại theo tệp in</button>
          </div>

          <div class="stepper-box">
            <div class="stepper-head"><strong>Tốc độ in</strong><strong>${d.speed}%</strong></div>
            <input type="range" class="stepper-range" data-tuning-range="speed" min="25" max="200" step="5" value="${d.speed}">
            <div class="preset-row">
              <button type="button" class="preset-chip ${d.speed===50?'active':''}" data-tuning-set="speed:50">Yên tĩnh 50%</button>
              <button type="button" class="preset-chip ${d.speed===100?'active':''}" data-tuning-set="speed:100">Tiêu chuẩn 100%</button>
              <button type="button" class="preset-chip ${d.speed===124?'active':''}" data-tuning-set="speed:124">Thể thao 124%</button>
              <button type="button" class="preset-chip ${d.speed===166?'active':''}" data-tuning-set="speed:166">Cực nhanh 166%</button>
            </div>
          </div>

          <div class="stepper-box">
            <div class="stepper-head"><strong>Quạt làm mát mẫu</strong><strong>${d.fan}%</strong></div>
            <input type="range" class="stepper-range" data-tuning-range="fan" min="0" max="100" step="5" value="${d.fan}">
            <div class="preset-row">
              ${[0,30,60,80,100].map(v=>`<button type="button" class="preset-chip ${d.fan===v?'active':''}" data-tuning-set="fan:${v}">${v}%</button>`).join('')}
            </div>
          </div>

          <div class="stepper-box">
            <div class="stepper-head"><strong>Lưu lượng nhựa (Flow)</strong><strong>${d.flow}%</strong></div>
            <input type="range" class="stepper-range" data-tuning-range="flow" min="50" max="150" step="1" value="${d.flow}">
            <div class="preset-row">
              ${[90,95,100,105,110].map(v=>`<button type="button" class="preset-chip ${d.flow===v?'active':''}" data-tuning-set="flow:${v}">${v}%</button>`).join('')}
            </div>
          </div>
        </div>

        <aside class="card">
          <h2 class="card-title">So với cài đặt hiện tại</h2>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Tốc độ in</span><span class="kv-val">${d.speed!==curSpd?`${curSpd}% <span class="diff-arrow">→ ${d.speed}%</span>`:`Giữ nguyên (${d.speed}%)`}</span></div>
            <div class="kv-row"><span class="kv-key">Quạt làm mát</span><span class="kv-val">${d.fan!==curFan?`${curFan}% <span class="diff-arrow">→ ${d.fan}%</span>`:`Giữ nguyên (${d.fan}%)`}</span></div>
            <div class="kv-row"><span class="kv-key">Lưu lượng nhựa</span><span class="kv-val">${d.flow!==curFlow?`${curFlow}% <span class="diff-arrow">→ ${d.flow}%</span>`:`Giữ nguyên (${d.flow}%)`}</span></div>
          </div>
          <div class="stack-form mt-20">
            <button type="button" class="btn btn-primary btn-lg btn-block" data-apply-tuning="${esc(p.id)}">
              Áp dụng ${changes.length||3} thay đổi
            </button>
            <button type="button" class="btn btn-ghost btn-block" data-open-printer="${esc(p.id)}">Quay lại</button>
          </div>
        </aside>
      </div>
    `
  }

  // PAGE 17: SWITCH TOOLHEAD MID-BATCH (REAL FIRMWARE TOOLHEAD DATA)
  else if(state.controlTab==='toolhead'){
    const curToolIdx=Number(String(p.activeTool||'T0').replace(/\D/g,''))||0
    const heads=resolveToolheads(p)
    const target=heads.find(h=>h.idx===state.toolDraft.targetTool)||heads[0]
    const headMaterialText=h=>h.material
      ? `${h.material}${h.subType?' '+h.subType:''}${h.colorName?' · '+h.colorName:(h.colorHex?' · '+h.colorHex:'')}`
      : 'Trống / Chưa đọc từ máy'
    const headNozzleText=h=>h.nozzleMm!=null?`Đầu phun ${h.nozzleMm} mm`:'Chưa rõ cỡ béc'
    const srcTag=h=>h.source==='firmware'?'Đồng bộ từ máy':(h.source==='manual'?'Nhập thủ công':'Chưa nạp')
    body=`
      <div class="split-2">
        <div class="card">
          <div class="card-title">
            <span>Chọn đầu in chuyển đổi</span>
            <span class="pill ${heads.some(h=>h.source==='firmware')?'pill-ok':'pill-neutral'}">${heads.some(h=>h.source==='firmware')?'Đồng bộ trực tiếp từ máy':'Chưa có dữ liệu RFID/khay'}</span>
          </div>
          <div class="toolhead-grid">
            ${heads.map(h=>`<button type="button" class="toolhead-card ${state.toolDraft.targetTool===h.idx?'selected':''}" data-pick-tool="${h.idx}">
              <div class="printer-card-head">
                <span class="toolhead-title">${esc(h.id)}</span>
                <span class="pill ${curToolIdx===h.idx?'pill-ok':'pill-neutral'}">${curToolIdx===h.idx?'Đang dùng':'Dự phòng'}</span>
              </div>
              <div class="small toolhead-meta-row">${h.colorHex?colorDotSvg(h.colorHex):''}<span>${esc(headMaterialText(h))}</span></div>
              <div class="small muted">${esc(headNozzleText(h))} · ${esc(h.temp)} · ${esc(srcTag(h))}</div>
            </button>`).join('')}
          </div>
        </div>

        <aside class="card">
          <h2 class="card-title">Xác nhận đổi đầu in</h2>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Đầu in hiện tại</span><span class="kv-val">T${curToolIdx}</span></div>
            <div class="kv-row"><span class="kv-key">Chuyển sang</span><span class="kv-val"><span class="diff-arrow">${esc(target.id)}</span></span></div>
            <div class="kv-row"><span class="kv-key">Đường kính đầu phun</span><span class="kv-val">${target.nozzleMm!=null?target.nozzleMm+' mm':'Chưa đọc từ máy'}</span></div>
            <div class="kv-row"><span class="kv-key">Vật liệu</span><span class="kv-val">${target.colorHex?colorDotSvg(target.colorHex)+' ':''}${esc(headMaterialText(target))}</span></div>
            <div class="kv-row"><span class="kv-key">Nguồn thông số</span><span class="kv-val">${esc(srcTag(target))}</span></div>
            <div class="kv-row"><span class="kv-key">Điểm chuyển</span><span class="kv-val">Ngay lập tức / sau lớp hiện tại</span></div>
          </div>
          <div class="stack-form mt-20">
            <button type="button" class="btn btn-primary btn-lg btn-block" data-exec-switch-tool="${esc(p.id)}" ${curToolIdx===target.idx?'disabled':''}>
              Yêu cầu đổi sang ${esc(target.id)}
            </button>
            <button type="button" class="btn btn-soft btn-block" data-open-control="filament-meta" data-control-printer="${esc(p.id)}">Cập nhật nhựa &amp; màu từng đầu in</button>
            <button type="button" class="btn btn-ghost btn-block" data-open-printer="${esc(p.id)}">Giữ T${curToolIdx}</button>
          </div>
        </aside>
      </div>
    `
  }

  // PAGE 18: FILAMENT TYPE & COLOR METADATA
  else if(state.controlTab==='filament-meta'){
    const d=state.spoolDraft
    const fwSlots=Array.isArray(p.slots)?p.slots:[]
    const slots=[...new Set([...fwSlots.map(s=>s.id).filter(Boolean),'T0','T1','T2','T3','AMS-1','AMS-2','AMS-3','AMS-4'])]
    body=`
      <div class="split-2">
        <form id="printer-spool-form" class="card stack-form" data-spool-printer="${esc(p.id)}">
          <h2 class="card-title">Màu và loại nhựa đang nạp</h2>
          <div class="field-row-2">
            <div class="field">
              <label for="sp-slot">Đầu in / Khe AMS</label>
              <select id="sp-slot" name="slotId">
                ${slots.map(s=>`<option value="${esc(s)}" ${d.slotId===s?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="sp-material">Loại nhựa</label>
              <select id="sp-material" name="material">
                ${['PLA','PLA+','PETG','ABS','ASA','TPU','PVA','PA-CF','PETG-CF'].map(m=>`<option value="${m}" ${d.material===m?'selected':''}>${m}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label for="sp-profile">Hồ sơ vật liệu</label>
            <input id="sp-profile" name="profile" value="${esc(d.profile)}" placeholder="VD: Basic / Matte / PETG HF">
          </div>

          <div class="field">
            <label>Chọn màu nhanh</label>
            <div class="swatch-grid">
              ${SWATCHES.map(sw=>`<button type="button" class="swatch-btn ${sw.cls} ${d.colorHex.toUpperCase()===sw.hex?'selected':''}" data-pick-swatch="${sw.hex}" data-swatch-name="${esc(sw.name)}" title="${esc(sw.name)}"></button>`).join('')}
            </div>
          </div>

          <div class="field-row-2">
            <div class="field">
              <label for="sp-color-name">Tên màu</label>
              <input id="sp-color-name" name="colorName" value="${esc(d.colorName)}" placeholder="Xanh dương" required>
            </div>
            <div class="field">
              <label for="sp-color-hex">Mã màu (#HEX)</label>
              <input id="sp-color-hex" name="colorHex" class="mono" value="${esc(d.colorHex)}" pattern="#[0-9A-Fa-f]{6}" required>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-open-printer="${esc(p.id)}">Quay lại</button>
            <button type="submit" class="btn btn-primary">Lưu &amp; đồng bộ tới máy</button>
          </div>
        </form>

        <aside class="card stack-form">
          <h2 class="card-title">Đọc trực tiếp từ máy in (${fwSlots.length})</h2>
          ${fwSlots.length?`<div class="kv-list">
            ${fwSlots.map(s=>{
              const h=validHexColor(s.color)
              const mat=s.material?(s.material+(s.subType?' '+s.subType:'')):'Trống'
              return `<div class="kv-row">
                <span class="kv-key"><strong>${esc(s.id)}</strong> · ${h?colorDotSvg(h):''} ${esc(h?colorNameForHex(h):'—')}</span>
                <span class="kv-val">${esc(mat)}${s.nozzle!=null?` · ${s.nozzle} mm`:''}</span>
              </div>`
            }).join('')}
          </div>`:'<p class="muted small">Máy chưa gửi thông tin RFID/khay nhựa. Bạn có thể lưu cấu hình bên trái để đồng bộ.</p>'}

          ${state.printerSpools.length?`<h3 class="section-mini-title mt-12">Đã lưu tùy chỉnh (${state.printerSpools.length})</h3>
          <div class="kv-list">
            ${state.printerSpools.map(s=>`<div class="kv-row">
              <span class="kv-key"><strong>${esc(s.slotId)}</strong> · ${colorDotSvg(s.colorHex)} ${esc(s.colorName)}</span>
              <span class="kv-val">${esc(s.material)} · ${esc(s.profile)}</span>
            </div>`).join('')}
          </div>`:''}
          <div class="mt-12">
            <button type="button" class="btn btn-soft btn-block" data-open-control="filament-change" data-control-printer="${esc(p.id)}">Chuyển sang quy trình Thay nhựa ›</button>
          </div>
        </aside>
      </div>
    `
  }

  // PAGE 19: FILAMENT CHANGE WHILE PAUSED (4 STEPS)
  else if(state.controlTab==='filament-change'){
    const isReadyState=['IDLE','PAUSED'].includes(p.state)
    const steps=[
      {n:1,title:'Rút nhựa cũ',desc:'Gia nhiệt đầu phun và kéo cuộn nhựa cũ ra khỏi cụm đùn.',action:'unload',btn:'Rút nhựa cũ'},
      {n:2,title:'Lắp cuộn nhựa mới',desc:'Đưa đầu sợi nhựa mới vào ống dẫn đến khi chạm bánh răng đùn.',action:null,btn:'Đã lắp cuộn mới'},
      {n:3,title:'Nạp và xả thử',desc:'Đẩy 30mm nhựa qua đầu phun để sạch màu cũ và kiểm tra dòng chảy đều.',action:'purge',btn:'Nạp và xả thử'},
      {n:4,title:'Tiếp tục in',desc:'Xác nhận sạch đầu phun và tiếp tục lô in đang tạm dừng.',action:'continue',btn:'Tiếp tục in'}
    ]
    body=`
      <div class="split-2">
        <div class="card stack-form">
          <div class="card-title">
            <span>Thay nhựa khi tạm dừng</span>
            <span class="pill ${isReadyState?'pill-ok':'pill-warn'}">${isReadyState?'An toàn để thao tác':'Nên tạm dừng trước'}</span>
          </div>
          <div class="field">
            <label for="fc-temp">Nhiệt độ gia nhiệt đầu phun khi thay nhựa (°C)</label>
            <input id="fc-temp" type="number" min="170" max="300" value="${state.filamentTemp}">
          </div>
          <div class="step-list">
            ${steps.map(s=>`<div class="step-card ${state.filamentStep===s.n?'active':(state.filamentStep>s.n?'done':'')}">
              <div class="product-cell">
                <span class="step-num">${state.filamentStep>s.n?'✓':s.n}</span>
                <div><strong>${s.title}</strong><div class="small muted">${s.desc}</div></div>
              </div>
              <button type="button" class="btn ${state.filamentStep===s.n?'btn-primary':'btn-soft'} btn-sm"
                data-filament-step="${s.n}" data-filament-action="${s.action||''}" data-control-printer="${esc(p.id)}">
                ${s.btn}
              </button>
            </div>`).join('')}
          </div>
        </div>

        <aside class="card">
          <h2 class="card-title">Kiểm tra sẵn sàng</h2>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Trạng thái máy</span><span class="kv-val"><span class="pill ${st.cls}">${esc(st.label)}</span></span></div>
            <div class="kv-row"><span class="kv-key">Nhiệt độ đầu phun</span><span class="kv-val">${p.nozzle?.[0]!=null?Math.round(p.nozzle[0])+'°C':'—'}</span></div>
            <div class="kv-row"><span class="kv-key">Bước hiện tại</span><span class="kv-val">Bước ${state.filamentStep} / 4</span></div>
          </div>
          <div class="stack-form mt-20">
            ${p.state==='PRINTING'?`<button type="button" class="btn btn-primary btn-block" data-cmd-confirm="pausePrint" data-cmd-printer="${esc(p.id)}">Tạm dừng máy trước</button>`:''}
            <button type="button" class="btn btn-soft btn-block" data-filament-step="3" data-filament-action="purge" data-control-printer="${esc(p.id)}">Nạp và xả thử</button>
            <button type="button" class="btn btn-ghost btn-block" data-open-printer="${esc(p.id)}">Giữ tạm dừng &amp; Quay lại</button>
          </div>
        </aside>
      </div>
    `
  }

  // PAGES 21, 22, 23: SD CARD FILES -> PREVIEW -> CONFIRM PRINT
  else if(state.controlTab==='sd-files'){
    const sd=state.sdState
    const query=sd.search.trim().toLowerCase()
    const filtered=[...(sd.files||[])]
      .filter(f=>!query||String(f.name).toLowerCase().includes(query))
      .sort((a,b)=>{
        if(a.isDir!==b.isDir)return a.isDir?-1:1
        if(sd.sort==='name')return a.name.localeCompare(b.name)
        if(sd.sort==='size')return (b.size||0)-(a.size||0)
        return String(b.modified||'').localeCompare(String(a.modified||''))
      })
    const sel=sd.selectedFile

    if(sd.step==='confirm'&&sel){
      // PAGE 23: Confirm SD Print
      const isIdle=p.state==='IDLE'
      body=`
        <div class="split-2">
          <div class="card stack-form">
            <h2 class="card-title">Xác nhận in từ thẻ nhớ</h2>
            <div class="checklist-card">
              <div class="check-item"><span>Máy đang ở trạng thái rảnh (IDLE)</span><span class="pill ${isIdle?'pill-ok':'pill-warn'}">${isIdle?'Đạt':esc(st.label)}</span></div>
              <div class="check-item"><span>Tệp in hợp lệ trên thẻ nhớ</span><span class="pill pill-ok mono">${esc(sel.name)}</span></div>
              <div class="check-item"><span>Đầu phun &amp; nhựa phù hợp</span><span class="pill pill-ok">Sẵn sàng</span></div>
            </div>
            <label class="check-row">
              <input type="checkbox" id="sd-bed-checked" ${sd.bedChecked?'checked':''}>
              <span>Tôi đã kiểm tra bàn in trống và sạch hoàn toàn</span>
            </label>
            <label class="check-row">
              <input type="checkbox" id="sd-bed-level" ${sd.bedLevel?'checked':''}>
              <span>Cân bàn tự động trước khi in (Auto Bed Leveling)</span>
            </label>
          </div>

          <aside class="card">
            <h2 class="card-title">Tóm tắt lệnh in</h2>
            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Máy in</span><span class="kv-val">${esc(p.name)}</span></div>
              <div class="kv-row"><span class="kv-key">Tệp nguồn</span><span class="kv-val mono">${esc(sel.path||sel.name)}</span></div>
              <div class="kv-row"><span class="kv-key">Cân bàn tự động</span><span class="kv-val">${sd.bedLevel?'Có':'Không'}</span></div>
            </div>
            <div class="stack-form mt-20">
              <button type="button" class="btn btn-primary btn-lg btn-block" data-exec-sd-print="${esc(p.id)}" ${sd.bedChecked&&isIdle?'':'disabled'}>
                Bắt đầu in từ thẻ
              </button>
              <button type="button" class="btn btn-ghost btn-block" data-sd-step="preview">← Xem lại tệp</button>
            </div>
          </aside>
        </div>
      `
    }else if(sd.step==='preview'&&sel){
      // PAGE 22: SD File Preview
      const sizeMb=sel.size?(sel.size/(1024*1024)).toFixed(2)+' MB':'—'
      body=`
        <div class="split-2">
          <div class="card stack-form">
            <div class="model-preview-box">
              ${printerVisualSvg(p.model)}
              <strong>${esc(sel.name)}</strong>
              <span class="pill pill-primary">${sizeMb} · Lưu trên thẻ nhớ máy in</span>
            </div>
            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Đường dẫn tệp</span><span class="kv-val mono">${esc(sel.path||sel.name)}</span></div>
              <div class="kv-row"><span class="kv-key">Thời gian dự kiến</span><span class="kv-val">${sel.estimateSec?fmtDuration(sel.estimateSec):'Đọc khi bắt đầu in'}</span></div>
              <div class="kv-row"><span class="kv-key">Bỏ qua từng vật thể</span><span class="kv-val">${/\.3mf$/i.test(sel.name)||isSnapmakerModel(p.model)?'Hỗ trợ':'Tùy tệp G-code'}</span></div>
            </div>
          </div>

          <aside class="card">
            <h2 class="card-title">Sẵn sàng kiểm tra bàn in</h2>
            <p class="small muted">Bước tiếp theo sẽ kiểm tra điều kiện an toàn (máy rảnh, bàn in trống và sạch) trước khi gửi lệnh bắt đầu in.</p>
            <div class="stack-form mt-20">
              <button type="button" class="btn btn-primary btn-lg btn-block" data-sd-step="confirm">Kiểm tra trước khi in →</button>
              <button type="button" class="btn btn-ghost btn-block" data-sd-step="list">← Chọn tệp khác</button>
            </div>
          </aside>
        </div>
      `
    }else{
      // PAGE 21: Browse SD Card Files
      body=`
        <div class="card">
          <div class="card-title">
            <span>Tệp trên thẻ nhớ / bộ nhớ máy (${filtered.length})</span>
            <span class="small mono muted">/${esc(sd.dir||'')}</span>
          </div>
          <div class="sd-toolbar">
            ${sd.dir?`<button type="button" class="btn btn-ghost btn-sm" data-sd-up="${esc(p.id)}">↑ Lên một cấp</button>`:''}
            <input type="search" id="sd-search-input" value="${esc(sd.search)}" placeholder="Tìm tên tệp .3mf / .gcode…">
            <select id="sd-sort-select">
              <option value="newest" ${sd.sort==='newest'?'selected':''}>Mới nhất trước</option>
              <option value="name" ${sd.sort==='name'?'selected':''}>Tên A → Z</option>
              <option value="size" ${sd.sort==='size'?'selected':''}>Dung lượng lớn nhất</option>
            </select>
            <button type="button" class="btn btn-soft btn-sm" data-sd-refresh="${esc(p.id)}">${sd.loading?'Đang tải…':'Tải lại danh sách'}</button>
          </div>

          ${sd.error?`<div class="lock-banner mb-12">⚠ ${esc(friendlyCommandError(sd.error))}</div>`:''}

          ${sd.loading?'<p class="muted">Đang đọc danh sách tệp từ máy in qua dotoaicloud02…</p>':(filtered.length?`<div class="stack-form">
            ${filtered.map(f=>`<button type="button" class="sd-file-row" data-sd-pick="${esc(f.path||f.name)}" data-sd-isdir="${f.isDir?'1':'0'}" data-control-printer="${esc(p.id)}">
              <div>
                <strong>${f.isDir?'📁 ':'📄 '}${esc(f.name)}</strong>
                <div class="small muted">${f.isDir?'Thư mục':((f.size?(f.size/(1024*1024)).toFixed(2)+' MB':'—')+(f.modified?' · '+esc(f.modified):''))}</div>
              </div>
              <span class="pill ${f.isDir?'pill-neutral':(/\.(?:3mf|gcode|gx)$/i.test(f.name)?'pill-ok':'pill-warn')}">
                ${f.isDir?'Mở thư mục':(/\.(?:3mf|gcode|gx)$/i.test(f.name)?'Có thể in':'Cần cắt lớp')}
              </span>
            </button>`).join('')}
          </div>`:`<div class="empty-state">
            <h3>Chưa có tệp nào được liệt kê</h3>
            <p class="muted">Nhấn "Tải lại danh sách" để dotoaicloud02 đọc thư mục thẻ nhớ (FTPS :990 / HTTP :8898 / Moonraker :7125).</p>
          </div>`)}
        </div>
      `
    }
  }

  // PAGE 24: MANUAL JOG & UTILITIES
  else if(state.controlTab==='manual'){
    const locked=!['IDLE','PAUSED'].includes(p.state)
    const pos=p.pos||{}
    body=`
      <div class="split-2">
        <div class="card">
          <div class="card-title">
            <span>Di chuyển trục thủ công</span>
            <div class="preset-row">
              ${[0.1,1,10].map(step=>`<button type="button" class="preset-chip ${state.jogStep===step?'active':''}" data-jog-step="${step}">${String(step).replace('.',',')} mm</button>`).join('')}
            </div>
          </div>

          ${locked?`<div class="lock-banner mt-8">🔒 Khóa di chuyển trục khi máy đang ${esc(st.label)}. Chỉ cho phép khi máy rảnh (IDLE) hoặc đang tạm dừng (PAUSED).</div>`:''}

          <div class="jog-layout">
            <div class="jog-dpad">
              <div class="jog-spacer"></div>
              <button type="button" class="jog-btn" data-jog-move="Y:${state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>↑<span>Y+</span></button>
              <div class="jog-spacer"></div>
              <button type="button" class="jog-btn" data-jog-move="X:${-state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>←<span>X−</span></button>
              <button type="button" class="jog-btn home" data-jog-home="ALL" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>⌂<span>Về gốc</span></button>
              <button type="button" class="jog-btn" data-jog-move="X:${state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>→<span>X+</span></button>
              <div class="jog-spacer"></div>
              <button type="button" class="jog-btn" data-jog-move="Y:${-state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>↓<span>Y−</span></button>
              <div class="jog-spacer"></div>
            </div>
            <div class="jog-zcol">
              <button type="button" class="jog-btn" data-jog-move="Z:${state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>▲<span>Z+</span></button>
              <button type="button" class="jog-btn" data-jog-home="Z" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>Z0<span>Gốc Z</span></button>
              <button type="button" class="jog-btn" data-jog-move="Z:${-state.jogStep}" data-control-printer="${esc(p.id)}" ${locked?'disabled':''}>▼<span>Z−</span></button>
            </div>
          </div>

          <div class="pos-strip">
            <div class="pos-pill"><span>Trục X</span><strong class="mono">${pos.x!=null?pos.x.toFixed(1)+' mm':'—'}</strong></div>
            <div class="pos-pill"><span>Trục Y</span><strong class="mono">${pos.y!=null?pos.y.toFixed(1)+' mm':'—'}</strong></div>
            <div class="pos-pill"><span>Trục Z</span><strong class="mono">${pos.z!=null?pos.z.toFixed(2)+' mm':'—'}</strong></div>
          </div>
        </div>

        <aside class="card stack-form">
          <h2 class="card-title">Tiện ích máy in</h2>
          <div class="status-list-row">
            <div><strong>Đèn buồng in</strong><div class="small muted">Trạng thái: ${p.light===true?'Đang bật':(p.light===false?'Đang tắt':'Chưa rõ')}</div></div>
            <div class="page-actions">
              <button type="button" class="btn btn-primary btn-sm" data-set-light="1" data-control-printer="${esc(p.id)}">Bật đèn</button>
              <button type="button" class="btn btn-ghost btn-sm" data-set-light="0" data-control-printer="${esc(p.id)}">Tắt đèn</button>
            </div>
          </div>
          <button type="button" class="btn btn-soft btn-block" data-expand-cam="${esc(p.id)}">Xem camera trực tiếp</button>
          <button type="button" class="btn btn-ghost btn-block" data-exec-bedlevel="${esc(p.id)}" ${p.state!=='IDLE'?'disabled':''}>Cân bàn tự động (Auto Bed Level)</button>
          <button type="button" class="btn btn-ghost btn-block" data-recheck-printer="${esc(p.id)}">Kiểm tra lại trạng thái máy</button>
        </aside>
      </div>
    `
  }

  // PAGE 25: AUTO-PAUSE FAULT REACTION RULES
  else if(state.controlTab==='fault-rules'){
    const r=state.rulesDraft
    const opts=[
      ['AUTO_PAUSE','Tự động tạm dừng máy'],
      ['WARN_CONFIRM','Cảnh báo & yêu cầu xác nhận'],
      ['WARN_ONLY','Chỉ gửi cảnh báo'],
      ['IGNORE','Bỏ qua']
    ]
    const renderSelect=(field,val)=>`<select name="${field}">${opts.map(([k,l])=>`<option value="${k}" ${val===k?'selected':''}>${l}</option>`).join('')}</select>`
    body=`
      <div class="split-2">
        <form id="printer-rules-form" class="card stack-form" data-rules-printer="${esc(p.id)}">
          <h2 class="card-title">Tự động tạm dừng khi có lỗi</h2>
          <div class="rule-row">
            <div><strong>Cảm biến báo hết nhựa</strong><div class="small muted">Phát hiện từ cảm biến filament của máy in</div></div>
            ${renderSelect('filamentRunout',r.filamentRunout)}
          </div>
          <div class="rule-row">
            <div><strong>Camera nghi mẫu bị bong</strong><div class="small muted">Phát hiện bất thường / tắc sợi từ cảnh báo giám sát</div></div>
            ${renderSelect('aiDetachment',r.aiDetachment)}
          </div>
          <div class="rule-row">
            <div><strong>Mất hình camera</strong><div class="small muted">Không nhận được khung hình mới từ dotoaicloud02</div></div>
            ${renderSelect('cameraLost',r.cameraLost)}
          </div>
          <div class="rule-row">
            <div><strong>Mất kết nối máy in</strong><div class="small muted">Máy in không phản hồi nhịp tim LAN quá 45 giây</div></div>
            ${renderSelect('printerOffline',r.printerOffline)}
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-open-printer="${esc(p.id)}">Hủy</button>
            <button type="submit" class="btn btn-primary">Lưu quy tắc</button>
          </div>
        </form>

        <aside class="card stack-form">
          <h2 class="card-title">Cách quy tắc vận hành an toàn</h2>
          <div class="step-list">
            <div class="step-card"><div class="product-cell"><span class="step-num">1</span><div><strong>Phát hiện sự kiện</strong><div class="small muted">Đọc trực tiếp từ telemetry firmware và bộ giám sát lỗi.</div></div></div></div>
            <div class="step-card"><div class="product-cell"><span class="step-num">2</span><div><strong>Đối chiếu quy tắc từng máy</strong><div class="small muted">Mỗi máy in có bộ phản ứng riêng lưu trong PostgreSQL.</div></div></div></div>
            <div class="step-card"><div class="product-cell"><span class="step-num">3</span><div><strong>Ghi nhật ký kiểm toán</strong><div class="small muted">Mọi hành động cảnh báo hay tạm dừng đều lưu dấu vết đầy đủ.</div></div></div></div>
          </div>
        </aside>
      </div>
    `
  }

  // PAGE 26: CONTROL AUDIT LOG
  else{
    const logs=state.printerAudit||[]
    body=`
      <div class="split-2">
        <div class="card">
          <div class="card-title">
            <span>Nhật ký điều khiển (${logs.length})</span>
            <button type="button" class="btn btn-soft btn-sm" data-refresh-audit="${esc(p.id)}">Làm mới</button>
          </div>
          ${logs.length?`<div class="timeline-list">
            ${logs.map(item=>{
              const ok=item.result==='OK'||item.result==='CONFIRMED'
              const warn=item.result==='UNVERIFIED'||item.result==='GATEWAY_OFFLINE'
              const dotCls=ok?'ok':(warn?'warn':'err')
              const pillCls=ok?'pill-ok':(warn?'pill-warn':'pill-danger')
              return `<div class="timeline-item">
                <span class="timeline-dot ${dotCls}"></span>
                <div>
                  <strong>${esc(item.action)}</strong> · <span class="small muted">${esc(item.actor)} (${esc(item.source||'Dashboard')})</span>
                  <div class="small muted">${item.previous?esc(item.previous)+' → '+esc(item.following||item.previous):esc(item.job||'—')} · ${fmtTime(item.at)}</div>
                </div>
                <span class="pill ${pillCls}">${esc(item.result)}</span>
              </div>`
            }).join('')}
          </div>`:'<p class="muted small">Chưa có lệnh điều khiển nào được ghi nhận cho máy in này.</p>'}
        </div>

        <aside class="card stack-form">
          <h2 class="card-title">Kiểm tra trước khi thử lại</h2>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Trạng thái máy in</span><span class="kv-val"><span class="pill ${st.cls}">${esc(st.label)}</span></span></div>
            <div class="kv-row"><span class="kv-key">Cập nhật cuối</span><span class="kv-val">${fmtTime(p.at)}</span></div>
            <div class="kv-row"><span class="kv-key">Điều khiển LAN</span><span class="kv-val">${p.capabilities?.setTemp==='supported'?'Đã kết nối dotoaicloud02':'Chưa kết nối'}</span></div>
          </div>
          <button type="button" class="btn btn-primary btn-block mt-12" data-recheck-printer="${esc(p.id)}">Đọc lại trạng thái máy</button>
        </aside>
      </div>
    `
  }

  host.innerHTML=`
    <button type="button" class="back-link" data-open-printer="${esc(p.id)}">← Quay lại ${esc(p.name)}</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">Điều khiển · ${esc(p.name)}</h1>
        <p class="page-subtitle">${esc(p.model)}${p.job?' · '+esc(p.job):''}${p.lanHost?' · '+esc(p.lanHost):''}</p>
      </div>
      <div class="page-actions">
        <span class="pill ${st.cls}"><span class="pill-dot"></span>${esc(st.label)}</span>
      </div>
    </div>

    <div class="control-nav-pills">
      ${tabs.map(([key,label])=>`<button type="button" class="control-nav-pill ${state.controlTab===key?'active':''}" data-open-control="${key}" data-control-printer="${esc(p.id)}">${label}</button>`).join('')}
    </div>

    ${body}
  `
}

/* ============================================================
   PAGE 5: CAMERA WALL (FLASHFORGE, BAMBU LAB & SNAPMAKER)
   ============================================================ */
function renderCameras(){
  const host=$('view-cameras')
  const cams=state.printers.filter(p=>p.camera)
  const perPage=state.cameraLayout==='grid3'?9:(state.cameraLayout==='grid2'?4:3)
  const totalPages=Math.max(1,Math.ceil(cams.length/perPage))
  if(state.cameraPage>=totalPages)state.cameraPage=0
  const slice=cams.slice(state.cameraPage*perPage,(state.cameraPage+1)*perPage)
  state.renderedCameraKey=state.cameraLayout+'|'+state.cameraPage+'|'+slice.map(p=>p.id).join(',')

  const tileHtml=(p,featured=false)=>{
    const st=statusMeta(p)
    return `<div class="cam-tile ${featured?'featured':''}">
      <img data-cam-stream="${esc(p.id)}" src="${esc(cameraStreamUrl(p.id))}" alt="${esc(p.name)}" hidden>
      <div class="thumb-placeholder">
        ${printerVisualSvg(p.model)}
        <span class="small muted">Đang mở luồng video trực tiếp từ dotoaicloud02…</span>
      </div>
      <div class="cam-overlay-tl">
        <span class="cam-name-badge">${esc(p.name)}</span>
        <span class="pill ${st.cls}" data-cam-status="${esc(p.id)}">${esc(st.label)}</span>
      </div>
      <div class="cam-overlay-bl">
        <span class="cam-time-badge" data-cam-time="${esc(p.id)}">Đang kết nối video…</span>
      </div>
      <div class="cam-overlay-br">
        <button type="button" class="cam-expand-btn" data-open-printer="${esc(p.id)}" title="Điều khiển máy">i</button>
        <button type="button" class="cam-expand-btn" data-expand-cam="${esc(p.id)}" title="Phóng to">⛶</button>
      </div>
    </div>`
  }

  let bodyHtml=''
  if(!slice.length){
    bodyHtml=`<div class="empty-state">
      <h3>Chưa có camera nào được bật</h3>
      <p class="muted">Hệ thống hỗ trợ luồng video trực tiếp cho Flashforge (MJPEG :8080), Bambu Lab (TLS :6000) và Snapmaker (Webcam / Moonraker). Vào mục Máy in → Sửa để bật camera cho từng máy.</p>
      <button type="button" class="btn btn-primary btn-sm" data-nav-view="printers">Mở danh sách Máy in</button>
    </div>`
  }else if(state.cameraLayout==='bento'&&slice.length>=2){
    bodyHtml=`<div class="camera-bento">
      ${tileHtml(slice[0],true)}
      <div class="camera-bento-side">
        ${slice.slice(1).map(p=>tileHtml(p,false)).join('')}
      </div>
    </div>`
  }else{
    const cls=state.cameraLayout==='grid3'?'camera-grid-3':'camera-grid-2'
    bodyHtml=`<div class="${cls}">${slice.map(p=>tileHtml(p,slice.length===1)).join('')}</div>`
  }

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Camera xưởng in</h1>
        <p class="page-subtitle">
          Đang phát trực tiếp ${cams.length} luồng video qua dotoaicloud02 (Flashforge · Bambu Lab · Snapmaker).
        </p>
      </div>
      <div class="page-actions">
        <div class="subtabs">
          <button type="button" class="subtab ${state.cameraLayout==='bento'?'active':''}" data-cam-layout="bento">Nổi bật</button>
          <button type="button" class="subtab ${state.cameraLayout==='grid2'?'active':''}" data-cam-layout="grid2">2×2</button>
          <button type="button" class="subtab ${state.cameraLayout==='grid3'?'active':''}" data-cam-layout="grid3">3×3</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-cam-fullscreen="1">Toàn màn hình</button>
      </div>
    </div>

    ${bodyHtml}

    ${totalPages>1?`<div class="modal-actions mt-16">
      <button type="button" class="btn btn-ghost btn-sm" data-cam-page="${state.cameraPage-1}" ${state.cameraPage===0?'disabled':''}>← Trang trước</button>
      <span class="small muted">Trang ${state.cameraPage+1} / ${totalPages}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-cam-page="${state.cameraPage+1}" ${state.cameraPage>=totalPages-1?'disabled':''}>Trang sau →</button>
    </div>`:''}
  `
  bindStreamImages(host)
}

function openCameraModal(printerId){
  const p=state.printers.find(x=>x.id===printerId)
  if(!p)return
  const dlg=$('entity-dialog')
  const bodyEl=$('entity-dialog-body')
  $('entity-dialog-title').textContent=p.name
  $('entity-dialog-sub').textContent=`${p.model} · Luồng video trực tiếp qua dotoaicloud02`
  bodyEl.innerHTML=`
    <div class="detail-camera">
      <img data-cam-stream="${esc(p.id)}" src="${esc(cameraStreamUrl(p.id))}" alt="${esc(p.name)}" hidden>
      <div class="thumb-placeholder">${printerVisualSvg(p.model)}<span class="small muted">Đang mở luồng video…</span></div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close="entity-dialog">Đóng</button>
      <button type="button" class="btn btn-primary" data-close="entity-dialog" data-open-printer="${esc(p.id)}">Xem chi tiết máy</button>
    </div>
  `
  dlg.showModal()
  bindStreamImages(bodyEl)
}

/* ============================================================
   PAGE 6 & 13: ALERT REVIEW (KIỂM TRA CẢNH BÁO)
   ============================================================ */
function getSelectedAlert(){
  const list=state.alerts.items||[]
  if(!list.length)return null
  return list.find(a=>a.id===state.selectedAlertId)||list.find(a=>a.status==='OPEN')||list[0]
}

function renderAlerts(){
  const host=$('view-alerts')
  const items=state.alerts.items||[]
  const sel=getSelectedAlert()
  const printer=sel?state.printers.find(p=>p.id===sel.printerId):null

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Kiểm tra cảnh báo</h1>
        <p class="page-subtitle">Cảnh báo từ telemetry và AI chỉ mang tính hỗ trợ quan sát — không tự động dừng máy in thật.</p>
      </div>
      <div class="page-actions">
        <span class="pill ${state.alerts.openCount?'pill-warn':'pill-ok'}">${state.alerts.openCount} chưa nhận xử lý</span>
      </div>
    </div>

    ${!items.length?`<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 6 9 17l-5-5"/></svg>
      <h3>Không có cảnh báo nào cần kiểm tra</h3>
      <p class="muted">Tất cả máy in đang hoạt động bình thường hoặc các cảnh báo trước đó đã được xử lý xong.</p>
      <button type="button" class="btn btn-soft" data-nav-view="overview">Về Tổng quan</button>
    </div>`:`<div class="split-2">
      <div class="stack-form">
        ${sel?`<div class="card">
          <div class="detail-camera">
            ${printer?.camera?`<img data-cam-stream="${esc(sel.printerId)}" src="${esc(cameraStreamUrl(sel.printerId))}" alt="${esc(printer?.name||sel.printerId)}" hidden>`:''}
            <div class="thumb-placeholder">
              ${printerVisualSvg(printer?.model||'Creator 5 Pro')}
              <span class="small muted">${printer?.camera?'Đang mở luồng video trực tiếp của máy in…':'Máy không có camera trực tiếp'}</span>
            </div>
            <div class="cam-overlay-tl">
              <span class="cam-name-badge">${esc(printer?.name||sel.printerId)}</span>
            </div>
            <div class="cam-overlay-bl">
              <span class="cam-time-badge" data-cam-time="${esc(sel.printerId)}">Phát hiện lúc ${fmtTime(sel.createdAt)}</span>
            </div>
          </div>
        </div>`:''}

        <div class="card">
          <div class="card-title"><span>Danh sách cảnh báo (${items.length})</span></div>
          <div class="alert-list-card">
            ${items.map(a=>{
              const pr=state.printers.find(x=>x.id===a.printerId)
              const pill=a.status==='OPEN'?{c:'pill-warn',l:'Cần kiểm tra'}:(a.status==='ACKNOWLEDGED'?{c:'pill-primary',l:'Đã nhận xử lý'}:{c:'pill-ok',l:'Đã xử lý'})
              return `<button type="button" class="alert-item ${sel?.id===a.id?'selected':''}" data-select-alert="${esc(a.id)}">
                <div>
                  <strong>${esc(a.title)}</strong>
                  <div class="small muted">${esc(pr?.name||a.printerId)} · ${fmtTime(a.createdAt)}</div>
                </div>
                <span class="pill ${pill.c}">${pill.l}</span>
              </button>`
            }).join('')}
          </div>
        </div>
      </div>

      ${sel?`<aside class="card">
        <div class="card-title">
          <span class="pill ${sel.status==='OPEN'?'pill-warn':(sel.status==='ACKNOWLEDGED'?'pill-primary':'pill-ok')}">
            ${sel.status==='OPEN'?'Cần kiểm tra':(sel.status==='ACKNOWLEDGED'?'Đã nhận xử lý':'Đã xử lý xong')}
          </span>
          <span class="small muted mono">${esc(sel.code)}</span>
        </div>

        <h2>${esc(sel.title)}</h2>
        <p class="muted mt-8">${esc(sel.detail||'Kiểm tra trực tiếp tình trạng bàn in qua camera hoặc tại máy in.')}</p>

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Máy in</span><span class="kv-val">${esc(printer?.name||sel.printerId)}</span></div>
          <div class="kv-row"><span class="kv-key">Chế độ AI</span><span class="kv-val">Chỉ cảnh báo</span></div>
          <div class="kv-row"><span class="kv-key">Trạng thái máy</span><span class="kv-val">${printer?esc(statusMeta(printer).label):'—'}</span></div>
          <div class="kv-row"><span class="kv-key">Người nhận xử lý</span><span class="kv-val">${esc(sel.acknowledgedBy||'Chưa có')}</span></div>
          <div class="kv-row"><span class="kv-key">Thời điểm phát hiện</span><span class="kv-val">${fmtTime(sel.createdAt)}</span></div>
        </div>

        <div class="stack-form mt-20">
          ${sel.status==='OPEN'&&canOperate()?`<button type="button" class="btn btn-primary btn-lg btn-block" data-ack-alert="${esc(sel.id)}">Nhận xử lý</button>`:''}
          ${sel.status==='ACKNOWLEDGED'&&canOperate()?`<button type="button" class="btn btn-primary btn-lg btn-block" data-resolve-alert="${esc(sel.id)}">Đánh dấu đã xử lý xong</button>`:''}
          ${printer?`<button type="button" class="btn btn-soft btn-block" data-open-printer="${esc(printer.id)}">Xem chi tiết máy</button>`:''}
        </div>
        <p class="alert-note">Nhận xử lý không làm máy dừng in.</p>
      </aside>`:''}
    </div>`}
  `
  bindStreamImages(host)
}

/* ============================================================
   PAGE 10: PRINT QUEUE (HÀNG ĐỢI IN)
   ============================================================ */
function renderQueue(){
  const host=$('view-queue')
  const waitingCount=state.queue.filter(q=>['PENDING_CONFIRM','WAITING_PRINTER'].includes(q.status)).length
  const filters=[
    ['ALL','Tất cả'],
    ['PENDING_CONFIRM','Chờ xác nhận'],
    ['WAITING_PRINTER','Chờ máy rảnh'],
    ['LOW_FILAMENT','Thiếu nhựa'],
    ['PRINTING','Đang in'],
    ['COMPLETED','Hoàn tất']
  ]
  const rows=state.queue.filter(q=>{
    if(state.queueFilter==='ALL')return true
    if(state.queueFilter==='LOW_FILAMENT')return q.lowFilament===true
    return q.status===state.queueFilter
  })

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Hàng đợi in</h1>
        <p class="page-subtitle">${waitingCount} lô đang chờ. Hãy kiểm tra bàn in trước khi bắt đầu lô tiếp theo.</p>
      </div>
      <div class="page-actions">
        ${canOperate()?`<button type="button" class="btn btn-primary" data-open-queue-create="1">+ Tạo lô in</button>`:''}
      </div>
    </div>

    <div class="filter-pills">
      ${filters.map(([key,label])=>`<button type="button" class="filter-pill ${state.queueFilter===key?'active':''}" data-queue-filter="${key}">${label}</button>`).join('')}
    </div>

    <div class="card">
      ${rows.length?`<div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Sản phẩm</th><th>Mã lô</th><th>Số lượng</th><th>Máy đích</th><th>Trạng thái</th><th></th></tr>
          </thead>
          <tbody>
            ${rows.map(q=>{
              const pr=state.printers.find(x=>x.id===q.printerId)
              const st=queueStatusBadge(q.displayStatus)
              return `<tr>
                <td>
                  <div class="product-cell">
                    <span class="product-avatar">${esc(q.sku.slice(0,2).toUpperCase())}</span>
                    <div>
                      <strong>${esc(q.productName)}</strong>
                      <div class="small muted">${esc(q.sku)}${q.material?' · '+esc(q.material):''}${q.gramsNeeded?` · ${q.gramsNeeded}g`:''}</div>
                    </div>
                  </div>
                </td>
                <td><strong class="mono">${esc(q.batchCode)}</strong></td>
                <td>${q.quantity} mẫu</td>
                <td>${pr?esc(pr.name):'<span class="muted">Chưa gán máy</span>'}</td>
                <td>
                  <span class="pill ${st.cls}"><span class="pill-dot"></span>${esc(st.label)}</span>
                  ${q.lowFilament?`<div class="small muted">Thiếu ~${q.shortageGrams}g</div>`:''}
                </td>
                <td><button type="button" class="chevron-btn" data-open-queue-item="${esc(q.id)}" aria-label="Chi tiết lô ${esc(q.batchCode)}">›</button></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
      </div>`:`<div class="empty-state">
        <h3>Chưa có lô in nào phù hợp</h3>
        <p class="muted">Tạo lô in mới trực tiếp tại đây hoặc chuyển từ Kho mẫu sang Hàng đợi.</p>
        ${canOperate()?`<button type="button" class="btn btn-primary" data-open-queue-create="1">+ Tạo lô in</button>`:''}
      </div>`}
    </div>
  `
}

function openCreateQueueModal(prefill={}){
  const spools=state.production?.spools||[]
  $('entity-dialog-title').textContent='Tạo lô in mới'
  $('entity-dialog-sub').textContent='Đưa lô sản xuất vào hàng đợi và tự động kiểm tra tồn kho nhựa.'
  $('entity-dialog-body').innerHTML=`
    <form id="queue-create-form" class="stack-form">
      ${state.models.length?`<div class="field">
        <label for="qc-model">Chọn từ Kho mẫu (tùy chọn)</label>
        <select id="qc-model" name="modelId">
          <option value="">— Tự nhập thủ công —</option>
          ${state.models.map(m=>`<option value="${esc(m.id)}" ${prefill.modelId===m.id?'selected':''}>${esc(m.name)} (${esc(m.sku)} · ${m.partsPerPlate} mẫu/bàn)</option>`).join('')}
        </select>
      </div>`:''}
      <div class="field-row-2">
        <div class="field">
          <label for="qc-name">Tên sản phẩm</label>
          <input id="qc-name" name="productName" value="${esc(prefill.productName||'')}" placeholder="VD: Bọc chân bàn 28mm" required>
        </div>
        <div class="field">
          <label for="qc-sku">Mã SKU</label>
          <input id="qc-sku" name="sku" value="${esc(prefill.sku||'')}" placeholder="BC-28MM" required>
        </div>
      </div>
      <div class="field-row-3">
        <div class="field">
          <label for="qc-code">Mã lô (để trống tự tạo)</label>
          <input id="qc-code" name="batchCode" placeholder="BC-025">
        </div>
        <div class="field">
          <label for="qc-qty">Số lượng mẫu</label>
          <input id="qc-qty" name="quantity" type="number" min="1" max="10000" value="${prefill.quantity||12}" required>
        </div>
        <div class="field">
          <label for="qc-grams">Nhựa ước tính (g)</label>
          <input id="qc-grams" name="gramsNeeded" type="number" min="0" value="${prefill.gramsNeeded||160}">
        </div>
      </div>
      <div class="field-row-2">
        <div class="field">
          <label for="qc-printer">Máy đích</label>
          <select id="qc-printer" name="printerId">
            <option value="">— Chọn sau —</option>
            ${state.printers.map(p=>`<option value="${esc(p.id)}" ${prefill.printerId===p.id?'selected':''}>${esc(p.name)} (${esc(p.model)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="qc-material">Chất liệu nhựa</label>
          <input id="qc-material" name="material" value="${esc(prefill.material||'PETG Đen')}" placeholder="PETG Đen">
        </div>
      </div>
      ${spools.length?`<div class="field">
        <label for="qc-spool">Gán cuộn nhựa kiểm tra tồn kho (tùy chọn)</label>
        <select id="qc-spool" name="spoolSku">
          <option value="">— Tự khớp theo chất liệu —</option>
          ${spools.map(s=>`<option value="${esc(s.sku)}">${esc(s.sku)} · ${esc(s.material)} (còn ${s.remaining_g}g)</option>`).join('')}
        </select>
      </div>`:''}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-close="entity-dialog">Hủy</button>
        <button type="submit" class="btn btn-primary">Thêm vào hàng đợi</button>
      </div>
    </form>
  `
  $('entity-dialog').showModal()
}

function openQueueDetailModal(id){
  const q=state.queue.find(x=>x.id===id)
  if(!q)return
  const st=queueStatusBadge(q.displayStatus)
  $('entity-dialog-title').textContent=`Lô ${q.batchCode} · ${q.productName}`
  $('entity-dialog-sub').textContent=`SKU ${q.sku} · ${q.quantity} mẫu · ${q.material||'Chưa ghi chất liệu'}`
  $('entity-dialog-body').innerHTML=`
    <form id="queue-update-form" class="stack-form" data-queue-id="${esc(q.id)}">
      <div class="kv-list">
        <div class="kv-row"><span class="kv-key">Trạng thái hiện tại</span><span class="kv-val"><span class="pill ${st.cls}">${esc(st.label)}</span></span></div>
        <div class="kv-row"><span class="kv-key">Nhựa ước tính</span><span class="kv-val">${q.gramsNeeded}g ${q.availableGrams!=null?`(Kho còn ${q.availableGrams}g)`:''}</span></div>
      </div>
      <div class="field-row-2">
        <div class="field">
          <label for="qu-status">Chuyển trạng thái lô</label>
          <select id="qu-status" name="status" ${canOperate()?'':'disabled'}>
            <option value="PENDING_CONFIRM" ${q.status==='PENDING_CONFIRM'?'selected':''}>Chờ xác nhận</option>
            <option value="WAITING_PRINTER" ${q.status==='WAITING_PRINTER'?'selected':''}>Chờ máy rảnh</option>
            <option value="PRINTING" ${q.status==='PRINTING'?'selected':''}>Đang in</option>
            <option value="COMPLETED" ${q.status==='COMPLETED'?'selected':''}>Hoàn tất</option>
            <option value="STOCKED" ${q.status==='STOCKED'?'selected':''}>Đã nhập kho</option>
            <option value="CANCELLED" ${q.status==='CANCELLED'?'selected':''}>Đã hủy</option>
          </select>
        </div>
        <div class="field">
          <label for="qu-printer">Máy đích</label>
          <select id="qu-printer" name="printerId" ${canOperate()?'':'disabled'}>
            <option value="">— Chưa gán —</option>
            ${state.printers.map(p=>`<option value="${esc(p.id)}" ${q.printerId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <label class="check-row">
        <input type="checkbox" name="bedChecked" ${q.bedChecked?'checked':''} ${canOperate()?'':'disabled'}>
        <span>Đã kiểm tra sạch bàn in trước khi in lô này</span>
      </label>
      <div class="modal-actions">
        ${canOperate()?`<button type="button" class="btn btn-soft-danger" data-delete-queue="${esc(q.id)}">Xóa lô</button>`:''}
        <button type="button" class="btn btn-soft" data-send-to-qc="${esc(q.id)}">Kiểm hàng &amp; nhập kho</button>
        ${canOperate()?`<button type="submit" class="btn btn-primary">Lưu trạng thái</button>`:''}
      </div>
    </form>
  `
  $('entity-dialog').showModal()
}

/* ============================================================
   PAGE 9: MODELS LIBRARY & PREPARE PRINT FILE (KHO MẪU)
   ============================================================ */
const filePicker=()=>`<div class="field">
  <label for="model-upload">Tệp nguồn hoặc bản in đã cắt · dự án 3MF tối đa 96 MiB, tệp khác 32 MiB</label>
  <input type="file" id="model-upload" accept=".stl,.3mf,.gcode">
  <p class="field-hint">G-code và 3MF đã cắt dùng máy đích, loại nhựa, béc và chiều cao lớp trong biểu mẫu. Chỉ nhập tệp đã kiểm tra từ nguồn tin cậy.</p>
</div>`

const fileError=e=>({
  DESKTOP_REQUIRED:'Dự án lớn cần mở bằng OrcaSlicer Desktop.',
  EXPORT_CHANGED:'Tệp vừa thay đổi. Đọc lại thư mục và kiểm tra bản mới.',
  INVALID_FILE_NAME:'Đổi tên tệp ngắn hơn và chỉ dùng chữ, số, khoảng trắng, dấu chấm, gạch nối hoặc gạch dưới.',
  FILE_UNAVAILABLE:'Không tìm thấy tệp. Đọc lại thư mục.',
  SOURCE_REQUIRED:'Hãy chọn STL hoặc 3MF nguồn chưa cắt lớp.',
  INVALID_SKU:'SKU chỉ dùng chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.',
  LARGE:'Giới hạn dự án 3MF là 96 MiB, STL và tệp in là 32 MiB.',
  HTTP_413:'Giới hạn dự án 3MF là 96 MiB, STL và tệp in là 32 MiB.',
  ORCA_OFFLINE:'Chưa kết nối được OrcaSlicer.',
  WORKER_BUSY:'OrcaSlicer đang bận hoặc thiếu bộ nhớ.',
  COMMAND_BUSY:'Đang chuyển tệp khác. Vui lòng chờ tác vụ đó hoàn tất.',
  UPLOAD_BUSY:'Kho mẫu đang nhận tệp khác. Vui lòng thử lại.',
  TRANSFER_FAILED:'Không thể xác nhận kết quả chuyển tệp.',
  LEVEL_FAILED:'Không thể xác nhận cân bàn.',
  INVALID_MAPPING:'Không ánh xạ được đầu in với khay đã chọn.',
  PRINT_REJECTED:'Máy từ chối lệnh in.',
  SLICE_FAILED:'OrcaSlicer không cắt được tệp. Kiểm tra hình học và preset.',
  SLICE_TIMEOUT:'Cắt lớp quá thời gian cho phép. Thử một tệp nhỏ hơn hoặc một bàn đã tách riêng.',
  SLICE_EMPTY_PLATE:'OrcaSlicer không tìm thấy chi tiết nằm trọn trong vùng in của preset này.',
  PREVIEW_BUSY:'Đang tải một tệp khác. Hãy chọn lại tệp sau giây lát.',
  PREVIEW_LIMIT:'Tệp vượt giới hạn của khung nhìn.',
  PREVIEW_FORMAT:'Không đọc được hình học hoặc đường đùn của tệp này.',
  INVALID_PROFILE:'Kiểm tra cấu hình máy, loại nhựa (ví dụ PLA) và đầu phun.',
  INCOMPATIBLE_PROFILE:'Thông số tệp khác cấu hình máy, nhựa, béc hoặc chiều cao lớp.',
  INCOMPATIBLE_FILAMENT:'Khay nhựa đã thay đổi hoặc không khớp tệp in.',
  INVALID_GCODE:'Không tìm thấy G-code in hợp lệ.',
  NO_GCODE:'OrcaSlicer chưa tạo đường in. Kiểm tra mẫu có nằm trên bàn in không.',
  MULTI_PLATE:'Hãy xuất từng bàn thành một tệp riêng.',
  MULTI_TOOL:'Chỉ hỗ trợ một đầu in trong mỗi tệp.',
  BAMBU_3MF_REQUIRED:'Bambu Lab cần gói .gcode.3mf có G-code bàn 1.',
  INVALID_3MF:'Tệp 3MF thiếu mô hình hoặc G-code bàn 1.',
  INVALID_STL:'Tệp STL không hợp lệ.',
  INVALID_FILE_SIZE:'Tệp rỗng hoặc quá lớn. Dự án 3MF tối đa 96 MiB, STL và tệp in tối đa 32 MiB.',
  FILE_EXISTS:'Tệp này đã có trong kho.',
  DENIED:'Tài khoản thiếu quyền tải tệp, in hoặc cân bàn.',
  BAD_STATE:'Máy không còn rảnh hoặc đang báo lỗi.',
  GATEWAY_OFFLINE:'Gateway đang ngoại tuyến.',
  BED_CLEAR_PENDING:'Máy đã in xong. Lấy mẫu và xác nhận bàn trống trên máy.',
  WRONG_TARGET:'Tệp in không được cấu hình cho máy này.',
  UNVERIFIED:'Gateway chưa xác minh tính năng này trên máy.',
  GATEWAY_TIMEOUT:'Hết thời gian chờ phản hồi.'
})[e.message]||e.message

async function attachFile(modelId,file,values){
  if(!file.size||file.size>(/\.3mf$/i.test(file.name)?100663296:33554432))throw Error('INVALID_FILE_SIZE')
  const q=new URLSearchParams({modelId,name:file.name})
  const fields={model:values.targetModel,material:values.material,nozzle:values.nozzleMm,layer:values.layerMm,
    title:values.title,sku:values.sku,sourceOnly:values.sourceOnly?'1':undefined,
    printOnly:values.printOnly?'1':undefined,targetPrinterId:values.targetPrinterId}
  for(const [key,value] of Object.entries(fields))if(value!=null&&value!=='')q.set(key,value)
  const r=await fetch('/api/models/files?'+q,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})
  if(r.status===401)showLogin()
  if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'HTTP_'+r.status)
  return r.json()
}

async function waitForJob(action,input){
  const {id}=await api('/api/models/'+action,input)
  for(let i=0;i<300;i++){
    await new Promise(resolve=>setTimeout(resolve,1000))
    const job=await api('/api/models/job?id='+id)
    if(job.status==='done')return job.file
    if(job.status==='failed')throw Error(job.error)
  }
  throw Error('GATEWAY_TIMEOUT')
}

function downloadModelFile(file){
  const query=new URLSearchParams({modelId:file.modelId,id:file.id})
  return '/api/models/download?'+query
}

function modelFilesLink(id){
  return '/?view=models&model='+encodeURIComponent(id)
}

async function openImportModel(){
  const dialog=$('entity-dialog')
  const host=$('entity-dialog-body')
  $('entity-dialog-title').textContent='Import tệp vào Kho mẫu'
  $('entity-dialog-sub').textContent='STL, 3MF hoặc G-code · Dự án 3MF tối đa 96 MiB · Tệp khác 32 MiB'
  host.innerHTML=`<form id="import-model-form" class="stack-form">
    <div class="field"><label for="import-file">Tệp</label>
      <input id="import-file" class="file-upload" name="file" type="file" accept=".stl,.3mf,.gcode" required></div>
    <div class="field"><label for="import-model">Lưu vào</label>
      <select id="import-model" name="modelId"><option value="">Mẫu mới</option></select></div>
    <div class="field-row-2" id="import-new-model">
      <div class="field"><label for="import-title">Tên mẫu</label><input id="import-title" name="title" maxlength="120" placeholder="Tên tệp nếu để trống"></div>
      <div class="field"><label for="import-sku">SKU</label><input id="import-sku" name="sku" maxlength="80" placeholder="Tự tạo nếu để trống"></div>
    </div>
    <fieldset id="import-print-settings" class="import-settings stack-form">
      <legend>Thông số nếu tệp đã cắt</legend>
      <div class="field"><label for="import-target">Model máy</label>
        <select id="import-target" name="targetModel">${modelOptionsHtml('Creator 5 Pro')}</select></div>
      <div class="field-row-3">
        <div class="field"><label for="import-material">Nhựa</label><input id="import-material" name="material" value="PLA" maxlength="32"></div>
        <div class="field"><label for="import-nozzle">Đầu phun (mm)</label><select id="import-nozzle" name="nozzleMm"><option>0.4</option><option>0.6</option></select></div>
        <div class="field"><label for="import-layer">Chiều cao lớp (mm)</label><input id="import-layer" name="layerMm" type="number" min="0.08" max="0.36" step="0.001" value="0.2" required></div>
      </div>
    </fieldset>
    <p id="import-feedback" class="form-feedback" role="status"></p>
    <button type="submit" class="btn btn-primary">Import tệp</button>
  </form>`
  const form=$('import-model-form')
  const feedback=$('import-feedback')
  const modelSelect=$('import-model')
  const submit=form.querySelector('button[type=submit]')
  const fileInput=$('import-file')
  let models=state.models
  const populateModels=()=>{
    const selected=modelSelect.value
    modelSelect.innerHTML='<option value="">Mẫu mới</option>'+models.map(m=>`<option value="${esc(m.id)}">${esc(m.name)} · ${esc(m.sku)}</option>`).join('')
    if(models.some(m=>m.id===selected))modelSelect.value=selected
  }
  populateModels()
  dialog.showModal()
  void api('/api/models').then(rows=>{
    if(!form.isConnected||!dialog.open)return
    models=rows
    populateModels()
  }).catch(()=>{})
  modelSelect.onchange=()=>{
    const selected=models.find(m=>m.id===modelSelect.value)
    $('import-new-model').hidden=!!selected
    if(!selected)return
    form.elements.targetModel.value=selected.targetModel
    form.elements.material.value=selected.material
    form.elements.nozzleMm.value=selected.nozzleMm
    form.elements.layerMm.value=selected.layerMm
  }
  fileInput.onchange=()=>{
    const source=/\.stl$/i.test(fileInput.files[0]?.name||'')
    $('import-print-settings').hidden=source
    $('import-print-settings').disabled=source
  }
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const {modelId,...values}=Object.fromEntries(new FormData(form))
    const file=fileInput.files[0]
    if(!file||submit.disabled)return
    submit.disabled=true
    feedback.className='form-feedback'
    feedback.textContent='Đang nhập tệp…'
    try{
      const imported=await attachFile(modelId,file,values)
      const saved=imported.file||imported
      if(imported.model)state.models=[imported.model,...state.models]
      if(!dialog.open||!form.isConnected){
        toast('Đã nhập '+saved.name+' vào Kho mẫu.','ok')
        return
      }
      fileInput.value=''
      feedback.className='form-feedback ok'
      feedback.textContent='Đã nhập '+saved.name+'. '
      const link=document.createElement('a')
      link.className='text-link'
      link.href=saved.kind==='source'?orcaModelLink(saved.modelId,saved.id):modelFilesLink(saved.modelId)
      link.textContent=saved.kind==='source'?'Mở trong OrcaSlicer':'Xem bản đã cắt'
      feedback.append(link)
      if(state.view==='models'&&!state.editingModelId)renderModels()
    }catch(err){
      feedback.className='form-feedback error'
      feedback.textContent=fileError(err)
    }finally{submit.disabled=false}
  }
}

function orcaModelLink(modelId,fileId){
  const query=new URLSearchParams({model:modelId})
  if(fileId)query.set('file',fileId)
  return '/OrcaSlicer?'+query
}

function renderOrca(){
  const host=$('view-orca')
  if(host.childElementCount)return
  if(!canOperate()){
    host.innerHTML='<div class="empty-state"><h1>OrcaSlicer</h1><p>Cần quyền vận hành để nhập và cắt lớp tệp.</p></div>'
    return
  }
  const initial=new URLSearchParams(location.search)
  host.innerHTML=`<div class="orca-workspace">
    <header class="orca-header">
      <div class="orca-heading"><span class="orca-mark" aria-hidden="true">◈</span><h1>OrcaSlicer</h1></div>
      <div class="orca-modes" role="tablist" aria-label="Chế độ bàn in">
        <button type="button" id="orca-prepare" role="tab" aria-selected="true" aria-controls="orca-stage">Chuẩn bị</button>
        <button type="button" id="orca-preview" role="tab" aria-selected="false" aria-controls="orca-stage" disabled>Xem lớp in</button>
      </div>
      <div class="orca-actions">
        <button class="btn btn-primary" type="button" id="orca-desktop">OrcaSlicer Desktop</button>
        <button class="btn btn-soft" type="button" id="orca-printers">Máy in</button>
        <a class="btn btn-soft" href="/?view=models">Kho mẫu</a>
        <button class="btn btn-primary" type="submit" form="orca-form" id="orca-slice" disabled>Cắt lớp</button>
      </div>
    </header>
    <div class="orca-workbench">
      <form id="orca-form" class="orca-sidebar">
        <section class="orca-group">
          <h2>Tệp nguồn</h2>
          <div class="field">
            <label for="orca-method">Nguồn tệp</label>
            <select id="orca-method" name="method"><option value="local">Máy tính</option><option value="library">Kho mẫu</option></select>
          </div>
          <div class="orca-drop" id="orca-drop">
            <label for="orca-file"><strong>Chọn hoặc kéo tệp vào đây</strong><span>STL, 3MF · Dự án 3MF tối đa 96 MiB · Tệp khác 32 MiB</span></label>
            <input type="file" id="orca-file" class="file-upload" name="file" accept=".stl,.3mf">
          </div>
          <div class="orca-group" id="orca-library" hidden>
            <div class="field"><label for="orca-model">Mẫu</label><select id="orca-model"><option value="">Chọn mẫu</option></select></div>
            <div class="field"><label for="orca-source">Tệp trong mẫu</label><select id="orca-source"></select></div>
          </div>
        </section>
        <section class="orca-group">
          <h2>Máy in và vật liệu</h2>
          <div class="field"><label for="orca-printer">Dòng máy</label><select id="orca-printer"></select></div>
          <div class="field"><label for="orca-profile">Preset đã duyệt</label><select id="orca-profile" required></select></div>
          <dl class="orca-facts" id="orca-preset-info"></dl>
          <div class="orca-geometry" id="orca-geometry-field" hidden>
            <label><input type="checkbox" id="orca-geometry"> Chỉ lấy hình học 3MF</label>
            <p class="field-hint">Dùng preset đã chọn và sắp lại mẫu trên bàn 1. Bỏ cấu hình và màu sơn trong tệp.</p>
          </div>
          <span class="field-hint" id="orca-worker" role="status"></span>
          <button class="btn btn-soft orca-refresh" type="button" id="orca-refresh">Làm mới preset</button>
        </section>
      </form>
      <div class="orca-main">
        <section class="orca-stage" id="orca-stage" role="tabpanel" aria-labelledby="orca-prepare" tabindex="0">
          <canvas id="orca-canvas" aria-label="Khung nhìn 3D bàn in"></canvas>
          <div class="orca-stage-head"><strong id="orca-filename">Bàn in</strong><span id="orca-bed"></span><span id="orca-detail"></span></div>
          <div class="orca-stage-state" id="orca-stage-state" role="status">Chọn STL hoặc 3MF để xem mô hình.</div>
          <div class="orca-camera" role="group" aria-label="Điều khiển khung nhìn">
            <button type="button" id="orca-iso">3D</button>
            <button type="button" id="orca-top">Nhìn từ trên</button>
            <button type="button" id="orca-zoom-out" aria-label="Thu nhỏ">−</button>
            <button type="button" id="orca-zoom-in" aria-label="Phóng to">+</button>
          </div>
          <span class="orca-gesture">Kéo để xoay · Cuộn để thu, phóng</span>
        </section>
        <div class="orca-layer" id="orca-layer-control" hidden>
          <label for="orca-layer">Lớp in</label>
          <input type="range" id="orca-layer" min="1" max="1" value="1">
          <output id="orca-layer-count" for="orca-layer"></output>
        </div>
        <section class="orca-inspector" aria-label="Kết quả cắt lớp">
          <p id="orca-message" class="form-feedback" role="status"></p>
          <div id="orca-result" class="orca-result" hidden></div>
        </section>
      </div>
    </div>
  </div>`

  const form=$('orca-form'),button=$('orca-slice'),refresh=$('orca-refresh')
  const method=$('orca-method'),drop=$('orca-drop'),input=$('orca-file')
  const model=$('orca-model'),source=$('orca-source'),preset=$('orca-profile'),printer=$('orca-printer')
  const result=$('orca-result'),message=$('orca-message'),worker=$('orca-worker')
  const stage=$('orca-stage'),stageState=$('orca-stage-state'),prepare=$('orca-prepare'),preview=$('orca-preview')
  const layer=$('orca-layer'),layerCount=$('orca-layer-count'),layerControl=$('orca-layer-control')
  const geometryOnly=$('orca-geometry'),geometryField=$('orca-geometry-field')
  let imported=null,busy=false,libraryFiles=new Map(),profiles=[],toolpath=null,mode='prepare'
  let viewport,sourceLoad,resultLoad,sourceInfo='',resultInfo='',readyFile=null
  try{viewport=createViewport($('orca-canvas'))}catch{}
  for(const [id,action] of Object.entries({
    'orca-iso':()=>viewport.view(false),'orca-top':()=>viewport.view(true),
    'orca-zoom-out':()=>viewport.zoomBy(0.8),'orca-zoom-in':()=>viewport.zoomBy(1.25)
  })){
    $(id).disabled=!viewport
    $(id).onclick=action
  }
  const updateStage=()=>{
    stageState.textContent=!viewport?'Trình duyệt chưa hỗ trợ khung nhìn WebGL 2.':mode==='preview'?resultInfo:sourceInfo
    stageState.hidden=!stageState.textContent
  }
  const updateLayer=()=>{
    if(!toolpath)return
    const z=toolpath.layers[Number(layer.value)-1].z
    layerCount.textContent=layer.value+' / '+layer.max+' · Z '+z.toFixed(2)+' mm'
    viewport?.setLayer(Number(layer.value)-1)
  }
  const updateBed=()=>{
    const profile=mode==='preview'&&readyFile?readyFile.settings:null
    const active=profile
      ?profiles.find(p=>p.id===profile.profile)||profiles.find(p=>p.model===profile.model)
      :profiles.find(p=>p.id===preset.value)
    const bed=profile?.bed||active?.bed
    viewport?.setBed(bed)
    $('orca-bed').textContent=bed?(bed[2]-bed[0])+' × '+(bed[3]-bed[1])+' mm':''
  }
  const switchMode=next=>{
    if(next==='preview'&&preview.disabled)return
    mode=next
    prepare.setAttribute('aria-selected',String(mode==='prepare'))
    preview.setAttribute('aria-selected',String(mode==='preview'))
    prepare.tabIndex=mode==='prepare'?0:-1
    preview.tabIndex=mode==='preview'?0:-1
    stage.setAttribute('aria-labelledby',mode==='preview'?preview.id:prepare.id)
    $('orca-detail').hidden=mode==='preview'
    layerControl.hidden=mode!=='preview'||!toolpath||!viewport
    viewport?.setMode(mode)
    updateBed()
    updateStage()
  }
  prepare.onclick=()=>switchMode('prepare')
  preview.onclick=()=>switchMode('preview')
  prepare.parentElement.onkeydown=ev=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return
    ev.preventDefault()
    const target=ev.key==='Home'||(ev.key!=='End'&&mode==='preview')?prepare:preview
    if(!target.disabled){target.click();target.focus()}
  }
  layer.oninput=updateLayer
  switchMode('prepare')
  const previewBytes=async(file,signal)=>{
    const query=new URLSearchParams({modelId:file.modelId,id:file.id,kind:file.kind})
    const res=await fetch('/api/models/preview?'+query,{signal})
    if(res.status===401)showLogin()
    if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'PREVIEW_FORMAT')
    return res.arrayBuffer()
  }
  const showSource=async file=>{
    sourceLoad?.abort()
    const request=sourceLoad=new AbortController()
    geometryOnly.checked=false
    geometryField.hidden=!/\.3mf$/i.test(file?.name||'')
    viewport?.setModel(null)
    $('orca-detail').textContent=''
    $('orca-filename').textContent=file?.name||'Bàn in'
    sourceInfo=file?'Đang đọc hình học…':'Chọn STL hoặc 3MF để xem mô hình.'
    updateStage()
    if(!file)return
    try{
      if((file.size||file.bytes)>33554432)throw Error('DESKTOP_REQUIRED')
      const bytes=file instanceof File?await file.arrayBuffer():await previewBytes(file,request.signal)
      if(request.signal.aborted)return
      const geometry=await readGeometry(bytes,file.name.split('.').at(-1).toLowerCase(),request.signal)
      if(request.signal.aborted)return
      viewport?.setModel(geometry)
      $('orca-detail').textContent=geometry.points?.length?'Khung nhìn rút gọn của mô hình lưới dày':''
      sourceInfo=''
    }catch(err){
      if(request.signal.aborted)return
      sourceInfo=fileError(err)
    }finally{
      if(!request.signal.aborted)updateStage()
    }
  }
  const clearResult=()=>{
    resultLoad?.abort()
    preview.disabled=true
    toolpath=null
    readyFile=null
    viewport?.setToolpath(null)
    result.hidden=true
    result.replaceChildren()
    switchMode('prepare')
  }
  const showResult=file=>{
    const profile=file.settings
    clearResult()
    readyFile=file
    result.hidden=false
    result.innerHTML=`<div><strong>${esc(file.name)}</strong>
      <p class="muted">${esc(profile.brand+' · '+profile.model+' · '+profile.material)} · ${(file.bytes/1048576).toFixed(2)} MiB</p>
      <p class="muted" id="orca-toolpath-info"></p></div>
      <div class="page-actions">
        <a class="btn btn-primary" href="${downloadModelFile(file)}" download>Tải G-code</a>
        <a class="btn btn-soft" href="${modelFilesLink(file.modelId)}">Xem trong Kho mẫu</a>
      </div>`
    const request=resultLoad=new AbortController()
    preview.disabled=false
    resultInfo='Đang dựng đường đùn…'
    switchMode('preview')
    void previewBytes(file,request.signal).then(bytes=>{
      if(request.signal.aborted)return
      toolpath=readToolpath(bytes)
      viewport?.setToolpath(toolpath)
      layer.max=String(toolpath.layers.length)
      layer.value=layer.max
      updateLayer()
      resultInfo=''
      const stats=[toolpath.layers.length+' lớp',toolpath.time,toolpath.grams>0?toolpath.grams+' g':''].filter(Boolean)
      if(toolpath.partial)stats.push('Khung nhìn đã đạt giới hạn số đoạn')
      $('orca-toolpath-info').textContent=stats.join(' · ')
    }).catch(err=>{
      if(!request.signal.aborted)resultInfo=fileError(err)
    }).finally(()=>{
      if(!request.signal.aborted)switchMode(mode)
    })
  }
  const updateButton=()=>{
    const hasSource=method.value==='local'?!!input.files.length:libraryFiles.get(source.value)?.kind==='source'
    button.disabled=busy||!preset.value||!hasSource
  }
  const updatePreset=()=>{
    const active=profiles.find(p=>p.id===preset.value)
    updateBed()
    $('orca-preset-info').innerHTML=active?`<div><dt>Nhựa</dt><dd>${esc(active.material)}</dd></div><div><dt>Đầu phun</dt><dd>${active.nozzle} mm</dd></div><div><dt>Chiều cao lớp</dt><dd>${active.layer} mm</dd></div>`:''
    updateButton()
  }
  const selectPrinter=(selected='')=>{
    const matching=profiles.filter(p=>p.model===printer.value)
    preset.replaceChildren(new Option(matching.length?'Chọn preset':'Chọn dòng máy',''))
    for(const p of matching)preset.add(new Option(p.material+' · '+p.nozzle+' mm · lớp '+p.layer+' mm',p.id))
    preset.value=matching.some(p=>p.id===selected)?selected:matching.length===1?matching[0].id:''
    updatePreset()
  }
  const refreshPreset=async()=>{
    const selected=preset.value
    const selectedPrinter=printer.value
    refresh.disabled=true
    worker.textContent='Đang kết nối OrcaSlicer…'
    try{
      const data=await api('/api/models/profiles')
      profiles=data.profiles
      const machines=[...new Set(profiles.map(p=>p.model))]
      printer.replaceChildren(new Option('Chọn dòng máy',''))
      for(const name of machines)printer.add(new Option(name,name))
      printer.value=machines.includes(selectedPrinter)?selectedPrinter:machines.length===1?machines[0]:''
      selectPrinter(selected)
      worker.textContent=profiles.length?'Worker sẵn sàng · Cắt bàn 1':data.online?'Máy chủ chưa có preset đã duyệt.':'Máy chủ OrcaSlicer chưa sẵn sàng.'
    }catch(err){worker.textContent=fileError(err)}
    finally{
      refresh.disabled=false
      updateButton()
    }
  }
  const loadSources=async(selected='')=>{
    const id=model.value
    libraryFiles=new Map()
    source.onchange()
    source.replaceChildren(new Option(id?'Đang lấy tệp…':'Chọn mẫu',''))
    updateButton()
    if(!id)return
    try{
      const {files}=await api('/api/models/files?'+new URLSearchParams({modelId:id,profiles:'0'}))
      if(model.value!==id)return
      libraryFiles=new Map(files.map(file=>[file.id,file]))
      source.replaceChildren(new Option(files.length?'Chọn tệp':'Mẫu chưa có tệp',''))
      for(const file of files)source.add(new Option(file.name+(file.kind==='ready'?' · Đã cắt':''),file.id))
      if(libraryFiles.has(selected))source.value=selected
      else if(files.length===1)source.value=files[0].id
      if(method.value==='library')source.onchange()
    }catch(err){message.textContent=fileError(err)}
    finally{updateButton()}
  }
  const showMethod=()=>{
    const local=method.value==='local'
    drop.hidden=!local
    $('orca-library').hidden=local
    if(local)input.onchange()
    else source.onchange()
  }
  method.onchange=showMethod
  model.onchange=()=>void loadSources()
  source.onchange=()=>{
    const selected=libraryFiles.get(source.value)
    clearResult()
    message.textContent=''
    if(selected?.kind==='ready'){
      void showSource(null)
      $('orca-filename').textContent=selected.name
      showResult(selected)
    }else void showSource(selected)
    updatePreset()
  }
  preset.onchange=updatePreset
  printer.onchange=()=>selectPrinter()
  input.onchange=()=>{
    clearResult()
    message.textContent=''
    void showSource(input.files[0])
    updatePreset()
  }
  input.addEventListener('change',()=>{imported=null})
  drop.ondragover=ev=>{
    ev.preventDefault()
    if(!busy)drop.classList.add('is-dragging')
  }
  drop.ondragleave=()=>drop.classList.remove('is-dragging')
  drop.ondrop=ev=>{
    ev.preventDefault()
    drop.classList.remove('is-dragging')
    if(busy||!ev.dataTransfer.files.length)return
    const transfer=new DataTransfer()
    transfer.items.add(ev.dataTransfer.files[0])
    input.files=transfer.files
    input.dispatchEvent(new Event('change'))
  }
  $('orca-refresh').onclick=refreshPreset
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(button.disabled)return
    const local=method.value==='local'
    const selectPreset=preset.value
    const onlyGeometry=!geometryField.hidden&&geometryOnly.checked
    busy=true
    clearResult()
    for(const element of form.elements)element.disabled=true
    message.className='form-feedback'
    try{
      let target={modelId:model.value,id:source.value}
      if(local){
        if(!imported){
          message.textContent='Đang nhập tệp nguồn vào Kho mẫu…'
          const saved=await attachFile('',input.files[0],{sourceOnly:true})
          imported={modelId:saved.file.modelId,id:saved.file.id}
          model.add(new Option(saved.model.name,saved.model.id))
        }
        target=imported
      }
      message.textContent='OrcaSlicer đang cắt lớp…'
      const file=await waitForJob('slice',{...target,profile:selectPreset,geometryOnly:onlyGeometry})
      message.className='form-feedback ok'
      message.textContent='Đã cắt lớp và lưu bản in.'
      showResult(file)
    }catch(err){
      message.className='form-feedback error'
      message.textContent=fileError(err)+(!onlyGeometry&&!geometryField.hidden&&['SLICE_FAILED','SLICE_EMPTY_PLATE','NO_GCODE','INCOMPATIBLE_PROFILE','MULTI_TOOL'].includes(err.message)
        ?' Nếu tệp mang cấu hình từ slicer khác, có thể thử “Chỉ lấy hình học 3MF”.':'')
    }finally{
      for(const element of form.elements)element.disabled=false
      busy=false
      updateButton()
    }
  }

  const openPrinters=()=>openPrinterFiles()
  $('orca-printers').onclick=openPrinters
  const launchDesktop=attachDesktop(host,api,async()=>{
    if(method.value==='library'){
      if(libraryFiles.get(source.value)?.kind!=='source')throw Error('NO_SOURCE')
      return {modelId:model.value,id:source.value}
    }
    if(!input.files.length)return {}
    if(!imported){
      const saved=await attachFile('',input.files[0],{sourceOnly:true})
      imported={modelId:saved.file.modelId,id:saved.file.id}
      model.add(new Option(saved.model.name,saved.model.id))
    }
    return imported
  },{attachFile,fileError,modelOptionsHtml,modelFilesLink,openPrinters,print:async file=>{
    try{state.printers=await api('/api/printers');openLibraryPrint(file)}
    catch(err){toast(fileError(err),'error')}
  }})
  const automatic=initial.get('quick')!=='1'
  if(automatic&&!initial.get('file'))void launchDesktop({})
  const disposeOnReset=new MutationObserver(()=>{
    if(stage.isConnected)return
    disposeOnReset.disconnect()
    sourceLoad?.abort()
    resultLoad?.abort()
    viewport?.dispose()
  })
  disposeOnReset.observe(host,{childList:true})

  if(initial.get('model'))method.value='library'
  showMethod()
  void refreshPreset()
  void api('/api/models').then(rows=>{
    if(!stage.isConnected)return
    const selected=model.value||initial.get('model')
    for(const m of rows)model.add(new Option(m.name+' · '+m.sku,m.id))
    if([...model.options].some(opt=>opt.value===selected)){
      model.value=selected
      const fileId=initial.get('file')
      void loadSources(fileId||'').then(()=>{
        if(automatic&&fileId&&libraryFiles.get(fileId)?.kind==='source'&&stage.isConnected)void launchDesktop({id:fileId,modelId:selected})
      })
    }
  }).catch(err=>{message.textContent=fileError(err)})
}

async function loadModelFiles(modelId){
  const panel=$('model-files')
  if(!panel)return
  try{
    const {files,profiles,online}=await api('/api/models/files?modelId='+encodeURIComponent(modelId))
    if(!panel.isConnected)return
    const sources=files.filter(f=>f.kind==='source')
    const ready=files.filter(f=>f.kind==='ready')
    const summary=s=>esc(s.model+' · '+s.material+' · béc '+s.nozzle+' mm · lớp '+s.layer+' mm'+(s.plateIndex?' · bàn '+s.plateIndex:''))
    const row=f=>`<div class="file-row">
      <div><strong>${esc(f.name)}</strong>
        <div class="small muted">${(f.bytes/1048576).toFixed(2)} MiB · ${f.kind==='ready'?summary(f.settings):'Tệp nguồn'}</div>
      </div>
      <div class="file-buttons">
        ${f.kind==='ready'?`<button type="button" class="btn btn-primary btn-sm" data-print="${f.id}">Chọn máy &amp; in</button>`:''}
        ${f.kind==='ready'?`<a class="btn btn-soft btn-sm" href="${downloadModelFile(f)}" download>Tải tệp</a>`:''}
        <a class="btn btn-soft btn-sm" href="${orcaModelLink(modelId,f.id)}">Mở trong OrcaSlicer</a>
        <button type="button" class="btn btn-soft-danger btn-sm" data-remove="${f.id}">Xóa tệp</button>
      </div></div>`
    panel.innerHTML=`<div class="card stack-form">
      <h2 class="card-title">Tệp của mẫu <span class="pill pill-neutral">${files.length} tệp</span></h2>
      ${filePicker()}
      <button type="button" class="btn btn-soft" data-attach="1">Thêm tệp vào mẫu</button>
      ${sources.map(row).join('')}
      <h3>OrcaSlicer</h3>
      ${profiles.length?`<div class="field"><label for="slice-source">Tệp nguồn · bàn 1</label>
        <select id="slice-source">${sources.map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="slice-profile">Preset đã duyệt</label>
        <select id="slice-profile">${profiles.map(p=>`<option value="${esc(p.id)}">${summary(p)} · ${esc(p.id)}</option>`).join('')}</select></div>
        <p class="small muted">Cắt bàn 1 với số chi tiết của tệp gốc. Thông số cắt lấy từ preset.</p>
        <button type="button" class="btn btn-primary" data-orca="1" ${sources.length?'':'disabled'}>Cắt lớp bằng OrcaSlicer</button>`:
        `<p class="small muted">${online?'Chưa có preset được duyệt.':'OrcaSlicer chưa kết nối.'} Vẫn có thể thêm bản đã cắt.</p>`}
      <button type="button" class="btn btn-ghost btn-sm" data-refresh="1">Làm mới</button>
    </div><div class="card stack-form">
      <h2 class="card-title">Bản đã cắt <span class="pill pill-primary">${ready.length} bản</span></h2>
      ${['Bambu Lab','Flashforge','Snapmaker'].map(brand=>{
        const group=ready.filter(f=>f.settings.brand===brand)
        return `<section><h3>${brand}</h3>${group.map(row).join('')||'<p class="small muted">Chưa có bản in</p>'}</section>`
      }).join('')}
    </div>`
    panel.onclick=async ev=>{
      const btn=ev.target.closest('button')
      if(!btn||btn.disabled)return
      const d=btn.dataset
      if(d.print)return openLibraryPrint(ready.find(f=>f.id===d.print))
      if(d.remove&&!confirm('Xóa tệp này khỏi mẫu?'))return
      const file=$('model-upload').files[0]
      if(d.attach&&!file)return toast('Hãy chọn tệp.','error')
      const label=btn.textContent
      btn.disabled=true
      try{
        if(d.attach){
          btn.textContent='Đang tải lên…'
          await attachFile(modelId,file,readModelForm())
          toast('Đã thêm tệp vào mẫu.','ok')
        }
        if(d.remove)await api('/api/models/remove-file',{id:d.remove,modelId})
        if(d.orca){
          btn.textContent='OrcaSlicer đang cắt lớp…'
          await waitForJob('slice',{modelId,id:$('slice-source').value,profile:$('slice-profile').value})
          toast('Đã lưu bản in từ OrcaSlicer.','ok')
        }
        if(panel.isConnected)await loadModelFiles(modelId)
      }catch(e){toast(fileError(e),'error')}
      finally{btn.disabled=false;btn.textContent=label}
    }
  }catch(e){panel.textContent='Không thể tải tệp của mẫu. '+fileError(e)}
}

function availableForLibraryPrint(p){
  return p.state==='IDLE'&&!p.stale&&!p.awaitingClear&&!p.errors?.length&&!p.warnings?.length&&!p.notices?.length&&
    p.capabilities?.startPrint==='supported'&&p.capabilities?.uploadFile==='supported'
}

function libraryPrintSlots(printer,s){
  return (printer?.slots||[]).filter(t=>t.loaded&&t.material.trim().toUpperCase()===s.material&&t.nozzle===s.nozzle&&
    (s.packaged?(isBambuModel(s.model)?s.tool===0&&/^(T0|AMS[1-4]?-[1-4])$/.test(t.id):/^[1-4]$/.test(t.id)&&!!t.color):t.tool===s.tool))
}

function openPrinterFiles(preferredId){
  if(!canOperate())return
  const dialog=$('entity-dialog'),host=$('entity-dialog-body')
  $('entity-dialog-title').textContent='Máy in DoToPrintFarm'
  $('entity-dialog-sub').textContent='Chọn máy để xem và nhập tệp đã cắt.'
  host.innerHTML=`<div class="stack-form" id="printer-files-panel">
    <label class="field">Máy in<select id="printer-file-target"></select></label>
    <p role="status" id="printer-file-status"></p>
    <form class="stack-form" id="printer-file-import">
      <label class="field">Tệp đã cắt<input type="file" class="file-upload" name="file" accept=".gcode,.3mf" required></label>
      <label class="field">Dùng cho<select name="scope">
        <option value="printer">Chỉ máy đang chọn</option>
        <option value="model">Các máy cùng model</option>
      </select></label>
      <div class="field-row-3">
        <label class="field">Nhựa<input name="material" value="PLA" maxlength="32" required></label>
        <label class="field">Đầu phun (mm)<select name="nozzleMm"><option>0.4</option><option>0.6</option></select></label>
        <label class="field">Chiều cao lớp (mm)<input name="layerMm" type="number" min="0.08" max="0.36" step="0.001" value="0.2" required></label>
      </div>
      <button type="submit" class="btn btn-primary">Import tệp in</button>
      <p role="status" class="form-feedback" id="printer-file-result"></p>
    </form>
    <h3>Tệp in tương thích</h3>
    <label class="field">Tìm theo tên tệp<input id="printer-file-search" type="search" maxlength="120"></label>
    <div class="stack-form" id="printer-file-list"></div>
  </div>`
  const panel=$('printer-files-panel'),target=$('printer-file-target'),form=$('printer-file-import')
  const list=$('printer-file-list'),note=$('printer-file-status'),feedback=$('printer-file-result'),search=$('printer-file-search')
  const current=()=>state.printers.find(p=>p.id===target.value)
  const isOpen=()=>dialog.open&&panel.isConnected
  let files=[],generation=0,loading=false,searchTimer,inventoryKey
  function updateStatus(){
    const p=current()
    note.textContent=p?statusMeta(p).label+(p.awaitingClear?' · Xác nhận bàn trống trên máy để in lô mới.':''):'Chưa có máy in trong phạm vi tài khoản.'
    form.hidden=!p
    for(const button of list.querySelectorAll('[data-print-file]')){
      const file=files.find(f=>f.id===button.dataset.printFile)
      button.disabled=!p||!file||!availableForLibraryPrint(p)||!libraryPrintSlots(p,file.settings).length
      button.title=button.disabled?'Cần máy rảnh, đủ quyền, tính năng in qua LAN đã xác minh và khay nhựa khớp tệp.':''
    }
  }
  async function loadFiles(){
    const version=++generation,id=target.value
    files=[]
    list.textContent=id?'Đang tải tệp in…':''
    updateStatus()
    if(!id)return
    try{
      const next=await api('/api/models/print-files?'+new URLSearchParams({printerId:id,search:search.value.trim()}))
      if(version!==generation||!isOpen())return
      files=next
      list.innerHTML=files.map(file=>`<div class="file-row">
        <div><strong>${esc(file.name)}</strong>
          <div class="small muted">${esc(file.settings.material)} · béc ${esc(file.settings.nozzle)} mm · ${file.settings.targetPrinterId?'Riêng máy':'Dùng chung model'}</div></div>
        <button type="button" class="btn btn-primary btn-sm" data-print-file="${esc(file.id)}">In trên máy này</button>
      </div>`).join('')||'<p class="small muted">Chưa có tệp phù hợp.</p>'
      updateStatus()
    }catch(err){
      if(version===generation&&isOpen())list.textContent='Chưa tải được tệp in. '+fileError(err)
    }
  }
  function refreshPrinters(){
    const key=JSON.stringify(state.printers.map(({id,name,model})=>[id,name,model]))
    if(key===inventoryKey)return updateStatus()
    inventoryKey=key
    const previous=target.value||preferredId
    const previousModel=target.selectedOptions[0]?.dataset.model
    target.replaceChildren(new Option('Chọn máy in',''))
    for(const p of state.printers){
      const option=new Option(p.name+' · '+p.model,p.id)
      option.dataset.model=p.model
      target.add(option)
    }
    if(previous&&state.printers.some(p=>p.id===previous))target.value=previous
    if(target.value!==previous||previousModel!==current()?.model||!files.length)void loadFiles()
    else updateStatus()
  }
  target.onchange=()=>void loadFiles()
  search.oninput=()=>{
    clearTimeout(searchTimer)
    searchTimer=setTimeout(()=>{if(isOpen())void loadFiles()},250)
  }
  list.onclick=event=>{
    const button=event.target.closest('[data-print-file]')
    if(!button||button.disabled)return
    const file=files.find(f=>f.id===button.dataset.printFile)
    const p=current()
    if(file&&p&&availableForLibraryPrint(p))openLibraryPrint(file,p.id)
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    const p=current()
    if(!p||loading)return
    const {file,scope,...values}=Object.fromEntries(new FormData(form))
    if(!file?.size)return
    loading=true
    target.disabled=true
    const button=form.querySelector('button[type=submit]')
    button.disabled=true
    feedback.textContent='Đang nhập tệp…'
    try{
      const {file:saved,model}=await attachFile('',file,{...values,targetModel:p.model,printOnly:true,targetPrinterId:scope==='printer'?p.id:undefined})
      if(model)state.models=[model,...state.models]
      if(!isOpen())return
      form.elements.file.value=''
      search.value=''
      feedback.textContent='Đã lưu '+saved.name+'.'
      await loadFiles()
    }catch(err){
      if(isOpen())feedback.textContent=fileError(err)
    }finally{
      loading=false
      target.disabled=false
      button.disabled=false
    }
  }
  if(!dialog.open)dialog.showModal()
  refreshPrinters()
  void api('/api/printers').then(rows=>{if(isOpen()){state.printers=rows;refreshPrinters()}}).catch(()=>{})
  const timer=setInterval(()=>{if(isOpen())refreshPrinters();else clearInterval(timer)},1500)
}

function openLibraryPrint(file,printerId){
  const s=file.settings
  const dlg=$('entity-dialog')
  const bodyEl=$('entity-dialog-body')
  $('entity-dialog-title').textContent='In từ Kho mẫu'
  $('entity-dialog-sub').textContent=file.name+' · '+s.model+' · '+s.material+' · '+s.nozzle+' mm'+(s.plateIndex?' · bàn '+s.plateIndex:'')
  const targets=state.printers.filter(p=>p.model===s.model&&(!printerId||p.id===printerId)&&
    (!s.targetPrinterId||p.id===s.targetPrinterId)&&availableForLibraryPrint(p))
  bodyEl.innerHTML=`<form id="library-print" class="stack-form">
    <div class="field"><label for="library-target">Máy in đang rảnh</label>
    <select id="library-target" required>${targets.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="library-slot">Khay nhựa phù hợp</label><select id="library-slot" required></select></div>
    <p id="library-warning" class="small muted" role="status"></p>
    <label class="check-row"><input type="checkbox" name="level">Tự động cân bàn trước khi in</label>
    ${isSnapmakerModel(s.model)?'':`<label class="check-row"><input type="checkbox" name="flow">Tự hiệu chỉnh lưu lượng</label>
    <label class="check-row"><input type="checkbox" name="timelapse">Quay tua nhanh</label>`}
    <label class="check-row"><input type="checkbox" name="checkedBed" required>Tôi đã kiểm tra G-code, đúng máy, đúng nhựa và bàn in trống.</label>
    <button type="submit" class="btn btn-primary">Gửi tệp và in</button>
  </form>`
  const form=$('library-print'),target=$('library-target'),slot=$('library-slot'),submit=form.querySelector('button')
  target.onchange=()=>{
    const p=targets.find(x=>x.id===target.value)
    const slots=libraryPrintSlots(p,s)
    slot.innerHTML=slots.map(t=>`<option value="${esc(t.id)}">${esc(t.id+' · '+t.material+' '+(t.color||''))}</option>`).join('')
    form.elements.level.disabled=p?.capabilities?.bedLevel!=='supported'
    form.elements.level.checked=!form.elements.level.disabled
    form.elements.checkedBed.checked=false
    submit.disabled=!slots.length
    $('library-warning').textContent=!p?'Chưa có máy đúng model đang rảnh và đã xác minh tải tệp.':!slots.length?'Máy chưa báo khay nhựa và béc phù hợp.':s.packaged?'':'G-code giữ nguyên đầu T'+s.tool+'.'
  }
  target.onchange()
  slot.onchange=()=>{form.elements.checkedBed.checked=false}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(submit.disabled)return
    submit.disabled=true
    submit.textContent='Đang chuyển tệp…'
    const fields=form.elements
    const input={modelId:file.modelId,id:file.id,printerId:target.value,slotId:slot.value,bedChecked:fields.checkedBed.checked,
      bedLevel:fields.level.checked,flow:!!fields.flow?.checked,timelapse:!!fields.timelapse?.checked}
    for(const el of form.elements)el.disabled=true
    try{
      await waitForJob('print',input)
      if(form.isConnected)dlg.close()
      toast('Đã gửi lệnh. Theo dõi trạng thái trên máy in.','ok')
    }catch(e){
      submit.textContent='Chưa xác nhận lệnh in'
      const message=fileError(e)+' Kiểm tra máy trước khi gửi lại.'
      if(form.isConnected)$('library-warning').textContent=message
      toast(message,'error')
    }
  }
  if(!dlg.open)dlg.showModal()
}

function getEditingModel(){
  if(state.modelDraft)return state.modelDraft
  if(state.editingModelId==='__new__'){
    return {id:'',sku:'',name:'',version:1,fileName:'mau_moi.3mf',targetModel:'Creator 5 Pro',material:'PLA',nozzleMm:0.4,layerMm:0.2,partsPerPlate:1,gramsEstimate:0,printMinutes:60,splitObjects:true,notes:''}
  }
  return state.models.find(m=>m.id===state.editingModelId)||null
}

function renderModels(){
  const host=$('view-models')
  const editing=getEditingModel()
  if(editing){
    const sl=state.sliceResult
    host.innerHTML=`
      <button type="button" class="back-link" data-close-model-editor="1">← Quay lại Kho mẫu</button>
      <div class="page-head">
        <div>
          <h1 class="page-title">Chuẩn bị tệp in</h1>
          <p class="page-subtitle">Lưu tệp gốc để cắt bằng OrcaSlicer hoặc thêm bản đã cắt theo hãng máy in.</p>
        </div>
      </div>

      <div class="split-2-right-wide">
        <div class="card stack-form">
          <div class="model-preview-box">
            <svg viewBox="0 0 180 120" width="160" fill="none" aria-hidden="true">
              <path d="M90 14L162 46L90 78L18 46L90 14Z" fill="#5B3DF5" opacity="0.16" stroke="#5B3DF5" stroke-width="2"/>
              <rect x="66" y="34" width="18" height="18" rx="4" fill="#5B3DF5"/>
              <rect x="92" y="34" width="18" height="18" rx="4" fill="#7D64FA"/>
              <rect x="66" y="56" width="18" height="18" rx="4" fill="#7D64FA"/>
              <rect x="92" y="56" width="18" height="18" rx="4" fill="#A996FF"/>
              <path d="M18 62L90 94L162 62" stroke="#5B3DF5" stroke-width="2" stroke-dasharray="4 4" opacity="0.45"/>
            </svg>
            <strong>${esc(editing.fileName)}</strong>
            <span class="pill pill-primary">${editing.partsPerPlate} mẫu trên bàn in · ${editing.nozzleMm} mm</span>
          </div>

          ${sl?`<div class="kv-list">
            <div class="kv-row"><span class="kv-key">Kiểm tra quy tắc cắt lớp</span><span class="kv-val"><span class="pill pill-ok">Đạt chuẩn</span></span></div>
            <div class="kv-row"><span class="kv-key">Thời gian in ước tính</span><span class="kv-val">${fmtDuration(sl.estimatedMinutes*60)}</span></div>
            <div class="kv-row"><span class="kv-key">Nhựa ước tính</span><span class="kv-val">${sl.estimatedGrams} g</span></div>
            <div class="kv-row"><span class="kv-key">Số lớp ước tính</span><span class="kv-val">${sl.estimatedLayers} lớp</span></div>
            <div class="kv-row"><span class="kv-key">Bỏ qua từng mẫu</span><span class="kv-val">${sl.splitObjects?`Hỗ trợ (${sl.objectLabels.length} vùng)`:'Chưa bật'}</span></div>
          </div>`:'<p class="small muted">Ước tính theo thông số mẫu. Lưu mẫu để quản lý tệp và cắt lớp bằng OrcaSlicer.</p>'}
        </div>

        <form id="model-editor-form" class="card stack-form" data-model-id="${esc(editing.id||'')}">
          <h2 class="card-title">Cấu hình mẫu &amp; thông số in</h2>
          ${!editing.id&&canOperate()?filePicker():''}
          <div class="field-row-2">
            <div class="field">
              <label for="mf-name">Tên sản phẩm</label>
              <input id="mf-name" name="name" value="${esc(editing.name)}" placeholder="VD: Bọc chân bàn 28mm" required>
            </div>
            <div class="field">
              <label for="mf-sku">Mã SKU</label>
              <input id="mf-sku" name="sku" value="${esc(editing.sku)}" placeholder="BC-28MM" required>
            </div>
          </div>

          <div class="field-row-2">
            <div class="field">
              <label for="mf-file">Tên tệp tham chiếu</label>
              <input id="mf-file" name="fileName" value="${esc(editing.fileName)}" placeholder="boc_chan_28mm.3mf" required>
            </div>
            <div class="field">
              <label for="mf-target">Máy đích</label>
              <select id="mf-target" name="targetModel">
                ${modelOptionsHtml(editing.targetModel)}
              </select>
            </div>
          </div>

          <div class="field-row-3">
            <div class="field">
              <label for="mf-material">Loại nhựa</label>
              <input id="mf-material" name="material" value="${esc(editing.material)}" placeholder="PETG" required>
            </div>
            <div class="field">
              <label for="mf-nozzle">Đầu phun (mm)</label>
              <select id="mf-nozzle" name="nozzleMm">
                <option value="0.4" ${Number(editing.nozzleMm)===0.4?'selected':''}>0.4 mm</option>
                <option value="0.6" ${Number(editing.nozzleMm)===0.6?'selected':''}>0.6 mm</option>
              </select>
            </div>
            <div class="field">
              <label for="mf-layer">Chiều cao lớp</label>
              <select id="mf-layer" name="layerMm">
                ${[0.12,0.16,0.2,0.24,0.28].map(v=>`<option value="${v}" ${Math.abs(Number(editing.layerMm)-v)<0.01?'selected':''}>${v.toFixed(2)} mm</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field-row-3">
            <div class="field">
              <label for="mf-parts">Số mẫu trên bàn in</label>
              <input id="mf-parts" name="partsPerPlate" type="number" min="1" max="500" value="${editing.partsPerPlate}" required>
            </div>
            <div class="field">
              <label for="mf-grams">Khối lượng dự kiến (g)</label>
              <input id="mf-grams" name="gramsEstimate" type="number" min="0" value="${editing.gramsEstimate}">
            </div>
            <div class="field">
              <label for="mf-mins">Thời gian (phút)</label>
              <input id="mf-mins" name="printMinutes" type="number" min="1" value="${editing.printMinutes}">
            </div>
          </div>

          <label class="check-row">
            <input type="checkbox" id="mf-split" name="splitObjects" ${editing.splitObjects?'checked':''}>
            <span>Tách riêng ${editing.partsPerPlate} mẫu để có thể bỏ qua từng mẫu khi in lỗi</span>
          </label>

          <div class="modal-actions">
            ${editing.id&&canOperate()?`<button type="button" class="btn btn-soft-danger" data-delete-model="${esc(editing.id)}">Xóa mẫu</button>`:''}
            ${canOperate()?`<button type="button" class="btn btn-ghost" data-slice-preview="1">Ước tính</button>
            <button type="submit" class="btn btn-soft">Lưu kho mẫu</button>
            <button type="button" class="btn btn-primary" data-model-to-queue="1">Đưa vào hàng đợi</button>`:''}
          </div>
        </form>
      </div>
      ${editing.id&&canOperate()?'<div class="library-files" id="model-files">Đang tải tệp…</div>':''}
    `
    if(editing.id&&canOperate())void loadModelFiles(editing.id)
    return
  }

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Kho mẫu 3D</h1>
        <p class="page-subtitle">Cắt STL và 3MF bằng OrcaSlicer hoặc in từ G-code đã lưu theo hãng.</p>
      </div>
      <div class="page-actions">
        ${canOperate()?`<a class="btn btn-soft" href="/OrcaSlicer">OrcaSlicer</a>
        <button type="button" class="btn btn-ghost" data-new-model="1">Tạo mẫu</button>
        <button type="button" class="btn btn-primary" data-import-model="1">Import tệp</button>`:''}
      </div>
    </div>

    ${state.models.length?`<div class="model-grid">
      ${state.models.map(m=>`<article class="model-card">
        <div class="printer-card-head">
          <div>
            <h3>${esc(m.name)}</h3>
            <div class="small muted">${esc(m.sku)} · v${m.version}</div>
          </div>
          <span class="pill pill-primary">${m.partsPerPlate} mẫu/bàn</span>
        </div>
        <div class="small mono muted">${esc(m.fileName)}</div>
        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Máy đích</span><span class="kv-val">${esc(m.targetModel)}</span></div>
          <div class="kv-row"><span class="kv-key">Nhựa &amp; đầu phun</span><span class="kv-val">${esc(m.material)} · ${m.nozzleMm}mm</span></div>
          <div class="kv-row"><span class="kv-key">Lớp / Ước tính</span><span class="kv-val">${m.layerMm}mm · ${m.gramsEstimate}g · ${fmtDuration(m.printMinutes*60)}</span></div>
        </div>
        <div class="modal-actions mt-8">
          <button type="button" class="btn btn-soft btn-sm" data-open-model="${esc(m.id)}">Tệp, cắt lớp &amp; in</button>
          ${canOperate()?`<button type="button" class="btn btn-primary btn-sm" data-quick-queue-model="${esc(m.id)}">Đưa vào hàng đợi</button>`:''}
        </div>
      </article>`).join('')}
    </div>`:`<div class="empty-state">
      <h3>Kho mẫu đang trống</h3>
      <p class="muted">Lưu sẵn cấu hình tệp .3mf/.stl, loại nhựa và số mẫu trên bàn in để tạo lô sản xuất nhanh.</p>

    </div>`}
  `
}

function readModelForm(){
  const form=$('model-editor-form')
  if(!form)return null
  return {
    id:form.dataset.modelId||undefined,
    fileBytes:form.dataset.modelId?getEditingModel()?.fileBytes:$('model-upload')?.files[0]?.size,
    version:getEditingModel()?.version,notes:getEditingModel()?.notes,
    name:form.querySelector('#mf-name').value.trim(),
    sku:form.querySelector('#mf-sku').value.trim(),
    fileName:form.querySelector('#mf-file').value.trim(),
    targetModel:form.querySelector('#mf-target').value,
    material:form.querySelector('#mf-material').value.trim(),
    nozzleMm:Number(form.querySelector('#mf-nozzle').value),
    layerMm:Number(form.querySelector('#mf-layer').value),
    partsPerPlate:Number(form.querySelector('#mf-parts').value),
    gramsEstimate:Number(form.querySelector('#mf-grams').value||0),
    printMinutes:Number(form.querySelector('#mf-mins').value||60),
    splitObjects:Boolean(form.querySelector('#mf-split').checked)
  }
}

/* ============================================================
   PAGE 11: PRODUCTION, QC & UNIT COST (SẢN XUẤT)
   ============================================================ */
function computeUnitCost(qc,spools){
  const spool=(spools||[]).find(s=>s.sku===qc.spool)
  const grams=Math.max(0,Number(qc.grams)||0)
  const good=Math.max(0,Number(qc.goodCount)||0)
  const skipped=Math.max(0,Number(qc.skippedCount)||0)
  const failed=Math.max(0,Number(qc.failedCount)||0)
  const matCost=spool&&Number(spool.initial_g)>0?Math.round(grams*Number(spool.price)/Number(spool.initial_g)):0
  const extras=['electricity','depreciation','labor','parts','packaging','rejects'].reduce((s,k)=>s+Math.max(0,Number(qc[k])||0),0)
  const total=matCost+extras
  const unit=good>0?Math.round(total/good):null
  const remaining=spool?Math.max(0,Number(spool.remaining_g)-grams):null
  return {matCost,extras,total,unit,replace:skipped+failed,remaining,spool}
}

function renderProduction(){
  const host=$('view-production')
  const tabs=[
    ['qc','Kiểm hàng & nhập kho'],
    ['spools','Kho nhựa'],
    ['sku','Tổng hợp SKU'],
    ['maintenance','Lịch bảo trì']
  ]
  const spools=state.production?.spools||[]
  const products=state.production?.products||[]
  const tasks=state.production?.tasks||[]
  const accessBanner=state.productionAccess===false
    ? `<div class="lock-banner mt-12">🔒 Tài khoản hiện tại chưa được cấp cờ <strong>production: true</strong> (chỉ Super Admin có cờ này mới ghi sổ sản xuất &amp; kho nhựa). Bạn vẫn có thể tính thử giá vốn bên dưới.</div>`
    : ''

  let contentHtml=''
  if(state.productionTab==='qc'){
    const qc=state.qcState
    const calc=computeUnitCost(qc,spools)
    const eligibleBatches=state.queue.filter(q=>!q.stocked&&q.status!=='CANCELLED')
    contentHtml=`
      <div class="split-2">
        <div class="card stack-form">
          <div class="card-title">
            <span>Kết quả kiểm hàng</span>
            ${qc.queueId?`<span class="pill pill-primary">Liên kết hàng đợi</span>`:''}
          </div>

          <div class="field-row-2">
            <div class="field">
              <label for="qc-batch-select">Chọn lô từ Hàng đợi (tùy chọn)</label>
              <select id="qc-batch-select">
                <option value="">— Nhập lô thủ công —</option>
                ${eligibleBatches.map(q=>`<option value="${esc(q.id)}" ${qc.queueId===q.id?'selected':''}>${esc(q.batchCode)} · ${esc(q.productName)} (${q.quantity} mẫu)</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="qc-sku-input">Mã SKU sản phẩm</label>
              <input id="qc-sku-input" data-qc-field="sku" value="${esc(qc.sku)}" placeholder="BC-28MM">
            </div>
          </div>

          <div class="qc-metric-grid">
            <div class="qc-box">
              <label for="qc-good">Sản phẩm đạt</label>
              <input id="qc-good" type="number" min="0" data-qc-field="goodCount" value="${qc.goodCount}">
            </div>
            <div class="qc-box">
              <label for="qc-skipped">Mẫu đã bỏ qua</label>
              <input id="qc-skipped" type="number" min="0" data-qc-field="skippedCount" value="${qc.skippedCount}">
            </div>
            <div class="qc-box">
              <label for="qc-failed">Sản phẩm in lỗi</label>
              <input id="qc-failed" type="number" min="0" data-qc-field="failedCount" value="${qc.failedCount}">
            </div>
            <div class="qc-box warn">
              <label>Cần in bù</label>
              <div class="qc-static" id="qc-replace-val">${calc.replace}</div>
            </div>
          </div>

          <div class="field-row-2">
            <div class="field">
              <label for="qc-spool-select">Cuộn nhựa sử dụng</label>
              <select id="qc-spool-select" data-qc-field="spool">
                <option value="">— Chọn cuộn nhựa —</option>
                ${spools.map(s=>`<option value="${esc(s.sku)}" ${qc.spool===s.sku?'selected':''}>${esc(s.sku)} · ${esc(s.material)} (còn ${s.remaining_g}g · ${fmtVnd(s.price)})</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="qc-grams-input">Nhựa tiêu thụ (g)</label>
              <input id="qc-grams-input" type="number" min="1" data-qc-field="grams" value="${qc.grams}">
            </div>
          </div>

          <details class="details-box">
            <summary>Chi phí sản xuất bổ sung (điện, khấu hao, nhân công, đóng gói)</summary>
            <div class="field-row-3 mt-12">
              <div class="field"><label>Tiền điện (₫)</label><input type="number" min="0" data-qc-field="electricity" value="${qc.electricity}"></div>
              <div class="field"><label>Khấu hao máy (₫)</label><input type="number" min="0" data-qc-field="depreciation" value="${qc.depreciation}"></div>
              <div class="field"><label>Nhân công (₫)</label><input type="number" min="0" data-qc-field="labor" value="${qc.labor}"></div>
              <div class="field"><label>Phụ kiện (₫)</label><input type="number" min="0" data-qc-field="parts" value="${qc.parts}"></div>
              <div class="field"><label>Đóng gói (₫)</label><input type="number" min="0" data-qc-field="packaging" value="${qc.packaging}"></div>
              <div class="field"><label>Chi phí hao hụt (₫)</label><input type="number" min="0" data-qc-field="rejects" value="${qc.rejects}"></div>
            </div>
          </details>
        </div>

        <aside class="dark-card">
          <div class="muted small">Giá vốn mỗi sản phẩm đạt</div>
          <div class="unit-cost-value" id="unit-cost-display">${fmtVnd(calc.unit)}</div>
          <p class="muted small" id="unit-cost-sub">
            Tổng chi phí lô ${fmtVnd(calc.total)} (nhựa ${fmtVnd(calc.matCost)} + chi phí phụ ${fmtVnd(calc.extras)}) chia cho ${qc.goodCount} sản phẩm đạt.
          </p>

          <div class="kv-list mt-16">
            <div class="kv-row"><span class="muted">Sản phẩm nhập kho</span><strong>${qc.goodCount} sản phẩm</strong></div>
            <div class="kv-row"><span class="muted">Cần in bù</span><strong>${calc.replace} mẫu</strong></div>
            <div class="kv-row"><span class="muted">Nhựa còn lại sau nhập</span><strong>${calc.remaining!=null?calc.remaining+' g':'—'}</strong></div>
          </div>

          <div class="stack-form mt-20">
            <button type="button" class="btn btn-white btn-lg btn-block" id="btn-stock-in" data-stock-in="1" ${state.productionAccess===false?'disabled':''}>
              Nhập kho ${qc.goodCount} sản phẩm
            </button>
            <button type="button" class="btn btn-dark-outline btn-lg btn-block" id="btn-create-reprint" data-create-reprint="1" ${calc.replace<1||!canOperate()?'disabled':''}>
              Tạo lô in bù (${calc.replace} mẫu)
            </button>
          </div>
        </aside>
      </div>
    `
  }else if(state.productionTab==='spools'){
    contentHtml=`
      <div class="card">
        <div class="card-title">
          <span>Kho cuộn nhựa (${spools.length})</span>
          ${state.productionAccess?`<button type="button" class="btn btn-primary btn-sm" data-open-spool-modal="1">+ Thêm cuộn nhựa</button>`:''}
        </div>
        ${spools.length?`<div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Mã cuộn</th><th>Chất liệu</th><th>Còn lại</th><th>Đơn giá cuộn</th><th>Trạng thái</th></tr></thead>
            <tbody>
              ${spools.map(s=>{
                const pct=s.initial_g>0?Math.round(Number(s.remaining_g)/Number(s.initial_g)*100):0
                return `<tr>
                  <td><strong class="mono">${esc(s.sku)}</strong></td>
                  <td>${esc(s.material)}</td>
                  <td>
                    <strong>${s.remaining_g}g</strong> / ${s.initial_g}g
                    <progress class="bar ${s.low?'warn':'ok'} mt-8" value="${pct}" max="100"></progress>
                  </td>
                  <td>${fmtVnd(s.price)}</td>
                  <td><span class="pill ${s.low?'pill-warn':'pill-ok'}">${s.low?'Sắp hết':'Đủ nhựa'}</span></td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>`:'<p class="muted">Chưa có cuộn nhựa nào trong kho.</p>'}
      </div>
    `
  }else if(state.productionTab==='sku'){
    contentHtml=`
      <div class="card">
        <div class="card-title"><span>Tổng hợp sản lượng &amp; giá vốn theo SKU</span></div>
        ${products.length?`<div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>SKU</th><th>Đạt</th><th>Hôm nay</th><th>Bỏ qua</th><th>Lỗi</th><th>Cần in bù</th><th>Tổng chi phí</th><th>Giá vốn / SP</th></tr></thead>
            <tbody>
              ${products.map(r=>`<tr>
                <td><strong class="mono">${esc(r.sku)}</strong></td>
                <td><strong>${r.good}</strong></td>
                <td>${r.today}</td>
                <td>${r.skipped}</td>
                <td>${r.failed}</td>
                <td>${r.replace>0?`<span class="pill pill-warn">${r.replace}</span>`:'0'}</td>
                <td>${fmtVnd(r.total)}</td>
                <td><strong>${fmtVnd(r.unit)}</strong></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`:'<p class="muted">Chưa có lô sản xuất nào được nhập kho.</p>'}
      </div>
    `
  }else{
    contentHtml=`
      <div class="card">
        <div class="card-title">
          <span>Lịch bảo trì máy in (${tasks.length})</span>
          ${state.productionAccess?`<button type="button" class="btn btn-primary btn-sm" data-open-maint-modal="1">+ Tạo lịch bảo trì</button>`:''}
        </div>
        ${tasks.length?`<div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Máy in</th><th>Hạng mục bảo trì</th><th>Hạn thực hiện</th><th></th></tr></thead>
            <tbody>
              ${tasks.map(tk=>{
                const pr=state.printers.find(x=>x.id===tk.printer)
                return `<tr>
                  <td><strong>${esc(pr?.name||tk.printer)}</strong></td>
                  <td>${esc(tk.task)}</td>
                  <td class="mono">${esc(tk.due)}</td>
                  <td>${state.productionAccess?`<button type="button" class="btn btn-soft btn-sm" data-finish-maint="${esc(tk.id)}">Hoàn tất</button>`:''}</td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>`:'<p class="muted">Không có lịch bảo trì nào đang chờ thực hiện.</p>'}
      </div>
    `
  }

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Kiểm hàng và nhập kho</h1>
        <p class="page-subtitle">Ghi nhận thành phẩm đạt, tính tự động giá vốn sản phẩm, trừ kho nhựa và tạo lô in bù.</p>
      </div>
    </div>

    <div class="subtabs">
      ${tabs.map(([k,label])=>`<button type="button" class="subtab ${state.productionTab===k?'active':''}" data-prod-tab="${k}">${label}</button>`).join('')}
    </div>

    ${accessBanner}
    <div class="mt-16">${contentHtml}</div>
  `
}

function openSpoolModal(){
  $('entity-dialog-title').textContent='Thêm cuộn nhựa mới'
  $('entity-dialog-sub').textContent='Lưu thông tin cuộn nhựa vào kho để tính giá vốn và cảnh báo thiếu nhựa.'
  $('entity-dialog-body').innerHTML=`
    <form id="spool-create-form" class="stack-form">
      <div class="field-row-2">
        <div class="field"><label>Mã cuộn (SKU)</label><input name="sku" placeholder="PETG-BLK-01" required></div>
        <div class="field"><label>Chất liệu</label><input name="material" placeholder="PETG" required></div>
      </div>
      <div class="field-row-3">
        <div class="field"><label>Khối lượng ban đầu (g)</label><input name="grams" type="number" min="50" value="1000" required></div>
        <div class="field"><label>Ngưỡng sắp hết (g)</label><input name="low" type="number" min="0" value="200" required></div>
        <div class="field"><label>Giá cuộn (₫)</label><input name="price" type="number" min="0" value="240000" required></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-close="entity-dialog">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu cuộn nhựa</button>
      </div>
    </form>
  `
  $('entity-dialog').showModal()
}

function openMaintModal(){
  $('entity-dialog-title').textContent='Tạo lịch bảo trì máy in'
  $('entity-dialog-sub').textContent='Lên lịch vệ sinh bàn in, tra dầu trục hoặc thay đầu phun.'
  const today=new Date().toISOString().slice(0,10)
  $('entity-dialog-body').innerHTML=`
    <form id="maint-create-form" class="stack-form">
      <div class="field-row-2">
        <div class="field">
          <label>Máy in</label>
          <select name="printer" required>
            ${state.printers.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Ngày dự kiến</label><input name="due" type="date" value="${today}" required></div>
      </div>
      <div class="field"><label>Nội dung bảo trì</label><input name="task" placeholder="VD: Tra mỡ trục Z và vệ sinh đầu phun 0.4mm" maxlength="140" required></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-close="entity-dialog">Hủy</button>
        <button type="submit" class="btn btn-primary">Tạo lịch</button>
      </div>
    </form>
  `
  $('entity-dialog').showModal()
}

/* ============================================================
   PAGE 12: SYSTEM HEALTH & SETTINGS (HỆ THỐNG XƯỞNG IN)
   ============================================================ */
function renderSystem(){
  const host=$('view-system')
  const sys=state.systemStatus
  const gw=sys?.gateway
  const central=sys?.central
  const shortSha=s=>s?String(s).slice(0,7):'—'

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Hệ thống xưởng in</h1>
        <p class="page-subtitle">Theo dõi trạng thái hai máy chủ dotoaicloud01, dotoaicloud02, Cloudflare Tunnel và cài đặt cá nhân.</p>
      </div>
      <div class="page-actions">
        ${isSuper()?`<button type="button" class="btn btn-primary" data-recheck-system="1">Kiểm tra lại</button>`:''}
      </div>
    </div>

    ${isSuper()?`<div class="server-grid">
      <div class="card server-card">
        <div class="server-head">
          <div class="product-cell">
            <span class="server-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><circle cx="7" cy="7" r="1"/><circle cx="7" cy="17" r="1"/></svg></span>
            <div>
              <h3>dotoaicloud01</h3>
              <p class="small muted">Máy chủ trung tâm — API, PostgreSQL và giao diện web</p>
            </div>
          </div>
          <span class="pill ${central?.ok?'pill-ok':'pill-danger'}"><span class="pill-dot"></span>${central?.ok?'Đang hoạt động':'Kiểm tra DB'}</span>
        </div>
        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Cơ sở dữ liệu PostgreSQL</span><span class="kv-val">${central?.dbOk?'Kết nối ổn định':'Không phản hồi'}</span></div>
          <div class="kv-row"><span class="kv-key">Thời gian hoạt động</span><span class="kv-val">${central?fmtDuration(central.uptimeSec):'—'}</span></div>
          <div class="kv-row"><span class="kv-key">Máy in / Hàng đợi</span><span class="kv-val">${sys?.counts?.printers??0} máy · ${sys?.counts?.queuedBatches??0} lô chờ</span></div>
        </div>
      </div>

      <div class="card server-card">
        <div class="server-head">
          <div class="product-cell">
            <span class="server-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg></span>
            <div>
              <h3>dotoaicloud02</h3>
              <p class="small muted">Máy tại xưởng — Máy in LAN, camera và bộ nhớ cục bộ</p>
            </div>
          </div>
          <span class="pill ${gw?.connected?'pill-ok':'pill-warn'}"><span class="pill-dot"></span>${gw?.connected?'Đang đồng bộ':'Chưa thấy nhịp tim'}</span>
        </div>
        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Máy đang báo cáo</span><span class="kv-val">${gw?`${gw.reporting} / ${gw.registered} máy`:'—'}</span></div>
          <div class="kv-row"><span class="kv-key">Hàng chờ đồng bộ SQLite</span><span class="kv-val">${gw?.pending!=null?gw.pending+' sự kiện':'—'}</span></div>
          <div class="kv-row"><span class="kv-key">Kiểm tra LAN trực tiếp</span><span class="kv-val">${gw?.probeOnline?'Sẵn sàng':'Chờ Edge'}</span></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="status-list-row">
        <div>
          <strong>Cloudflare Tunnel</strong>
          <div class="small muted">${esc(central?.origin||'https://3d.cloud09.id.vn')} · Bảo vệ phiên HTTPS &amp; Access</div>
        </div>
        <span class="pill pill-ok">HTTPS hoạt động</span>
      </div>
      <div class="status-list-row">
        <div>
          <strong>Bản phát hành</strong>
          <div class="small muted">Phiên bản v${esc(central?.version||'0.1.1')} · Central <span class="mono">${shortSha(gw?.central)}</span> · Edge <span class="mono">${shortSha(gw?.edge)}</span></div>
        </div>
        <span class="pill ${gw?.aligned?'pill-ok':'pill-warn'}">${gw?.aligned?'Khớp phiên bản':'Chưa khớp SHA'}</span>
      </div>
      <div class="status-list-row">
        <div>
          <strong>Chế độ điều khiển &amp; an toàn</strong>
          <div class="small muted">Tài khoản ${esc(state.session?.role||'—')} · Camera: ${sys?.capabilities?.cameraAccess?'Đầy đủ':'Giới hạn'} · Sản xuất: ${sys?.capabilities?.productionAccess?'Đầy đủ':'Giới hạn'} · Điều khiển LAN: ${gw?.commandOnline?'Sẵn sàng qua dotoaicloud02':'Chờ Edge'}</div>
        </div>
        <span class="pill ${gw?.commandOnline?'pill-ok':'pill-primary'}">${gw?.commandOnline?'Điều khiển trực tiếp':'Xác minh quyền & LAN'}</span>
      </div>
    </div>`:''}

    <div class="card mt-20">
      <h2 class="card-title">Tùy chọn hiển thị &amp; Tài khoản</h2>
      <div class="status-list-row">
        <div>
          <strong>Giao diện Sáng / Tối</strong>
          <div class="small muted">Đang dùng: ${state.theme==='light'?'Sáng (mặc định chuẩn DoTo)':'Tối'}</div>
        </div>
        <div class="page-actions">
          <button type="button" class="btn ${state.theme==='light'?'btn-primary':'btn-ghost'} btn-sm" data-set-theme="light">Sáng</button>
          <button type="button" class="btn ${state.theme==='dark'?'btn-primary':'btn-ghost'} btn-sm" data-set-theme="dark">Tối</button>
        </div>
      </div>
      <div class="status-list-row">
        <div>
          <strong>Ngôn ngữ hiển thị</strong>
          <div class="small muted">Tiếng Việt hoặc English</div>
        </div>
        <div class="page-actions">
          <button type="button" class="btn ${state.lang==='vi'?'btn-primary':'btn-ghost'} btn-sm" data-set-lang="vi">Tiếng Việt</button>
          <button type="button" class="btn ${state.lang==='en'?'btn-primary':'btn-ghost'} btn-sm" data-set-lang="en">English</button>
        </div>
      </div>
      <div class="status-list-row">
        <div>
          <strong>Tài khoản đang đăng nhập</strong>
          <div class="small muted">${esc(state.session?.name||'—')} · ${esc(state.session?.role||'—')}</div>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-soft btn-sm" data-open-account="1">Đổi mật khẩu</button>
          <button type="button" class="btn btn-soft-danger btn-sm" data-trigger-logout="1">Đăng xuất</button>
        </div>
      </div>
    </div>
  `
}

/* ============================================================
   GLOBAL EVENT HANDLERS (ZERO INLINE JS, STRICT CSP SAFE)
   ============================================================ */
async function handleLogout(){
  try{await api('/api/logout',{})}catch{}
  $('account-dialog')?.close()
  showLogin()
  toast('Đã đăng xuất an toàn.','info')
}

document.addEventListener('click',async ev=>{
  const el=ev.target.closest('button, [data-open-printer]')
  if(!el)return

  if(el.dataset.close){
    $(el.dataset.close)?.close()
    if(!el.dataset.openPrinter)return
  }
  if(el.dataset.view){setView(el.dataset.view);return}
  if(el.dataset.navView){setView(el.dataset.navView);return}
  if(el.dataset.kpiFilter){
    state.overviewFilter=el.dataset.kpiFilter
    state.overviewPage=0
    renderOverview()
    return
  }
  if(el.dataset.overviewPage!==undefined){
    state.overviewPage=Math.max(0,Number(el.dataset.overviewPage)||0)
    renderOverview()
    return
  }
  if(el.dataset.goAddPrinter){startAddPrinter();return}
  if(el.dataset.cancelPrinterForm){state.printerFormMode=null;renderPrinters();return}
  if(el.dataset.editPrinter){startEditPrinter(el.dataset.editPrinter);return}
  if(el.dataset.testLan){await runLanProbe();return}
  if(el.dataset.openSkip){setView('skip-objects',{printerId:el.dataset.openSkip});return}
  if(el.dataset.printerFiles){openPrinterFiles(el.dataset.printerFiles);return}
  if(el.dataset.openControl){
    setView('printer-control',{printerId:el.dataset.controlPrinter||state.selectedPrinterId,controlTab:el.dataset.openControl})
    return
  }
  if(el.dataset.expandCam){openCameraModal(el.dataset.expandCam);return}
  if(el.dataset.openAccount){$('account-dialog').showModal();return}
  if(el.dataset.triggerLogout){await handleLogout();return}

  if(el.dataset.togglePass){
    const inp=$(el.dataset.togglePass)
    if(inp)inp.type=inp.type==='password'?'text':'password'
    return
  }

  if(el.dataset.openAlert!==undefined&&el.hasAttribute('data-open-alert')){
    const alertId=el.dataset.openAlert
    const printerId=el.dataset.alertPrinter
    const found=alertId
      ? state.alerts.items.find(a=>a.id===alertId)
      : state.alerts.items.find(a=>a.printerId===printerId&&a.status!=='RESOLVED')
    setView('alerts',{alertId:found?.id||null})
    return
  }

  if(el.dataset.openPrinter&&!el.dataset.cmdConfirm&&!el.dataset.editPrinter&&!el.dataset.deletePrinter){
    setView('printer-detail',{printerId:el.dataset.openPrinter})
    return
  }

  if(el.dataset.enrollId){
    try{
      await api('/api/printer-enrollment',{id:el.dataset.enrollId})
      toast('Đã xác nhận thêm máy in từ Gateway.','ok')
      await refreshAllData()
    }catch(err){toast('Không thể thêm máy: '+err.message,'error')}
    return
  }

  if(el.dataset.deletePrinter){
    const p=state.printers.find(x=>x.id===el.dataset.deletePrinter)
    if(!p)return
    try{
      await api('/api/printers/delete',{id:p.id})
      toast(`Đã ẩn máy ${p.name}.`,'ok')
      await refreshAllData()
    }catch(err){toast('Không thể ẩn máy: '+err.message,'error')}
    return
  }

  if(el.dataset.cmdConfirm){
    openCommandConfirm(el.dataset.cmdPrinter,el.dataset.cmdConfirm)
    return
  }
  if(el.dataset.cmdExec){
    await executeCommand(el.dataset.cmdPrinter,el.dataset.cmdExec)
    return
  }

  if(el.dataset.toggleSkip){
    const code=el.dataset.toggleSkip
    if(state.skipSelection.has(code))state.skipSelection.delete(code)
    else state.skipSelection.add(code)
    renderSkipObjects()
    return
  }
  if(el.dataset.clearSkip){state.skipSelection.clear();renderSkipObjects();return}

  if(el.dataset.execSkip){
    const pid=el.dataset.execSkip
    const ids=[...state.skipSelection]
    const p=state.printers.find(x=>x.id===pid)
    if(!p||state.plateKey!==JSON.stringify([p.id,p.job,p.mappingId,p.objects?.map(o=>o.id)]))return renderSkipObjects()
    const key=state.plateKey
    const r=await executeCommand(pid,'skipObjects',{objects:ids,job:p.job,mappingId:p.mappingId||null})
    if(r.ok&&key===state.plateKey){
      state.lastSkipResult={printerId:pid,skippedIds:ids}
      state.skipSelection.clear()
      renderSkipObjects()
    }
    return
  }
  if(el.dataset.reprintSkipped){
    const qty=Math.max(1,Number(el.dataset.reprintSkipped)||1)
    const pid=el.dataset.reprintPrinter||state.selectedPrinterId
    const p=state.printers.find(x=>x.id===pid)
    openCreateQueueModal({
      productName:(p?.job||'Lô in bù')+' (in bù)',
      sku:'REPRINT',
      quantity:qty,
      printerId:pid
    })
    return
  }

  // Pages 15-26 Live Controls handlers
  if(el.dataset.tempTool!==undefined&&el.hasAttribute('data-temp-tool')){
    const idx=Number(el.dataset.tempTool)||0
    const p=state.printers.find(x=>x.id===state.selectedPrinterId)
    state.tempDraft.tool=idx
    if(p)state.tempDraft.nozzle=Math.round(p.targets?.[idx]??p.nozzle?.[idx]??220)
    renderPrinterControl()
    return
  }
  if(el.dataset.tempDelta){
    const [field,dStr]=el.dataset.tempDelta.split(':')
    const delta=Number(dStr)||0
    if(field==='nozzle')state.tempDraft.nozzle=Math.max(0,Math.min(320,Number(state.tempDraft.nozzle)+delta))
    if(field==='bed')state.tempDraft.bed=Math.max(0,Math.min(130,Number(state.tempDraft.bed)+delta))
    renderPrinterControl()
    return
  }
  if(el.dataset.tempPreset){
    const [noz,bed]=el.dataset.tempPreset.split(':').map(Number)
    state.tempDraft.nozzle=noz
    state.tempDraft.bed=bed
    renderPrinterControl()
    return
  }
  if(el.dataset.tempReset){
    syncControlDrafts(state.selectedPrinterId)
    renderPrinterControl()
    return
  }
  if(el.dataset.applyTemp){
    const pid=el.dataset.applyTemp
    const d=state.tempDraft
    await executeCommand(pid,'setTemp',{tool:d.tool,nozzle:Number(d.nozzle),bed:Number(d.bed)})
    return
  }

  if(el.dataset.tuningSet){
    const [field,vStr]=el.dataset.tuningSet.split(':')
    state.tuningDraft[field]=Number(vStr)
    renderPrinterControl()
    return
  }
  if(el.dataset.tuningReset){
    state.tuningDraft={speed:100,fan:60,flow:100}
    renderPrinterControl()
    return
  }
  if(el.dataset.applyTuning){
    const pid=el.dataset.applyTuning
    const p=state.printers.find(x=>x.id===pid)
    const d=state.tuningDraft
    const tasks=[]
    if(!p||Math.round(p.speed??100)!==d.speed)tasks.push(executeCommand(pid,'setPrintSpeed',{speed:d.speed}))
    if(!p||Math.round(p.fan??60)!==d.fan)tasks.push(executeCommand(pid,'setFan',{fan:d.fan}))
    if(!p||Math.round(p.flow??100)!==d.flow)tasks.push(executeCommand(pid,'setFlow',{flow:d.flow}))
    if(!tasks.length)tasks.push(executeCommand(pid,'setPrintSpeed',{speed:d.speed}))
    await Promise.all(tasks)
    return
  }

  if(el.dataset.pickTool!==undefined&&el.hasAttribute('data-pick-tool')){
    state.toolDraft.targetTool=Number(el.dataset.pickTool)||0
    renderPrinterControl()
    return
  }
  if(el.dataset.execSwitchTool){
    await executeCommand(el.dataset.execSwitchTool,'switchTool',{tool:state.toolDraft.targetTool})
    return
  }

  if(el.dataset.pickSwatch){
    state.spoolDraft.colorHex=el.dataset.pickSwatch
    state.spoolDraft.colorName=el.dataset.swatchName||state.spoolDraft.colorName
    renderPrinterControl()
    return
  }

  if(el.dataset.filamentStep){
    const step=Number(el.dataset.filamentStep)||1
    const action=el.dataset.filamentAction
    const pid=el.dataset.controlPrinter||state.selectedPrinterId
    if(action){
      const r=await executeCommand(pid,'filamentAction',{step:action,temp:Number(state.filamentTemp)||230})
      if(r.ok)state.filamentStep=Math.min(4,step+1)
    }else{
      state.filamentStep=Math.min(4,step+1)
      toast('Đã xác nhận lắp cuộn nhựa mới. Chuyển sang bước nạp và xả thử.','ok')
    }
    renderPrinterControl()
    return
  }

  if(el.dataset.sdRefresh){await loadSdFiles(el.dataset.sdRefresh,state.sdState.dir);return}
  if(el.dataset.sdUp){
    const parts=state.sdState.dir.split('/').filter(Boolean)
    parts.pop()
    await loadSdFiles(el.dataset.sdUp,parts.join('/'))
    return
  }
  if(el.dataset.sdPick){
    const pid=el.dataset.controlPrinter||state.selectedPrinterId
    const path=el.dataset.sdPick
    if(el.dataset.sdIsdir==='1'){
      await loadSdFiles(pid,path)
    }else{
      const found=state.sdState.files.find(f=>(f.path||f.name)===path)
      if(found){
        state.sdState={...state.sdState,selectedFile:found,step:'preview',bedChecked:false}
        renderPrinterControl()
      }
    }
    return
  }
  if(el.dataset.sdStep){
    state.sdState={...state.sdState,step:el.dataset.sdStep}
    renderPrinterControl()
    return
  }
  if(el.dataset.execSdPrint){
    const pid=el.dataset.execSdPrint
    const sel=state.sdState.selectedFile
    if(!sel)return
    const r=await executeCommand(pid,'startPrint',{
      file:sel.path||sel.name,
      bedChecked:state.sdState.bedChecked===true,
      bedLevel:state.sdState.bedLevel===true
    })
    if(r.ok){
      state.sdState={...state.sdState,step:'list',selectedFile:null,bedChecked:false}
      setView('printer-detail',{printerId:pid})
    }
    return
  }

  if(el.dataset.jogStep){state.jogStep=Number(el.dataset.jogStep)||1;renderPrinterControl();return}
  if(el.dataset.jogMove){
    const [axis,delta]=el.dataset.jogMove.split(':')
    await executeCommand(el.dataset.controlPrinter||state.selectedPrinterId,'jog',{axis,delta:Number(delta)})
    return
  }
  if(el.dataset.jogHome){
    await executeCommand(el.dataset.controlPrinter||state.selectedPrinterId,'home',{axis:el.dataset.jogHome})
    return
  }
  if(el.dataset.setLight!==undefined&&el.hasAttribute('data-set-light')){
    await executeCommand(el.dataset.controlPrinter||state.selectedPrinterId,'setLight',{on:el.dataset.setLight==='1'})
    return
  }
  if(el.dataset.execBedlevel){
    await executeCommand(el.dataset.execBedlevel,'bedLevel',{})
    return
  }
  if(el.dataset.recheckPrinter){
    await refreshAllData()
    await loadPrinterControlMeta(el.dataset.recheckPrinter)
    toast('Đã cập nhật trạng thái mới nhất của máy in.','ok')
    return
  }
  if(el.dataset.refreshAudit){
    await loadPrinterControlMeta(el.dataset.refreshAudit)
    toast('Đã làm mới nhật ký điều khiển.','ok')
    return
  }

  if(el.dataset.camLayout){state.cameraLayout=el.dataset.camLayout;state.cameraPage=0;renderCameras();return}
  if(el.dataset.camPage!==undefined&&el.hasAttribute('data-cam-page')){
    state.cameraPage=Math.max(0,Number(el.dataset.camPage))
    renderCameras()
    return
  }
  if(el.dataset.camFullscreen){
    const elCam=$('view-cameras')
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    else elCam.requestFullscreen?.().catch(()=>toast('Trình duyệt không hỗ trợ toàn màn hình ở chế độ này.','warn'))
    return
  }

  if(el.dataset.selectAlert){state.selectedAlertId=el.dataset.selectAlert;renderAlerts();pollVisibleCameras();return}
  if(el.dataset.ackAlert){
    try{
      await api('/api/alerts/ack',{id:el.dataset.ackAlert})
      toast('Đã nhận xử lý cảnh báo (máy vẫn tiếp tục in).','ok')
      state.alerts=await api('/api/alerts')
      updateAlertBadges()
      renderAlerts()
    }catch(err){toast('Lỗi: '+err.message,'error')}
    return
  }
  if(el.dataset.resolveAlert){
    try{
      await api('/api/alerts/resolve',{id:el.dataset.resolveAlert})
      toast('Đã đánh dấu cảnh báo hoàn tất.','ok')
      state.alerts=await api('/api/alerts')
      updateAlertBadges()
      renderAlerts()
    }catch(err){toast('Lỗi: '+err.message,'error')}
    return
  }
  if(el.dataset.reportAlert){
    try{
      const r=await api('/api/alerts/report',{printerId:el.dataset.reportAlert,title:'Nghi bong mẫu / cần kiểm tra bàn in',detail:'Được đánh dấu kiểm tra từ màn hình chi tiết máy in.'})
      toast('Đã tạo cảnh báo kiểm tra.','warn')
      state.alerts=await api('/api/alerts')
      updateAlertBadges()
      setView('alerts',{alertId:r.alert?.id})
    }catch(err){toast('Không thể tạo cảnh báo: '+err.message,'error')}
    return
  }

  if(el.dataset.queueFilter){state.queueFilter=el.dataset.queueFilter;renderQueue();return}
  if(el.dataset.openQueueCreate){openCreateQueueModal();return}
  if(el.dataset.openQueueItem){openQueueDetailModal(el.dataset.openQueueItem);return}
  if(el.dataset.deleteQueue){
    try{
      await api('/api/queue/delete',{id:el.dataset.deleteQueue})
      $('entity-dialog').close()
      toast('Đã xóa lô khỏi hàng đợi.','ok')
      state.queue=await api('/api/queue')
      renderQueue()
    }catch(err){toast('Không thể xóa lô: '+err.message,'error')}
    return
  }
  if(el.dataset.sendToQc){
    const q=state.queue.find(x=>x.id===el.dataset.sendToQc)
    $('entity-dialog').close()
    if(q){
      state.qcState={
        ...state.qcState,
        queueId:q.id,sku:q.sku,productName:q.productName,
        spool:q.spoolSku||state.qcState.spool,
        grams:q.gramsNeeded||160,
        goodCount:q.goodCount||q.quantity,
        skippedCount:q.skippedCount||0,
        failedCount:q.failedCount||0
      }
    }
    state.productionTab='qc'
    setView('production')
    return
  }

  if(el.dataset.importModel){void openImportModel();return}
  if(el.dataset.importPrinters){openPrinterImport();return}
  if(el.dataset.printerListPage!==undefined){
    state.printerListPage=Math.max(0,Number(el.dataset.printerListPage)||0)
    renderPrinters()
    return
  }
  if(el.dataset.newModel){state.editingModelId='__new__';state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.openModel){state.editingModelId=el.dataset.openModel;state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.closeModelEditor){state.editingModelId=null;state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.slicePreview){
    if($('model-upload')?.files.length)return toast('Vui lòng lưu tệp trước khi ước tính.')
    const payload=readModelForm()
    state.modelDraft={...(getEditingModel()||{}),...payload}
    try{
      state.sliceResult=await api('/api/models/slice-preview',payload)
      toast('Đã kiểm tra cấu hình cắt lớp và ước tính bàn in.','ok')
      renderModels()
    }catch(err){toast('Cấu hình cắt lớp chưa hợp lệ: '+err.message,'error')}
    return
  }
  if(el.dataset.deleteModel){
    if(!confirm('Xóa mẫu và toàn bộ tệp đính kèm?'))return
    try{
      await api('/api/models/delete',{id:el.dataset.deleteModel})
      state.editingModelId=null
      state.modelDraft=null
      state.models=await api('/api/models')
      toast('Đã xóa mẫu khỏi kho.','ok')
      renderModels()
    }catch(err){toast('Không thể xóa mẫu: '+err.message,'error')}
    return
  }
  if(el.dataset.modelToQueue){
    const payload=readModelForm()
    openCreateQueueModal({
      modelId:payload.id||undefined,
      productName:payload.name,
      sku:payload.sku,
      quantity:payload.partsPerPlate,
      material:payload.material,
      gramsNeeded:payload.gramsEstimate
    })
    return
  }
  if(el.dataset.quickQueueModel){
    const m=state.models.find(x=>x.id===el.dataset.quickQueueModel)
    if(m)openCreateQueueModal({modelId:m.id,productName:m.name,sku:m.sku,quantity:m.partsPerPlate,material:m.material,gramsNeeded:m.gramsEstimate})
    return
  }

  if(el.dataset.prodTab){state.productionTab=el.dataset.prodTab;renderProduction();return}
  if(el.dataset.openSpoolModal){openSpoolModal();return}
  if(el.dataset.openMaintModal){openMaintModal();return}
  if(el.dataset.finishMaint){
    try{
      await api('/api/production',{kind:'finish',id:el.dataset.finishMaint,expense:0})
      toast('Đã hoàn tất lịch bảo trì.','ok')
      await loadProduction()
    }catch(err){toast('Lỗi: '+err.message,'error')}
    return
  }
  if(el.dataset.stockIn){
    const qc=state.qcState
    if(!qc.sku){toast('Vui lòng nhập Mã SKU trước khi nhập kho.','warn');return}
    if(!qc.spool){toast('Vui lòng chọn cuộn nhựa để trừ kho và tính giá vốn.','warn');return}
    try{
      const r=await api('/api/queue/stock',{
        queueId:qc.queueId||undefined,
        sku:qc.sku,
        spool:qc.spool,
        grams:Number(qc.grams),
        goodCount:Number(qc.goodCount),
        skippedCount:Number(qc.skippedCount),
        failedCount:Number(qc.failedCount),
        electricity:Number(qc.electricity||0),
        depreciation:Number(qc.depreciation||0),
        labor:Number(qc.labor||0),
        parts:Number(qc.parts||0),
        packaging:Number(qc.packaging||0),
        rejects:Number(qc.rejects||0)
      })
      toast(`Đã nhập kho ${qc.goodCount} sản phẩm! Giá vốn ${fmtVnd(r.batch?.unit)}.`,'ok')
      state.qcState.queueId=''
      await refreshAllData()
    }catch(err){toast('Không thể nhập kho: '+err.message,'error')}
    return
  }
  if(el.dataset.createReprint){
    const qc=state.qcState
    const replace=(Number(qc.skippedCount)||0)+(Number(qc.failedCount)||0)
    if(replace<1)return
    try{
      const r=await api('/api/queue/reprint',{
        parentBatchId:qc.queueId||undefined,
        sku:qc.sku||'REPRINT',
        productName:qc.productName||qc.sku||'Lô in bù',
        quantity:replace,
        spoolSku:qc.spool||undefined
      })
      toast(`Đã tạo lô in bù ${r.item?.batchCode||''} (${replace} mẫu) vào Hàng đợi.`,'ok')
      state.queue=await api('/api/queue')
      setView('queue')
    }catch(err){toast('Không thể tạo lô in bù: '+err.message,'error')}
    return
  }

  if(el.dataset.recheckSystem){await loadSystemStatus();toast('Đã kiểm tra lại trạng thái hệ thống.','ok');return}
  if(el.dataset.setTheme){state.theme=el.dataset.setTheme;applyTheme();renderSystem();return}
  if(el.dataset.setLang){state.lang=el.dataset.setLang;applyLang();renderSystem();return}
})

document.addEventListener('change',ev=>{
  const tEl=ev.target
  if(tEl.id==='model-upload'&&state.editingModelId==='__new__'&&tEl.files[0]){
    const name=tEl.files[0].name
    const stem=name.replace(/\.[^.]+$/,'')
    $('mf-file').value=(stem.replace(/[^a-z0-9_-]/ig,'_').slice(0,90)||'model')+'.'+name.split('.').at(-1)
    if(!$('mf-name').value)$('mf-name').value=stem
    return
  }
  if(tEl.id==='pf-model'){
    readPrinterForm()
    renderPrinters()
    return
  }
  if(tEl.id==='sp-slot'){
    const slot=tEl.value
    const p=state.printers.find(x=>x.id===state.selectedPrinterId)
    const fw=(p?.slots||[]).find(s=>String(s.id||'').toUpperCase()===slot.toUpperCase())
    const found=state.printerSpools.find(s=>s.slotId===slot)
    if(fw&&(fw.material||fw.color)){
      const hex=validHexColor(fw.color)||'#E5E7EB'
      state.spoolDraft={slotId:slot,material:fw.material||'PLA',profile:fw.subType||fw.vendor||'Basic',colorName:colorNameForHex(hex)||hex,colorHex:hex}
    }else if(found){
      state.spoolDraft={slotId:found.slotId,material:found.material,profile:found.profile,colorName:found.colorName,colorHex:found.colorHex}
    }else{
      state.spoolDraft={...state.spoolDraft,slotId:slot}
    }
    renderPrinterControl()
    return
  }
  if(tEl.id==='sp-material'){state.spoolDraft.material=tEl.value;return}
  if(tEl.id==='sd-sort-select'){state.sdState.sort=tEl.value;renderPrinterControl();return}
  if(tEl.id==='sd-bed-checked'){state.sdState.bedChecked=tEl.checked;renderPrinterControl();return}
  if(tEl.id==='sd-bed-level'){state.sdState.bedLevel=tEl.checked;renderPrinterControl();return}
  if(tEl.id==='ctrl-nozzle'){state.tempDraft.nozzle=Math.max(0,Math.min(320,Number(tEl.value)||0));renderPrinterControl();return}
  if(tEl.id==='ctrl-bed'){state.tempDraft.bed=Math.max(0,Math.min(130,Number(tEl.value)||0));renderPrinterControl();return}
  if(tEl.dataset.tuningRange){state.tuningDraft[tEl.dataset.tuningRange]=Number(tEl.value);renderPrinterControl();return}
  if(tEl.id==='qc-model'){
    const m=state.models.find(x=>x.id===tEl.value)
    if(m){
      $('qc-name').value=m.name
      $('qc-sku').value=m.sku
      $('qc-qty').value=m.partsPerPlate
      $('qc-grams').value=m.gramsEstimate
      $('qc-material').value=m.material
    }
    return
  }
  if(tEl.id==='qc-batch-select'){
    const q=state.queue.find(x=>x.id===tEl.value)
    if(q){
      state.qcState={
        ...state.qcState,
        queueId:q.id,sku:q.sku,productName:q.productName,
        spool:q.spoolSku||state.qcState.spool,
        grams:q.gramsNeeded||160,
        goodCount:q.goodCount||q.quantity,
        skippedCount:q.skippedCount||0,
        failedCount:q.failedCount||0
      }
    }else{
      state.qcState.queueId=''
    }
    renderProduction()
    return
  }
  if(tEl.dataset.qcField){
    const key=tEl.dataset.qcField
    state.qcState[key]=tEl.type==='number'?Math.max(0,Number(tEl.value)||0):tEl.value
    renderProduction()
  }
})

document.addEventListener('input',ev=>{
  const tEl=ev.target
  if(tEl.id==='printer-search'){
    state.printerSearch=tEl.value
    state.printerListPage=0
    renderPrinters()
    $('printer-search')?.focus()
    return
  }
  if(tEl.id==='ctrl-nozzle'){state.tempDraft.nozzle=Math.max(0,Math.min(320,Number(tEl.value)||0));return}
  if(tEl.id==='ctrl-bed'){state.tempDraft.bed=Math.max(0,Math.min(130,Number(tEl.value)||0));return}
  if(tEl.id==='fc-temp'){state.filamentTemp=Math.max(170,Math.min(300,Number(tEl.value)||230));return}
  if(tEl.id==='sd-search-input'){
    const pos=tEl.selectionStart
    state.sdState.search=tEl.value
    renderPrinterControl()
    const next=$('sd-search-input')
    if(next){next.focus();try{next.setSelectionRange(pos,pos)}catch{}}
    return
  }
  if(tEl.id==='sp-profile'){state.spoolDraft.profile=tEl.value;return}
  if(tEl.id==='sp-color-name'){state.spoolDraft.colorName=tEl.value;return}
  if(tEl.id==='sp-color-hex'){state.spoolDraft.colorHex=tEl.value;return}
  if(tEl.dataset.tuningRange){
    state.tuningDraft[tEl.dataset.tuningRange]=Number(tEl.value)
    const head=tEl.closest('.stepper-box')?.querySelector('.stepper-head strong:last-child')
    if(head)head.textContent=tEl.value+'%'
    return
  }
  if(tEl.dataset.qcField){
    const key=tEl.dataset.qcField
    state.qcState[key]=tEl.type==='number'?Math.max(0,Number(tEl.value)||0):tEl.value
    const calc=computeUnitCost(state.qcState,state.production?.spools||[])
    const disp=$('unit-cost-display')
    const sub=$('unit-cost-sub')
    const rep=$('qc-replace-val')
    const btnIn=$('btn-stock-in')
    const btnRep=$('btn-create-reprint')
    if(disp)disp.textContent=fmtVnd(calc.unit)
    if(rep)rep.textContent=String(calc.replace)
    if(sub)sub.textContent=`Tổng chi phí lô ${fmtVnd(calc.total)} (nhựa ${fmtVnd(calc.matCost)} + chi phí phụ ${fmtVnd(calc.extras)}) chia cho ${state.qcState.goodCount} sản phẩm đạt.`
    if(btnIn)btnIn.textContent=`Nhập kho ${state.qcState.goodCount} sản phẩm`
    if(btnRep){btnRep.textContent=`Tạo lô in bù (${calc.replace} mẫu)`;btnRep.disabled=calc.replace<1||!canOperate()}
  }
})

document.addEventListener('submit',async ev=>{
  const form=ev.target
  if(form.getAttribute('id')==='login-form'){
    ev.preventDefault()
    const errEl=$('login-error')
    errEl.hidden=true
    const btn=$('login-submit')
    btn.disabled=true
    try{
      await api('/api/login',{name:$('login-user').value.trim(),password:$('login-pass').value})
      const session=await api('/api/session')
      $('login-pass').value=''
      showApp(session)
    }catch(err){
      errEl.textContent=err.status===429?'Quá nhiều lần thử đăng nhập, vui lòng đợi 1 phút.':'Sai tên đăng nhập hoặc mật khẩu.'
      errEl.hidden=false
    }finally{btn.disabled=false}
    return
  }

  if(form.getAttribute('id')==='password-form'){
    ev.preventDefault()
    const fb=$('pw-feedback')
    fb.hidden=true
    const cur=$('pw-current').value
    const next=$('pw-new').value
    const conf=$('pw-confirm').value
    if(next.length<6){fb.textContent='Mật khẩu mới phải từ 6 ký tự trở lên.';fb.className='form-feedback error';fb.hidden=false;return}
    if(next!==conf){fb.textContent='Xác nhận mật khẩu mới chưa khớp.';fb.className='form-feedback error';fb.hidden=false;return}
    $('pw-submit').disabled=true
    try{
      await api('/api/account/password',{currentPassword:cur,newPassword:next})
      form.reset()
      fb.textContent='Đã cập nhật mật khẩu thành công và xoay phiên đăng nhập mới.';fb.className='form-feedback ok';fb.hidden=false
      toast('Đổi mật khẩu thành công!','ok')
    }catch(err){
      const msg=err.data?.error==='INVALID_PASSWORD'?'Mật khẩu hiện tại không đúng.':(err.data?.error==='SAME_PASSWORD'?'Mật khẩu mới phải khác mật khẩu hiện tại.':'Không thể đổi mật khẩu: '+err.message)
      fb.textContent=msg;fb.className='form-feedback error';fb.hidden=false
    }finally{$('pw-submit').disabled=false}
    return
  }

  if(form.getAttribute('id')==='queue-create-form'){
    ev.preventDefault()
    const fd=new FormData(form)
    try{
      const r=await api('/api/queue',{
        modelId:fd.get('modelId')||undefined,
        productName:fd.get('productName'),
        sku:fd.get('sku'),
        batchCode:fd.get('batchCode')||undefined,
        quantity:Number(fd.get('quantity')),
        gramsNeeded:Number(fd.get('gramsNeeded')||0),
        printerId:fd.get('printerId')||undefined,
        material:fd.get('material')||'',
        spoolSku:fd.get('spoolSku')||undefined
      })
      $('entity-dialog').close()
      toast(`Đã thêm lô ${r.item?.batchCode||''} vào hàng đợi.`,'ok')
      state.queue=await api('/api/queue')
      setView('queue')
    }catch(err){toast('Không thể tạo lô in: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='queue-update-form'){
    ev.preventDefault()
    const fd=new FormData(form)
    try{
      await api('/api/queue/update',{
        id:form.dataset.queueId,
        status:fd.get('status'),
        printerId:fd.get('printerId')||null,
        bedChecked:fd.get('bedChecked')==='on'
      })
      $('entity-dialog').close()
      toast('Đã cập nhật trạng thái lô in.','ok')
      state.queue=await api('/api/queue')
      renderQueue()
    }catch(err){toast('Không thể cập nhật lô: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='model-editor-form'){
    ev.preventDefault()
    const payload=readModelForm()
    const file=$('model-upload')?.files[0]
    if(payload.id&&file)return toast('Nhấn Thêm tệp vào mẫu để lưu tệp đã chọn.')
    try{
      if(payload.id){
        await api('/api/models/update',payload)
        toast('Đã cập nhật mẫu 3D.','ok')
      }else{
        const r=await api('/api/models',payload)
        state.editingModelId=r.model?.id||null
        if(file){
          try{
            await attachFile(state.editingModelId,file,payload)
            toast('Đã lưu mẫu và tệp.','ok')
          }catch(e){toast('Đã lưu mẫu, chưa thêm tệp. '+fileError(e),'error')}
        }else toast('Đã lưu mẫu vào Kho mẫu.','ok')
      }
      state.modelDraft=null
      state.models=await api('/api/models')
      renderModels()
    }catch(err){toast('Không thể lưu mẫu: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='spool-create-form'){
    ev.preventDefault()
    const fd=new FormData(form)
    try{
      await api('/api/production',{
        kind:'spool',
        sku:String(fd.get('sku')).trim(),
        material:String(fd.get('material')).trim(),
        grams:Number(fd.get('grams')),
        low:Number(fd.get('low')),
        price:Number(fd.get('price'))
      })
      $('entity-dialog').close()
      toast('Đã thêm cuộn nhựa mới.','ok')
      await loadProduction()
    }catch(err){toast('Không thể thêm cuộn nhựa: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='printer-spool-form'){
    ev.preventDefault()
    const pid=form.dataset.spoolPrinter||state.selectedPrinterId
    const fd=new FormData(form)
    try{
      await api('/api/printers/'+encodeURIComponent(pid)+'/spools',{
        slotId:fd.get('slotId'),
        material:fd.get('material'),
        profile:fd.get('profile'),
        colorName:fd.get('colorName'),
        colorHex:fd.get('colorHex')
      })
      toast('Đã lưu thông tin cuộn nhựa cho máy in.','ok')
      await loadPrinterControlMeta(pid)
    }catch(err){toast('Không thể lưu thông tin cuộn nhựa: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='printer-rules-form'){
    ev.preventDefault()
    const pid=form.dataset.rulesPrinter||state.selectedPrinterId
    const fd=new FormData(form)
    try{
      await api('/api/printers/'+encodeURIComponent(pid)+'/rules',{
        filamentRunout:fd.get('filamentRunout'),
        aiDetachment:fd.get('aiDetachment'),
        cameraLost:fd.get('cameraLost'),
        printerOffline:fd.get('printerOffline')
      })
      toast('Đã lưu quy tắc tự động tạm dừng khi có lỗi.','ok')
      await loadPrinterControlMeta(pid)
    }catch(err){toast('Không thể lưu quy tắc: '+err.message,'error')}
    return
  }

  if(form.getAttribute('id')==='maint-create-form'){
    ev.preventDefault()
    const fd=new FormData(form)
    try{
      await api('/api/production',{
        kind:'schedule',
        id:crypto.randomUUID(),
        printer:fd.get('printer'),
        due:fd.get('due'),
        task:String(fd.get('task')).trim()
      })
      $('entity-dialog').close()
      toast('Đã tạo lịch bảo trì.','ok')
      await loadProduction()
    }catch(err){toast('Không thể tạo lịch bảo trì: '+err.message,'error')}
  }
})

/* STATIC BUTTON BINDINGS */
$('brand-home-btn').addEventListener('click',()=>setView('overview'))
$('nav-alerts-btn').addEventListener('click',()=>setView('alerts'))
$('nav-system-btn').addEventListener('click',()=>setView('system'))
$('account-btn').addEventListener('click',()=>$('account-dialog').showModal())
$('logout-btn').addEventListener('click',handleLogout)
$('login-pass-toggle').addEventListener('click',()=>{
  const inp=$('login-pass')
  inp.type=inp.type==='password'?'text':'password'
})

  $('entity-dialog').addEventListener('close',()=>releaseStreamsIn($('entity-dialog')))

  setInterval(()=>{
  if(state.session){
    api('/api/alerts').then(r=>{state.alerts=r;updateAlertBadges()}).catch(()=>{})
  }
},8000)

async function boot(){
  applyTheme()
  applyLang()
  try{
    const session=await api('/api/session')
    showApp(session)
  }catch{
    showLogin()
  }
}

void boot()
