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

const state={
  lang:localStorage.getItem(LANG_KEY)==='en'?'en':'vi',
  theme:localStorage.getItem(THEME_KEY)==='dark'?'dark':'light',
  session:null,
  view:'overview',
  overviewFilter:'all',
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
  printerFormMode:null, // null | 'add' | 'edit'
  printerFormData:null,
  probeState:{status:'idle',message:'',detail:null},
  skipSelection:new Set(),
  cameraLayout:'bento',
  cameraPage:0,
  camFrames:new Map(),
  ws:null,
  wsStatus:'offline',
  lastUpdatedAt:Date.now()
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
          if(['overview','printer-detail','cameras','printers'].includes(state.view))renderCurrentView()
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

async function fetchCameraFrame(printerId){
  const p=state.printers.find(x=>x.id===printerId)
  if(!p||!p.camera)return
  try{
    const res=await fetch('/camera/'+encodeURIComponent(printerId),{credentials:'same-origin',cache:'no-store'})
    if(res.status===200){
      const blob=await res.blob()
      const prev=state.camFrames.get(printerId)
      if(prev?.url)URL.revokeObjectURL(prev.url)
      const url=URL.createObjectURL(blob)
      const capturedAt=Number(res.headers.get('X-Captured-At'))||Date.now()
      state.camFrames.set(printerId,{url,capturedAt,status:'ok'})
      for(const img of document.querySelectorAll(`img[data-cam-id="${CSS.escape(printerId)}"]`)){
        img.src=url
        img.hidden=false
        const ph=img.parentElement?.querySelector('.thumb-placeholder')
        if(ph)ph.hidden=true
      }
      for(const badge of document.querySelectorAll(`[data-cam-time="${CSS.escape(printerId)}"]`)){
        badge.textContent='Ảnh cuối lúc '+fmtTime(capturedAt)
      }
    }else if(res.status===202){
      if(!state.camFrames.has(printerId))state.camFrames.set(printerId,{url:null,capturedAt:null,status:'waiting'})
    }
  }catch{}
}

function pollVisibleCameras(){
  if(!state.session)return
  const ids=new Set()
  if(state.view==='overview'||state.view==='cameras'){
    for(const p of state.printers)if(p.camera)ids.add(p.id)
  }else if(state.view==='printer-detail'&&state.selectedPrinterId){
    ids.add(state.selectedPrinterId)
  }else if(state.view==='alerts'){
    const a=getSelectedAlert()
    if(a?.printerId)ids.add(a.printerId)
  }
  for(const id of ids)void fetchCameraFrame(id)
}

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
  if(state.ws){try{state.ws.close()}catch{} state.ws=null}
  for(const f of state.camFrames.values())if(f?.url)URL.revokeObjectURL(f.url)
  state.camFrames.clear()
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
  setView('overview')
  void refreshAllData()
}

function setView(view,opts={}){
  state.view=view
  if(opts.printerId)state.selectedPrinterId=opts.printerId
  if(opts.alertId)state.selectedAlertId=opts.alertId
  if(opts.formMode!==undefined)state.printerFormMode=opts.formMode
  if(opts.formData!==undefined)state.printerFormData=opts.formData
  if(view==='skip-objects'){
    state.skipSelection=new Set()
  }
  for(const sec of document.querySelectorAll('.view-section'))sec.hidden=true
  const target=$('view-'+view)
  if(target)target.hidden=false

  const navMap={'printer-detail':'overview','skip-objects':'overview'}
  const activeKey=navMap[view]||view
  for(const btn of document.querySelectorAll('.nav-pill,.tab-item,.chip-nav')){
    btn.classList.toggle('active',btn.dataset.view===activeKey)
  }
  $('nav-alerts-btn').classList.toggle('active',view==='alerts')
  $('nav-system-btn').classList.toggle('active',view==='system')

  if(view==='printer-detail'&&state.selectedPrinterId){
    void loadPrinterHistory(state.selectedPrinterId)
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
    if(state.view==='printer-detail'&&state.selectedPrinterId===id)renderPrinterDetail()
  }catch{state.printerHistory=[]}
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
    case 'skip-objects': renderSkipObjects(); break
    case 'cameras': renderCameras(); break
    case 'alerts': renderAlerts(); break
    case 'queue': renderQueue(); break
    case 'models': renderModels(); break
    case 'production': renderProduction(); break
    case 'system': renderSystem(); break
  }
}

/* SVG HELPERS */
function printerVisualSvg(model){
  const label=model==='A1'?'Bambu Lab A1':model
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
  const f=state.camFrames.get(p.id)
  const hasImg=p.camera&&f?.url
  const tempLabel=(p.nozzle?.[0]!=null?`${Math.round(p.nozzle[0])}°`:'')+(p.bed!=null?` / ${Math.round(p.bed)}°`:'')
  return `<div class="printer-thumb" data-open-printer="${esc(p.id)}">
    ${p.camera?`<img data-cam-id="${esc(p.id)}" src="${hasImg?esc(f.url):''}" alt="${esc(p.name)}" ${hasImg?'':'hidden'}>`:''}
    <div class="thumb-placeholder" ${hasImg?'hidden':''}>
      ${printerVisualSvg(p.model)}
      <span class="small muted">${p.model==='A1'?'Camera A1 chưa hỗ trợ':(p.camera?'Đang chờ ảnh từ dotoaicloud02':'Chưa bật camera')}</span>
    </div>
    <div class="thumb-overlay-top">
      <span class="thumb-chip">${esc(p.model)}</span>
      ${tempLabel?`<span class="thumb-chip">${esc(tempLabel)}</span>`:''}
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

  const filtered=list.filter(p=>{
    if(state.overviewFilter==='printing')return p.state==='PRINTING'
    if(state.overviewFilter==='ready')return ['IDLE','COMPLETED'].includes(p.state)
    if(state.overviewFilter==='attention')return Boolean(printerHasAlert(p)||['PAUSED','FAILED','OFFLINE'].includes(p.state))
    return true
  })

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(t('overviewTitle'))}</h1>
        <p class="page-subtitle">${esc(fmtDayShift())}</p>
      </div>
      <div class="page-actions">
        ${isSuper()?`<button type="button" class="btn btn-primary" data-go-add-printer="1">${esc(t('addPrinter'))}</button>`:''}
      </div>
    </div>

    <div class="kpi-grid">
      <button type="button" class="kpi-card ${state.overviewFilter==='all'?'active':''}" data-kpi-filter="all">
        <span class="kpi-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 21h8M12 18v3"/></svg></span>
        <div><div class="kpi-value">${total}</div><div class="kpi-label">${esc(t('kpiTotal'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='printing'?'active':''}" data-kpi-filter="printing">
        <span class="kpi-icon ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="6 4 20 12 6 20 6 4"/></svg></span>
        <div><div class="kpi-value">${printing}</div><div class="kpi-label">${esc(t('kpiPrinting'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='ready'?'active':''}" data-kpi-filter="ready">
        <span class="kpi-icon neutral"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 6 9 17l-5-5"/></svg></span>
        <div><div class="kpi-value">${ready}</div><div class="kpi-label">${esc(t('kpiReady'))}</div></div>
      </button>
      <button type="button" class="kpi-card ${state.overviewFilter==='attention'?'active':''}" data-kpi-filter="attention">
        <span class="kpi-icon warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16.5h.01"/></svg></span>
        <div><div class="kpi-value">${attention}</div><div class="kpi-label">${esc(t('kpiAttention'))}</div></div>
      </button>
    </div>

    ${filtered.length?`<div class="printer-grid">
      ${filtered.map(p=>{
        const st=statusMeta(p)
        const alert=printerHasAlert(p)
        const pct=p.percent??0
        const layerText=p.layer!=null&&p.layers!=null?`Lớp ${p.layer}/${p.layers}`:(p.group||p.model)
        return `<article class="printer-card ${alert?'has-alert':''}">
          ${camThumbHtml(p)}
          <div class="printer-card-body">
            <div class="printer-card-head">
              <div>
                <h2 class="printer-card-title">${esc(p.name)}</h2>
                <div class="printer-card-sub">${esc(layerText)}</div>
              </div>
              <span class="pill ${st.cls}"><span class="pill-dot"></span>${esc(st.label)}</span>
            </div>

            <div class="job-row">
              <span class="job-name" title="${esc(p.job||'')}">${esc(p.job||'Chưa có bản in đang chạy')}</span>
              <span class="job-pct">${p.percent!=null?p.percent+'%':'—'}</span>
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
}

/* ============================================================
   PAGE 3: PRINTERS LIST & ADD / EDIT PRINTER WITH LIVE LAN PROBE
   ============================================================ */
function startAddPrinter(){
  state.printerFormMode='add'
  state.printerFormData={id:'',name:'',model:'Creator 5 Pro',host:'',serial:'',code:'',group:'',camera:true,ca:'',serverName:''}
  state.probeState={status:'idle',message:'Nhập địa chỉ LAN và mã xác thực rồi nhấn Kiểm tra kết nối để dotoaicloud02 thử đọc trạng thái máy in.',detail:null}
  setView('printers')
}

function startEditPrinter(id){
  const p=state.printers.find(x=>x.id===id)
  if(!p)return
  state.printerFormMode='edit'
  state.printerFormData={
    id:p.id,name:p.name,model:p.model,host:p.lanHost||'',serial:p.lanSerial||'',code:'',
    group:p.group||'',camera:p.cameraEnabled===true,ca:'',serverName:'',hasLanConfig:p.hasLanConfig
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
  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Máy in trong xưởng</h1>
        <p class="page-subtitle">Quản lý danh sách máy in, cấu hình LAN qua dotoaicloud02 và trạng thái giám sát.</p>
      </div>
      <div class="page-actions">
        ${isSuper()?`<button type="button" class="btn btn-primary" data-go-add-printer="1">+ Thêm máy in</button>`:''}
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
        <span>Danh sách máy in (${state.printers.length})</span>
        <span class="pill pill-neutral">Chỉ giám sát</span>
      </div>
      ${state.printers.length?`<div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Máy in</th><th>Dòng máy</th><th>Kết nối LAN</th><th>Trạng thái</th><th>Tiến độ</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${state.printers.map(p=>{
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
        <p class="muted">Nhấn "+ Thêm máy in" để nhập thông số LAN cho Flashforge hoặc Bambu Lab A1.</p>
      </div>`}
    </div>
  `
}

function renderPrinterFormView(host){
  const f=state.printerFormData
  const isEdit=state.printerFormMode==='edit'
  const isA1=f.model==='A1'
  const pr=state.probeState
  const stageCls=pr.status==='ok'?'ok':(pr.status==='error'?'error':(pr.status==='testing'?'testing':''))
  host.innerHTML=`
    <button type="button" class="back-link" data-cancel-printer-form="1">← Quay lại danh sách máy in</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">${isEdit?'Chỉnh sửa máy in':'Thêm máy in'}</h1>
        <p class="page-subtitle">Máy chủ dotoaicloud02 sẽ kiểm tra kết nối trong mạng LAN trước khi lưu máy vào xưởng.</p>
      </div>
    </div>

    <div class="split-2">
      <form id="printer-page-form" class="card stack-form">
        <h2 class="card-title">Thông tin kết nối</h2>
        <div class="field-row-2">
          <div class="field">
            <label for="pf-name">Tên máy</label>
            <input id="pf-name" name="name" value="${esc(f.name)}" placeholder="VD: Creator 5 Pro 01" required>
          </div>
          <div class="field">
            <label for="pf-model">Dòng máy</label>
            <select id="pf-model" name="model" ${isEdit?'disabled':''}>
              <option value="Creator 5 Pro" ${f.model==='Creator 5 Pro'?'selected':''}>Flashforge Creator 5 Pro</option>
              <option value="Creator 5" ${f.model==='Creator 5'?'selected':''}>Flashforge Creator 5</option>
              <option value="A1" ${f.model==='A1'?'selected':''}>Bambu Lab A1</option>
            </select>
          </div>
        </div>

        <div class="field-row-2">
          <div class="field">
            <label for="pf-host">Địa chỉ LAN (RFC1918)</label>
            <input id="pf-host" name="host" value="${esc(f.host)}" placeholder="192.168.1.50" required>
            <span class="field-hint">Chỉ chấp nhận IP nội bộ 10.x, 172.16-31.x, 192.168.x</span>
          </div>
          <div class="field">
            <label for="pf-code">${isA1?'Access Code (Bambu LAN Only)':'Check Code (Flashforge)'}</label>
            <div class="input-with-btn">
              <input id="pf-code" name="code" type="password" value="${esc(f.code)}" placeholder="${isEdit&&f.hasLanConfig?'Để trống để giữ mã cũ':'Nhập mã trên màn hình máy in'}" ${isEdit&&f.hasLanConfig?'':'required'}>
              <button type="button" class="icon-inside" data-toggle-pass="pf-code" aria-label="Hiện mã">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>
          </div>
        </div>

        ${isA1?`<details class="details-box">
          <summary>Tùy chọn nâng cao cho Bambu Lab A1 (Serial / Chứng chỉ CA)</summary>
          <div class="stack-form mt-12">
            <p class="small muted">Bambu Lab A1 ở chế độ LAN Only chỉ cần IP LAN và Access Code — hệ thống tự nhận diện Serial từ chứng chỉ TLS nội bộ.</p>
            <div class="field-row-2">
              <div class="field">
                <label for="pf-serial">Serial (tùy chọn)</label>
                <input id="pf-serial" name="serial" value="${esc(f.serial)}" placeholder="Tự phát hiện">
              </div>
              <div class="field">
                <label for="pf-serverName">TLS Server Name (tùy chọn)</label>
                <input id="pf-serverName" name="serverName" value="${esc(f.serverName)}" placeholder="Mặc định theo Serial">
              </div>
            </div>
            <div class="field">
              <label for="pf-ca">Chứng chỉ CA PEM hoặc đường dẫn /certs/...</label>
              <textarea id="pf-ca" name="ca" placeholder="Để trống nếu dùng TLS tự ký trong LAN">${esc(f.ca)}</textarea>
            </div>
          </div>
        </details>`:`<div class="field">
          <label for="pf-serial">Số Serial (SN) — bắt buộc với Flashforge</label>
          <input id="pf-serial" name="serial" value="${esc(f.serial)}" placeholder="VD: SNFC5P001234" required>
        </div>`}

        <div class="field-row-2">
          <div class="field">
            <label for="pf-group">Khu vực / Nhóm</label>
            <input id="pf-group" name="group" value="${esc(f.group)}" placeholder="VD: Kệ A · Khu Flashforge">
          </div>
          <div class="field">
            <label for="pf-id">Mã định danh (tùy chọn)</label>
            <input id="pf-id" name="id" value="${esc(f.id)}" pattern="[a-z0-9_\\-]{1,48}" placeholder="Tự tạo từ tên máy" ${isEdit?'disabled':''}>
          </div>
        </div>

        <label class="check-row">
          <input type="checkbox" id="pf-camera" name="camera" ${f.camera&&!isA1?'checked':''} ${isA1?'disabled':''}>
          <span>${isA1?'Camera Bambu Lab A1 chưa hỗ trợ trong bản hiện tại':'Bật luồng camera giám sát qua dotoaicloud02'}</span>
        </label>

        <div class="lock-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg>
          <span>Chỉ giám sát — thông số LAN được mã hóa AES-256-GCM và chỉ đồng bộ riêng tới dotoaicloud02.</span>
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
          <div class="kv-row"><span class="kv-key">Cổng giao tiếp</span><span class="kv-val">${isA1?'MQTTS :8883 (TLS LAN)':'HTTP :8898/detail'}</span></div>
          <div class="kv-row"><span class="kv-key">Thông số bắt buộc</span><span class="kv-val">${isA1?'IP LAN + Access Code':'IP LAN + Serial + Check Code'}</span></div>
          <div class="kv-row"><span class="kv-key">Quyền gửi lệnh</span><span class="kv-val">Chỉ đọc (không điều khiển)</span></div>
        </div>`}
      </aside>
    </div>
  `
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
    ca:form.querySelector('#pf-ca')?.value.trim()||'',
    serverName:form.querySelector('#pf-serverName')?.value.trim()||'',
    hasLanConfig:state.printerFormData?.hasLanConfig
  }
  state.printerFormData=f
  return f
}

async function runLanProbe(){
  const f=readPrinterForm()
  state.probeState={status:'testing',message:'Đang chờ dotoaicloud02 kiểm tra kết nối LAN tới '+(f.host||'máy in')+'…',detail:null}
  renderPrinters()
  try{
    const res=await api('/api/printers/test-connection',{
      id:state.printerFormMode==='edit'?f.id:undefined,
      model:f.model,host:f.host,serial:f.serial,code:f.code,ca:f.ca,serverName:f.serverName
    })
    if(res.ok){
      if(res.serial&&!f.serial)state.printerFormData.serial=res.serial
      state.probeState={status:'ok',message:'Kết nối LAN ổn định. Bạn có thể nhấn "Lưu máy in" để thêm vào xưởng.',detail:res}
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
    state.probeState={status:'error',message:err.message==='INVALID_LAN_CONFIG'?'Thông số LAN chưa hợp lệ (cần IP nội bộ RFC1918 và đủ mã kết nối). Các thông tin vừa nhập vẫn được giữ lại.':'Không thể thực hiện kiểm tra kết nối lúc này.',detail:null}
  }
  renderPrinters()
}

/* ============================================================
   PAGE 4: PRINTER DETAIL (CHI TIẾT MÁY IN)
   ============================================================ */
function renderPrinterDetail(){
  const host=$('view-printer-detail')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p){setView('overview');return}
  const st=statusMeta(p)
  const alert=printerHasAlert(p)
  const f=state.camFrames.get(p.id)
  const hasImg=p.camera&&f?.url
  const matchedBatch=state.queue.find(q=>q.printerId===p.id&&q.status==='PRINTING')||state.queue.find(q=>q.printerId===p.id)
  const nozzleStr=(p.nozzle||[]).filter(v=>v!=null).map((v,i)=>`${Math.round(v)}°${p.targets?.[i]!=null?' / '+Math.round(p.targets[i])+'°':''}`).join(' · ')||'—'
  const bedStr=p.bed!=null?`${Math.round(p.bed)}°${p.bedTarget!=null?' / '+Math.round(p.bedTarget)+'°':''}`:'—'
  const filamentStr=(p.slots||[]).map(s=>s.material).filter(Boolean).join(', ')||(matchedBatch?.material||'—')
  const isPaused=p.state==='PAUSED'

  host.innerHTML=`
    <button type="button" class="back-link" data-nav-view="overview">← Quay lại Tổng quan</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(p.name)}</h1>
        <p class="page-subtitle">
          ${matchedBatch?`Lô ${esc(matchedBatch.batchCode)} · `:''}${esc(p.job||p.model)}${p.group?' · '+esc(p.group):''}${p.lanHost?' · '+esc(p.lanHost):''}
        </p>
      </div>
      <div class="page-actions">
        <span class="pill ${st.cls}"><span class="pill-dot"></span>${esc(st.label)}</span>
        ${isSuper()&&p.managed?`<button type="button" class="btn btn-ghost btn-sm" data-edit-printer="${esc(p.id)}">Sửa cấu hình</button>`:''}
      </div>
    </div>

    <div class="split-2">
      <div class="stack-form">
        <div class="card">
          <div class="detail-camera">
            ${p.camera?`<img data-cam-id="${esc(p.id)}" src="${hasImg?esc(f.url):''}" alt="${esc(p.name)}" ${hasImg?'':'hidden'}>`:''}
            <div class="thumb-placeholder" ${hasImg?'hidden':''}>
              ${printerVisualSvg(p.model)}
              <span class="small muted">${p.model==='A1'?'Camera Bambu Lab A1 chưa hỗ trợ trong bản hiện tại':(p.camera?'Đang chờ khung hình mới từ dotoaicloud02…':'Máy chưa bật camera')}</span>
            </div>
            <div class="cam-overlay-bl">
              <span class="cam-time-badge" data-cam-time="${esc(p.id)}">${f?.capturedAt?'Ảnh cuối lúc '+fmtTime(f.capturedAt):'Chế độ chỉ giám sát'}</span>
            </div>
            ${p.camera?`<div class="cam-overlay-br">
              <button type="button" class="cam-expand-btn" data-expand-cam="${esc(p.id)}" aria-label="Phóng to camera">⛶</button>
            </div>`:''}
          </div>
          <div class="modal-actions mt-12">
            ${canOperate()?`<button type="button" class="btn btn-ghost btn-sm" data-report-alert="${esc(p.id)}">⚠ Báo cáo bất thường</button>`:''}
            <button type="button" class="btn btn-soft btn-sm" data-nav-view="cameras">Mở tường Camera</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>Lịch sử bản ghi gần đây</span>
            <span class="small muted">${state.printerHistory.length} mẫu</span>
          </div>
          ${state.printerHistory.length?`<div class="history-list">
            ${state.printerHistory.slice(0,12).map(h=>`<div class="history-row">
              <strong>${esc(h.state)}</strong>
              <span class="muted">${esc(h.job||'—')}</span>
              <span>${h.percent!=null?h.percent+'%':'—'}</span>
              <span class="small muted">${fmtTime(h.at)}</span>
            </div>`).join('')}
          </div>`:'<p class="muted small">Chưa có lịch sử telemetry cho máy in này.</p>'}
        </div>
      </div>

      <aside class="card">
        <h2 class="card-title">Tiến độ in</h2>
        <div class="big-pct-row">
          <span class="big-pct">${p.percent!=null?p.percent+'%':'—'}</span>
          <span class="muted">${p.layer!=null&&p.layers!=null?`Lớp ${p.layer} / ${p.layers}`:'Chưa có dữ liệu lớp'}</span>
        </div>
        <progress class="bar bar-lg ${st.bar}" value="${p.percent??0}" max="100"></progress>

        ${alert?`<div class="mt-16">
          <button type="button" class="btn btn-soft-danger btn-block" data-open-alert="${esc(alert.id||'')}" data-alert-printer="${esc(p.id)}">
            ⚠ ${esc(alert.title)} — Xem cảnh báo
          </button>
        </div>`:''}

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Tệp đang in</span><span class="kv-val">${esc(p.job||'—')}</span></div>
          <div class="kv-row"><span class="kv-key">Còn lại</span><span class="kv-val">${fmtDuration(p.remaining)}</span></div>
          <div class="kv-row"><span class="kv-key">Dự kiến xong</span><span class="kv-val">${fmtEtaClock(p.remaining)}</span></div>
          <div class="kv-row"><span class="kv-key">Đầu phun / Mục tiêu</span><span class="kv-val">${esc(nozzleStr)}</span></div>
          <div class="kv-row"><span class="kv-key">Bàn in / Mục tiêu</span><span class="kv-val">${esc(bedStr)}</span></div>
          <div class="kv-row"><span class="kv-key">Buồng in</span><span class="kv-val">${p.chamber!=null?Math.round(p.chamber)+'°C':'—'}</span></div>
          <div class="kv-row"><span class="kv-key">Nhựa đang nạp</span><span class="kv-val">${esc(filamentStr)}</span></div>
          <div class="kv-row"><span class="kv-key">Cập nhật cuối</span><span class="kv-val">${fmtTime(p.at)}</span></div>
        </div>

        <div class="action-bar-detail">
          <button type="button" class="btn btn-primary" data-cmd-confirm="${isPaused?'resumePrint':'pausePrint'}" data-cmd-printer="${esc(p.id)}">
            ${isPaused?'Tiếp tục in':'Tạm dừng'}
          </button>
          <button type="button" class="btn btn-soft" data-open-skip="${esc(p.id)}">Bỏ qua mẫu</button>
        </div>
        <button type="button" class="btn btn-soft-danger btn-block mt-12" data-cmd-confirm="cancelPrint" data-cmd-printer="${esc(p.id)}">Hủy lô in</button>
        <p class="alert-note">Mọi lệnh điều khiển đều qua kiểm tra quyền &amp; xác minh thiết bị trên server.</p>
      </aside>
    </div>
  `
}

/* ============================================================
   PAGE 7: COMMAND CONFIRMATION DIALOG
   ============================================================ */
function openCommandConfirm(printerId,action){
  const p=state.printers.find(x=>x.id===printerId)
  if(!p)return
  const meta={
    pausePrint:{title:'Tạm dừng in?',desc:`Máy ${p.name} sẽ tạm dừng bản in hiện tại nếu thiết bị đã được xác minh lệnh.`,cta:'Tạm dừng',danger:false},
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

async function executeCommand(printerId,action,objects){
  const fb=$('cmd-modal-result')
  try{
    await api('/api/command',{id:printerId,action,...(objects?{objects}:{})})
    toast('Lệnh đã được gửi.','ok')
    $('command-dialog')?.close()
  }catch(err){
    const code=err.data?.error||err.message
    const msg=code==='UNVERIFIED'
      ? 'An toàn: Lệnh đã ghi nhật ký kiểm toán nhưng bị khóa (UNVERIFIED — chưa mở điều khiển máy in thật).'
      : (code==='DENIED'?'Tài khoản hiện tại không có quyền gửi lệnh này (DENIED — đã ghi nhật ký).':'Không thể gửi lệnh: '+code)
    if(fb){fb.textContent=msg;fb.className='form-feedback error';fb.hidden=false}
    toast(msg,'warn')
  }
}

/* ============================================================
   PAGE 8: SKIP OBJECTS PLATE VIEW (CHỌN MẪU CẦN BỎ QUA)
   ============================================================ */
function renderSkipObjects(){
  const host=$('view-skip-objects')
  const p=state.printers.find(x=>x.id===state.selectedPrinterId)
  if(!p){setView('overview');return}
  const matchedQueue=state.queue.find(q=>q.printerId===p.id&&q.status==='PRINTING')||state.queue.find(q=>q.printerId===p.id)
  const matchedModel=matchedQueue?.modelId?state.models.find(m=>m.id===matchedQueue.modelId):null
  const totalSlots=Math.max(4,Math.min(16,matchedModel?.partsPerPlate||12))
  const slots=Array.from({length:totalSlots},(_,i)=>'#'+String(i+1).padStart(2,'0'))
  const selected=[...state.skipSelection]
  const remaining=totalSlots-selected.length
  const canConfirm=selected.length>0&&remaining>=1

  host.innerHTML=`
    <button type="button" class="back-link" data-open-printer="${esc(p.id)}">← Quay lại ${esc(p.name)}</button>
    <div class="page-head">
      <div>
        <h1 class="page-title">Chọn mẫu cần bỏ qua</h1>
        <p class="page-subtitle">${esc(p.name)} · ${esc(p.job||'Chưa có bản in')} · Chạm vào từng mẫu trên bàn in để đánh dấu bỏ qua.</p>
      </div>
    </div>

    <div class="split-2">
      <div class="bed-stage">
        <div class="bed-edge-label">Mặt sau bàn in</div>
        <div class="bed-grid">
          ${slots.map(code=>{
            const sel=state.skipSelection.has(code)
            return `<button type="button" class="bed-obj ${sel?'selected':''}" data-toggle-skip="${esc(code)}">
              <span class="bed-obj-code">${esc(code)}</span>
              <span class="bed-obj-tag">${sel?'Đã chọn':'Đang in'}</span>
            </button>`
          }).join('')}
        </div>
        <div class="bed-edge-label">Mặt trước bàn in</div>
      </div>

      <aside class="card">
        <h2 class="card-title">Bỏ qua ${selected.length} trong ${totalSlots} mẫu?</h2>
        <p class="small muted">Không thể bỏ qua tất cả mẫu trên bàn in. Nếu toàn bộ bàn in lỗi, hãy dùng chức năng Hủy lô in.</p>

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Mẫu đã chọn bỏ qua</span><span class="kv-val">${selected.length} mẫu</span></div>
          <div class="kv-row"><span class="kv-key">Tiếp tục in</span><span class="kv-val">${remaining} mẫu</span></div>
          <div class="kv-row"><span class="kv-key">Xác minh ánh xạ firmware</span><span class="kv-val"><span class="pill pill-warn">Chưa xác minh</span></span></div>
        </div>

        ${selected.length?`<div class="tag-list">
          ${selected.map(c=>`<span class="pill pill-warn">${esc(c)} · Đã chọn</span>`).join('')}
        </div>`:''}

        <div class="stack-form mt-20">
          <button type="button" class="btn btn-primary btn-block" id="skip-confirm-btn" data-exec-skip="${esc(p.id)}" ${canConfirm?'':'disabled'}>
            Xác nhận bỏ qua ${selected.length} mẫu
          </button>
          <button type="button" class="btn btn-ghost btn-block" data-clear-skip="1" ${selected.length?'':'disabled'}>Bỏ chọn tất cả</button>
        </div>
        <p class="alert-note">Lệnh skipObjects sẽ được gửi qua /api/command để kiểm tra an toàn &amp; ghi nhật ký.</p>
      </aside>
    </div>
  `
}

/* ============================================================
   PAGE 5: CAMERA WALL (CAMERA XƯỞNG IN)
   ============================================================ */
function renderCameras(){
  const host=$('view-cameras')
  const cams=state.printers.filter(p=>p.camera)
  const a1Count=state.printers.filter(p=>p.model==='A1').length
  const perPage=state.cameraLayout==='grid3'?9:(state.cameraLayout==='grid2'?4:3)
  const totalPages=Math.max(1,Math.ceil(cams.length/perPage))
  if(state.cameraPage>=totalPages)state.cameraPage=0
  const slice=cams.slice(state.cameraPage*perPage,(state.cameraPage+1)*perPage)

  const tileHtml=(p,featured=false)=>{
    const f=state.camFrames.get(p.id)
    const hasImg=Boolean(f?.url)
    const st=statusMeta(p)
    return `<div class="cam-tile ${featured?'featured':''}">
      <img data-cam-id="${esc(p.id)}" src="${hasImg?esc(f.url):''}" alt="${esc(p.name)}" ${hasImg?'':'hidden'}>
      <div class="thumb-placeholder" ${hasImg?'hidden':''}>
        ${printerVisualSvg(p.model)}
        <span class="small muted">Đang lấy khung hình JPEG từ dotoaicloud02…</span>
      </div>
      <div class="cam-overlay-tl">
        <span class="cam-name-badge">${esc(p.name)}</span>
        <span class="pill ${st.cls}">${esc(st.label)}</span>
      </div>
      <div class="cam-overlay-bl">
        <span class="cam-time-badge" data-cam-time="${esc(p.id)}">${f?.capturedAt?'Ảnh cuối lúc '+fmtTime(f.capturedAt):'Đang chờ khung hình'}</span>
      </div>
      <div class="cam-overlay-br">
        <button type="button" class="cam-expand-btn" data-open-printer="${esc(p.id)}" title="Chi tiết máy">i</button>
        <button type="button" class="cam-expand-btn" data-expand-cam="${esc(p.id)}" title="Phóng to">⛶</button>
      </div>
    </div>`
  }

  let bodyHtml=''
  if(!slice.length){
    bodyHtml=`<div class="empty-state">
      <h3>Chưa có camera nào được bật hoặc cấp quyền</h3>
      <p class="muted">Flashforge Creator 5 / 5 Pro hỗ trợ ảnh MJPEG qua dotoaicloud02. Tài khoản cần cờ camera: true.</p>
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
          Đang theo dõi ${cams.length} camera Flashforge${a1Count?` · Camera Bambu Lab A1 (${a1Count} máy) chưa hỗ trợ trong bản hiện tại`:' · Camera Bambu Lab A1 chưa hỗ trợ trong bản hiện tại'}.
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
}

function openCameraModal(printerId){
  const p=state.printers.find(x=>x.id===printerId)
  if(!p)return
  const f=state.camFrames.get(printerId)
  $('entity-dialog-title').textContent=p.name
  $('entity-dialog-sub').textContent=`${p.model} · ${f?.capturedAt?'Ảnh cuối lúc '+fmtTime(f.capturedAt):'Đang cập nhật'}`
  $('entity-dialog-body').innerHTML=`
    <div class="detail-camera">
      <img data-cam-id="${esc(p.id)}" src="${f?.url?esc(f.url):''}" alt="${esc(p.name)}" ${f?.url?'':'hidden'}>
      <div class="thumb-placeholder" ${f?.url?'hidden':''}>${printerVisualSvg(p.model)}</div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close="entity-dialog">Đóng</button>
      <button type="button" class="btn btn-primary" data-close="entity-dialog" data-open-printer="${esc(p.id)}">Xem chi tiết máy</button>
    </div>
  `
  $('entity-dialog').showModal()
  void fetchCameraFrame(printerId)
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
  const frame=sel?state.camFrames.get(sel.printerId):null
  const hasImg=Boolean(printer?.camera&&frame?.url)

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
            ${printer?.camera?`<img data-cam-id="${esc(sel.printerId)}" src="${hasImg?esc(frame.url):''}" alt="${esc(printer?.name||sel.printerId)}" ${hasImg?'':'hidden'}>`:''}
            <div class="thumb-placeholder" ${hasImg?'hidden':''}>
              ${printerVisualSvg(printer?.model||'Creator 5 Pro')}
              <span class="small muted">${printer?.camera?'Đang tải ảnh gần nhất của máy in…':'Máy không có camera trực tiếp'}</span>
            </div>
            <div class="cam-overlay-tl">
              <span class="cam-name-badge">${esc(printer?.name||sel.printerId)}</span>
            </div>
            <div class="cam-overlay-bl">
              <span class="cam-time-badge" data-cam-time="${esc(sel.printerId)}">${frame?.capturedAt?'Ảnh gần nhất lúc '+fmtTime(frame.capturedAt):'Phát hiện lúc '+fmtTime(sel.createdAt)}</span>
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
function getEditingModel(){
  if(state.modelDraft)return state.modelDraft
  if(state.editingModelId==='__new__'){
    return {id:'',sku:'',name:'',version:1,fileName:'mau_moi.3mf',targetModel:'Creator 5 Pro',material:'PETG Đen',nozzleMm:0.4,layerMm:0.16,partsPerPlate:12,gramsEstimate:160,printMinutes:240,splitObjects:true,notes:''}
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
          <p class="page-subtitle">Cấu hình máy đích, nhựa, đầu phun, chiều cao lớp và kiểm tra quy tắc cắt lớp trước khi đưa vào hàng đợi.</p>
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
          </div>`:'<p class="small muted">Nhấn "Cắt lớp và xem trước" để xác thực tên tệp, đầu phun, vật liệu và ước tính thời gian in.</p>'}
        </div>

        <form id="model-editor-form" class="card stack-form" data-model-id="${esc(editing.id||'')}">
          <h2 class="card-title">Cấu hình mẫu &amp; thông số in</h2>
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
              <label for="mf-file">Tên tệp (.3mf / .stl / .step)</label>
              <input id="mf-file" name="fileName" value="${esc(editing.fileName)}" placeholder="boc_chan_28mm.3mf" required>
            </div>
            <div class="field">
              <label for="mf-target">Máy đích</label>
              <select id="mf-target" name="targetModel">
                <option value="Creator 5 Pro" ${editing.targetModel==='Creator 5 Pro'?'selected':''}>Flashforge Creator 5 Pro</option>
                <option value="Creator 5" ${editing.targetModel==='Creator 5'?'selected':''}>Flashforge Creator 5</option>
                <option value="A1" ${editing.targetModel==='A1'?'selected':''}>Bambu Lab A1</option>
              </select>
            </div>
          </div>

          <div class="field-row-3">
            <div class="field">
              <label for="mf-material">Cấu hình nhựa</label>
              <input id="mf-material" name="material" value="${esc(editing.material)}" placeholder="PETG Đen" required>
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
            ${canOperate()?`<button type="button" class="btn btn-ghost" data-slice-preview="1">Cắt lớp và xem trước</button>
            <button type="submit" class="btn btn-soft">Lưu kho mẫu</button>
            <button type="button" class="btn btn-primary" data-model-to-queue="1">Đưa vào hàng đợi</button>`:''}
          </div>
        </form>
      </div>
    `
    return
  }

  host.innerHTML=`
    <div class="page-head">
      <div>
        <h1 class="page-title">Kho mẫu 3D</h1>
        <p class="page-subtitle">Quản lý tệp mẫu .3mf / .stl, cấu hình nhựa chuẩn và chuẩn bị bàn in đưa vào hàng đợi.</p>
      </div>
      <div class="page-actions">
        ${canOperate()?`<button type="button" class="btn btn-primary" data-new-model="1">+ Chuẩn bị tệp in</button>`:''}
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
          <button type="button" class="btn btn-soft btn-sm" data-open-model="${esc(m.id)}">Chuẩn bị tệp</button>
          ${canOperate()?`<button type="button" class="btn btn-primary btn-sm" data-quick-queue-model="${esc(m.id)}">Đưa vào hàng đợi</button>`:''}
        </div>
      </article>`).join('')}
    </div>`:`<div class="empty-state">
      <h3>Kho mẫu đang trống</h3>
      <p class="muted">Lưu sẵn cấu hình tệp .3mf/.stl, loại nhựa và số mẫu trên bàn in để tạo lô sản xuất nhanh.</p>
      ${canOperate()?`<button type="button" class="btn btn-primary" data-new-model="1">+ Chuẩn bị tệp in đầu tiên</button>`:''}
    </div>`}
  `
}

function readModelForm(){
  const form=$('model-editor-form')
  if(!form)return null
  return {
    id:form.dataset.modelId||undefined,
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
          <strong>Chế độ an toàn máy in</strong>
          <div class="small muted">Tất cả lệnh điều khiển bị khóa cho đến khi hoàn tất xác minh thiết bị</div>
        </div>
        <span class="pill pill-primary">Chỉ giám sát</span>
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
  if(el.dataset.kpiFilter){state.overviewFilter=el.dataset.kpiFilter;renderOverview();return}
  if(el.dataset.goAddPrinter){startAddPrinter();return}
  if(el.dataset.cancelPrinterForm){state.printerFormMode=null;renderPrinters();return}
  if(el.dataset.editPrinter){startEditPrinter(el.dataset.editPrinter);return}
  if(el.dataset.testLan){await runLanProbe();return}
  if(el.dataset.openSkip){setView('skip-objects',{printerId:el.dataset.openSkip});return}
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
    await executeCommand(el.dataset.execSkip,'skipObjects',[...state.skipSelection])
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

  if(el.dataset.newModel){state.editingModelId='__new__';state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.openModel){state.editingModelId=el.dataset.openModel;state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.closeModelEditor){state.editingModelId=null;state.modelDraft=null;state.sliceResult=null;renderModels();return}
  if(el.dataset.slicePreview){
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
  if(tEl.id==='pf-model'){
    readPrinterForm()
    if(state.printerFormData.model==='A1')state.printerFormData.camera=false
    renderPrinters()
    return
  }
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
  if(form.id==='login-form'){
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

  if(form.id==='password-form'){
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

  if(form.id==='printer-page-form'){
    ev.preventDefault()
    const f=readPrinterForm()
    const errEl=$('pf-error')
    errEl.hidden=true
    $('pf-save-btn').disabled=true
    try{
      const payload={
        id:f.id||undefined,name:f.name,model:f.model,group:f.group,camera:f.camera,
        host:f.host,serial:f.serial,code:f.code,ca:f.ca,serverName:f.serverName
      }
      if(state.printerFormMode==='edit'){
        await api('/api/printers/update',payload)
        toast(`Đã cập nhật máy in ${f.name}.`,'ok')
      }else{
        await api('/api/printers',payload)
        toast(`Đã thêm máy in ${f.name} và đồng bộ tới dotoaicloud02.`,'ok')
      }
      state.printerFormMode=null
      await refreshAllData()
    }catch(err){
      const map={
        INVALID_LAN_CONFIG:'Thông số LAN chưa hợp lệ (cần IP nội bộ 10.x / 172.16-31.x / 192.168.x và đủ mã xác thực).',
        PRINTER_EXISTS:'Mã định danh máy in này đã tồn tại.'
      }
      errEl.textContent=map[err.data?.error]||('Không thể lưu máy in: '+err.message)
      errEl.hidden=false
    }finally{const b=$('pf-save-btn');if(b)b.disabled=false}
    return
  }

  if(form.id==='queue-create-form'){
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

  if(form.id==='queue-update-form'){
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

  if(form.id==='model-editor-form'){
    ev.preventDefault()
    const payload=readModelForm()
    try{
      if(payload.id){
        await api('/api/models/update',payload)
        toast('Đã cập nhật mẫu 3D.','ok')
      }else{
        const r=await api('/api/models',payload)
        state.editingModelId=r.model?.id||null
        toast('Đã lưu mẫu vào Kho mẫu.','ok')
      }
      state.modelDraft=null
      state.models=await api('/api/models')
      renderModels()
    }catch(err){toast('Không thể lưu mẫu: '+err.message,'error')}
    return
  }

  if(form.id==='spool-create-form'){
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

  if(form.id==='maint-create-form'){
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

setInterval(()=>{
  if(state.session){
    pollVisibleCameras()
    api('/api/alerts').then(r=>{state.alerts=r;updateAlertBadges()}).catch(()=>{})
  }
},6000)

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
