const $=id=>document.getElementById(id)
const vocabulary={
 brandSub:['Giám sát xưởng in 3D thời gian thực','Real-time 3D print farm monitoring'],
 production:['Sản xuất','Production'],spool:['Nhập cuộn','Register spool'],batch:['Ghi nhận lô','Record batch'],schedule:['Lên lịch','Schedule'],finishTask:['Đã bảo trì','Mark serviced'],
 sku:['Mã SKU','SKU'],price:['Giá mua ₫','Price VND'],grams:['Khối lượng (g)','Weight (g)'],low:['Báo sắp hết (g)','Low (g)'],
 reel:['Mã cuộn','Spool ID'],good:['Đạt','Good'],failed:['Lỗi','Rejected'],skipped:['Bỏ qua','Skipped'],electricity:['Điện','Power'],depreciation:['Khấu hao','Depreciation'],labor:['Nhân công','Labor'],parts:['Phụ kiện','Parts'],packaging:['Bao bì','Packaging'],rejects:['Phí lỗi bổ sung','Other loss'],printer:['Máy','Printer'],task:['Công việc','Task'],due:['Hạn','Due date'],expense:['Chi phí','Expense'],save:['Lưu','Save'],today:['Hôm nay','Today'],unit:['Giá vốn/đạt','Unit cost'],replace:['In bù','Reprint'],invalid:['Chưa xác nhận lưu. Kiểm tra dữ liệu và tải lại trước khi thử tiếp.','Save unconfirmed. Refresh before retrying.'],
 login:['Đăng nhập','Sign in'],loginSubtitle:['Đăng nhập để theo dõi trạng thái máy in và sản xuất.','Sign in to monitor printer status and production.'],
 signingIn:['Đang đăng nhập…','Signing in…'],
 account:['Tài khoản','Account'],password:['Mật khẩu','Password'],logout:['Đăng xuất','Sign out'],
 switchAccount:['Đổi tài khoản','Switch account'],switchPrompt:['Đăng nhập bằng tài khoản khác.','Sign in with another account.'],
 changePassword:['Đổi mật khẩu','Change password'],
 changePasswordHelp:['Mật khẩu tối thiểu 6 ký tự. Sau khi đổi, các phiên đăng nhập khác của tài khoản này sẽ tự động đóng.','At least 6 characters. Changing your password signs out other active sessions for this account.'],
 currentPassword:['Mật khẩu hiện tại','Current password'],
 newPassword:['Mật khẩu mới','New password'],
 confirmPassword:['Xác nhận mật khẩu mới','Confirm new password'],
 updatePassword:['Cập nhật mật khẩu','Update password'],
 passwordTooShort:['Mật khẩu mới cần tối thiểu 6 ký tự.','New password must be at least 6 characters.'],
 passwordMismatch:['Mật khẩu xác nhận chưa khớp.','Confirmation password does not match.'],
 passwordSame:['Mật khẩu mới phải khác mật khẩu hiện tại.','New password must differ from current password.'],
 passwordWrong:['Mật khẩu hiện tại không đúng.','Current password is incorrect.'],
 passwordSaved:['Đã cập nhật mật khẩu thành công.','Password updated successfully.'],
 pwdHintShort:['Cần thêm ký tự (tối thiểu 6)','Needs at least 6 characters'],
 pwdHintOk:['Độ dài hợp lệ','Valid length'],
 pwdHintStrong:['Độ dài tốt (≥ 12 ký tự)','Strong length (12+ chars)'],
 close:['Đóng','Close'],refresh:['Làm mới','Refresh'],loading:['Đang tải…','Loading…'],
 addPrinter:['Thêm máy in','Add printer'],
 addPrinterSubtitle:['Nhập IP LAN, Serial và Check Code để dotoaicloud02 tự kết nối máy in, hoặc duyệt máy đã chuẩn bị sẵn.','Enter LAN IP, Serial & Check Code for dotoaicloud02 auto-connect, or approve staged printers.'],
 tabGateway:['Từ Gateway (staged)','From Gateway (staged)'],tabManual:['Thêm máy in (LAN)','Add printer (LAN)'],
 gatewayPrinter:['Máy in đã chuẩn bị trên Gateway','Printer prepared on the Gateway'],
 enrollmentHelp:['Nếu bạn đã khai báo sẵn máy trên server02.json với enrollFromDashboard: true, chọn máy để duyệt tại đây.','If you pre-staged a printer in server02.json with enrollFromDashboard: true, approve it here.'],
 manualHelp:['Điền thông tin máy in và thông số LAN. dotoaicloud02 (cùng lớp mạng LAN) sẽ tự động nhận cấu hình qua Tailscale và kết nối máy in trong vài giây.','Fill in printer info and LAN credentials. dotoaicloud02 (same LAN) will automatically pull the config over Tailscale and connect within seconds.'],
 lanSectionTitle:['Kết nối mạng LAN qua dotoaicloud02','LAN connection via dotoaicloud02'],
 lanHintA1:['Bambu Lab A1 (LAN Only Mode) chỉ cần Địa chỉ IP LAN và Access Code (8 ký tự trên màn hình máy in).','Bambu Lab A1 (LAN Only Mode) only requires LAN IP and Access Code (8 digits on the printer screen).'],
 lanHintFlashforge:['Flashforge Creator 5 / 5 Pro (LAN Mode :8898) yêu cầu đủ IP LAN, Số Serial (SN) và Check Code để xác thực API cục bộ.','Flashforge Creator 5 / 5 Pro (LAN Mode :8898) requires LAN IP, Serial Number (SN), and Check Code for its local HTTP API.'],
 a1Advanced:['Tùy chọn nâng cao cho Bambu A1 (Serial / CA — không bắt buộc)','Advanced Bambu A1 options (Serial / CA — optional)'],
 lanSerialOptional:['Số Serial (tùy chọn — tự nhận từ chứng chỉ máy in)','Serial number (optional — auto-detected from printer cert)'],
 lanCodeA1:['Access Code (Bambu LAN Only Mode)','Access Code (Bambu LAN Only Mode)'],
 lanCodeFlashforge:['Check Code (Flashforge LAN Mode)','Check Code (Flashforge LAN Mode)'],
 lanEditSaved:['Đã lưu cấu hình LAN mã hóa. Để trống Mã kết nối nếu muốn giữ nguyên mã cũ.','Encrypted LAN credentials saved. Leave Access Code blank to keep the existing code.'],
 lanEditEmpty:['Chưa có thông số LAN trên Central. Nhập thông số bên dưới để dotoaicloud02 tự kết nối.','No LAN credentials stored yet. Enter settings below for dotoaicloud02 auto-connect.'],
 lanHost:['Địa chỉ IP LAN','LAN IP address'],
 lanSerial:['Số Serial (SN)','Serial number (SN)'],
 lanCode:['Mã kết nối (Check Code / Access Code)','Check Code / LAN Access Code'],
 lanCodeEdit:['Mã kết nối mới (để trống nếu giữ nguyên)','New Check / Access Code (leave blank to keep)'],
 lanCa:['Chứng chỉ CA (/certs/... hoặc dán PEM — tùy chọn)','CA cert (/certs/... or paste PEM — optional)'],
 lanServerName:['TLS Server Name (tùy chọn)','TLS Server Name (optional)'],
 lanSecurityNote:['Mã kết nối được mã hóa AES-256-GCM lưu trên Central, không hiển thị lại ra trình duyệt và chỉ gửi qua đường riêng Tailscale tới dotoaicloud02.','Credentials are encrypted with AES-256-GCM on Central, never exposed back to browsers, and synced privately over Tailscale to dotoaicloud02.'],
 invalidLanConfig:['Thông số LAN chưa hợp lệ: cần IP nội bộ (192.168.x / 10.x / 172.16-31.x), Mã kết nối (và Serial với Flashforge).','Invalid LAN settings: requires private IPv4 (192.168.x / 10.x / 172.16-31.x), Access Code (plus Serial for Flashforge).'],
 printerCreatedLan:['Đã thêm máy in và đồng bộ cấu hình LAN tới dotoaicloud02. Dữ liệu sẽ hiện sau vài giây.','Printer added and synced to dotoaicloud02. Readings will appear shortly.'],
 printerName:['Tên máy in','Printer name'],printerId:['Mã máy (ID)','Printer ID'],
 printerIdHint:['Tự tạo từ tên máy (chữ thường, số, - hoặc _)','Auto-generated from name (lowercase, digits, - or _)'],
 printerGroup:['Nhóm / Khu vực','Group / Zone'],
 cameraOption:['Bật camera MJPEG','Enable MJPEG camera'],
 cameraUnsupportedA1:['Bambu Lab A1 chưa hỗ trợ luồng camera','Bambu Lab A1 camera stream is not supported yet'],
 confirmAdd:['Xác nhận thêm','Confirm & add'],
 createPrinter:['Thêm & kết nối máy in','Add & connect printer'],
 editPrinter:['Chỉnh sửa máy in','Edit printer'],
 edit:['Sửa','Edit'],
 archivePrinter:['Ẩn máy khỏi Dashboard','Remove from Dashboard'],
 archiveHelp:['Máy sẽ ngừng hiển thị trên Dashboard và ngừng thu dữ liệu mới. Lịch sử sự kiện cũ vẫn được giữ trong cơ sở dữ liệu.','Stops displaying and collecting new readings while preserving historical database records.'],
 removePrinter:['Xóa khỏi Dashboard','Remove printer'],
 confirmRemove:['Xác nhận xóa','Confirm removal'],
 gatewaySnippetTitle:['Cấu hình mẫu cho Gateway 02 (server02.json)','Sample Gateway 02 config (server02.json)'],
 copyJson:['Sao chép JSON','Copy JSON'],copied:['Đã sao chép JSON','JSON copied'],
 selectPrinter:['Chọn máy in','Select a printer'],noEnrollment:['Gateway không còn máy chờ thêm.','There are no more printers waiting on the Gateway.'],
 noInventory:['Chưa nhận danh sách máy chờ từ Gateway. Bạn có thể chuyển sang tab Đăng ký thủ công.','No staged printers reported by Gateway yet. You can switch to Manual registration.'],
 enrolled:['Đã thêm máy in. Dữ liệu sẽ hiện khi Gateway nhận trạng thái.','Printer added. Readings will appear when the Gateway receives them.'],
 printerCreated:['Đã tạo máy in trên Dashboard.','Printer registered on Dashboard.'],
 printerUpdated:['Đã lưu thông tin máy in.','Printer details saved.'],
 printerRemoved:['Đã gỡ máy in khỏi Dashboard.','Printer removed from Dashboard.'],
 printerExists:['Mã máy (ID) này đã tồn tại. Hãy chọn mã khác.','This printer ID already exists. Choose another ID.'],
 invalidPrinterInput:['Kiểm tra lại tên, dòng máy và mã ID (chỉ dùng a-z, 0-9, -, _).','Check printer name, model, and ID (a-z, 0-9, -, _ only).'],
 configManaged:['Máy cấu hình tĩnh trong file JSON không thể sửa tại đây.','Static JSON-configured printers cannot be modified here.'],
 enrollmentUnavailable:['Máy in đã hết thời gian chờ hoặc không còn khả dụng.','This printer is no longer available.'],
 requestFailed:['Không hoàn tất được yêu cầu. Hãy thử lại.','The request could not be completed. Try again.'],
 gatewayConnected:['Gateway kết nối','Gateway online'],
 gatewayWaiting:['Gateway chờ tín hiệu','Gateway offline'],
 gatewayPending:['chờ đồng bộ','pending'],
 title:['Xưởng in 3D','Print farm'],history:['Dữ liệu gần nhất','Recent readings'],all:['Tất cả','All'],
 search:['Tìm tên máy, nhóm, tệp… (phím /)','Search printer, group, file… (press /)'],
 group:['Nhóm','Group'],brand:['Dòng máy','Model'],state:['Trạng thái','State'],
 resetFilters:['Xóa bộ lọc','Clear filters'],
 live:['Đang kết nối trung tâm','Central connected'],lost:['Mất kết nối · Dữ liệu cũ','Disconnected · Stale data'],
 empty:['Không tìm thấy máy in phù hợp với bộ lọc hiện tại.','No printers match your current filters.'],
 emptyTitle:['Không có kết quả','No matching printers'],
 noPrintersTitle:['Chưa có máy in nào','No printers yet'],
 noPrinters:['Thêm máy in từ Gateway hoặc đăng ký thủ công để bắt đầu theo dõi xưởng in.','Add a printer from the Gateway or register one manually to start monitoring.'],
 denied:['Không đăng nhập được. Kiểm tra tài khoản hoặc thử lại sau.','Could not sign in. Check credentials or retry later.'],
 PRINT_NO_JOB:['Chưa có tệp in','No active file'],
 WAITING_TELEMETRY:['Chờ dữ liệu từ Gateway','Waiting for Gateway data'],
 MANAGED_TAG:['Dashboard','Dashboard'],
 PRINTING:['Đang in','Printing'],PAUSED:['Tạm dừng','Paused'],OFFLINE:['Mất kết nối','Offline'],FAILED:['Lỗi','Failed'],
 UNKNOWN:['Chưa rõ','Unknown'],IDLE:['Sẵn sàng','Idle'],COMPLETED:['Hoàn tất','Completed'],CANCELLED:['Đã hủy','Cancelled'],
 HEATING:['Gia nhiệt','Heating'],PREPARING:['Chuẩn bị','Preparing'],CALIBRATING:['Hiệu chỉnh','Calibrating'],MAINTENANCE:['Bảo trì','Maintenance'],
 grid:['Lưới','Grid'],list:['Danh sách','List'],detail:['Chi tiết','Details'],file:['Tệp','File'],left:['Còn lại','Remaining'],layer:['Lớp','Layer'],
 bed:['Bàn in','Bed'],nozzle:['Đầu in','Nozzle'],chamber:['Buồng in','Chamber'],seen:['Nhận lúc','Last update'],
 waiting:['Chưa nhận được ảnh','No recent image'],locked:['Chỉ đọc · Chưa xác minh điều khiển máy thật','Read only · Physical controls unverified'],
 error:['Mã lỗi','Error codes'],material:['Nhựa','Filament'],finish:['Dự kiến xong','Expected finish'],
 noHistory:['Chưa có lịch sử trạng thái.','No reading history yet.']
}

let lang=Number(localStorage.lang==='en'),rows=[],ws,timer,gatewayTimer,list=false,wall=false,page=0,selected,online=false,session=0
let profile,enrollmentRequest,stagedDevices=[],editingPrinter=null,manualIdTouched=false

const t=k=>vocabulary[k]?.[lang]??k
const fmt=n=>n??'—'
const time=v=>v?new Date(v).toLocaleString(lang?'en-GB':'vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—'
const temp=v=>v==null?'—':Math.round(v)+'°C'
const duration=n=>n==null?'—':Math.floor(n/3600)+'h '+Math.floor(n/60)%60+'m'
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined&&txt!==null)e.textContent=txt;if(cls)e.className=cls;return e}
const pins=new Set(JSON.parse(localStorage.pins||'[]'))

function slugify(name){
 return String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase()
  .replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48)
}

function toast(key,tone=''){
 const el=node('div',t(key),'toast'+(tone?' '+tone:''))
 $('toasts').append(el)
 setTimeout(()=>el.remove(),3800)
}

function setBanner(id,key='',tone=''){
 const element=$(id)
 element.dataset.t=key
 element.className='status-banner'+(tone?' '+tone:'')
 element.textContent=key?t(key):''
}

function gatewaySnippet(device){
 const entry={
  id:device.id,
  name:device.name,
  model:device.model,
  ...(device.group?{group:device.group}:{}),
  ...(device.model!=='A1'&&device.cameraEnabled?{camera:true}:{}),
  enrollFromDashboard:true,
  host:'192.168.1.xxx',
  serial:'<PRINTER_SERIAL>',
  code:'<LAN_ACCESS_CODE>',
  ...(device.model==='A1'?{ca:'/certs/bambu-a1.crt',serverName:'<PRINTER_SERIAL>'}:{})
 }
 return JSON.stringify(entry,null,2)
}

function options(id,items,localize=false){
 const e=$(id),prior=e.value
 e.replaceChildren(new Option(t(id),''))
 for(const k of [...new Set(items.filter(Boolean))].sort((a,b)=>a.localeCompare(b)))e.add(new Option(localize?t(k):k,k))
 e.value=[...e.options].some(option=>option.value===prior)?prior:''
}

function updateGroupSuggestions(){
 const listEl=$('group-suggestions')
 listEl.replaceChildren()
 for(const g of new Set(rows.map(p=>p.group).filter(Boolean))){
  const opt=document.createElement('option')
  opt.value=g
  listEl.append(opt)
 }
}

function stateTone(state){
 if(state==='PRINTING')return ''
 if(state==='IDLE'||state==='COMPLETED')return 'info'
 if(['PAUSED','HEATING','PREPARING','CALIBRATING'].includes(state))return 'warn'
 if(state==='FAILED')return 'bad'
 return 'neutral'
}

function translate(){
 document.documentElement.lang=lang?'en':'vi'
 $('language').textContent=lang?'VI':'EN'
 for(const e of document.querySelectorAll('[data-t]'))e.textContent=e.dataset.t?t(e.dataset.t):''
 $('account-label').textContent=profile?.name||t('account')
 $('search').placeholder=t('search')
 $('manual-name').placeholder=lang?'e.g. Creator Pro 01':'VD: Creator Pro 01'
 $('manual-group').placeholder=lang?'e.g. Shelf A':'VD: Kệ A'
 $('manual-host').placeholder='192.168.1.50'
 $('manual-serial').placeholder='SN12345678'
 $('manual-code').placeholder=lang?'8-digit code on printer LCD':'Mã kết nối trên màn hình máy in'
 $('manual-ca').placeholder='/certs/bambu-a1.crt'
 $('editor-host').placeholder='192.168.1.50'
 $('editor-serial').placeholder='SN12345678'
 $('editor-code').placeholder=lang?'Leave blank to keep existing code':'Để trống nếu giữ nguyên mã cũ'
 $('editor-ca').placeholder='/certs/bambu-a1.crt'
 $('enrollment-group').placeholder=lang?'e.g. Shelf A':'VD: Kệ A'
 options('state',Object.keys(vocabulary).filter(k=>k===k.toUpperCase()&&!k.includes('_')),true)
 updateCameraOptionState('manual',$('manual-model').value)
 if(editingPrinter)updateCameraOptionState('editor',editingPrinter.model)
 updatePasswordStrength()
 renderGatewayPill(lastGatewayReport)
 renderStagedCards()
 render()
}

function detail(p){
 $('details-title').textContent=p.name
 const badge=$('details-badge')
 badge.textContent=t(p.state)
 badge.className='tag '+stateTone(p.state)
 $('details-edit').hidden=!(profile?.canAddPrinters&&p.managed)

 const camBox=$('details-camera')
 if(p.camera){
  camBox.hidden=false
  if(!cameras.has('detail:'+p.id)){
   const frame=node('div','','camera-frame')
   const img=new Image()
   img.alt=t('waiting')
   frame.append(img)
   camBox.replaceChildren(frame)
   cameras.set('detail:'+p.id,img)
   void refresh(p.id,img,'detail:'+p.id)
  }
 }else{
  release('detail:'+p.id)
  camBox.hidden=true
  camBox.replaceChildren()
 }

 const dl=node('dl','')
 const entries={
  printerId:p.id,
  brand:p.model,
  printerGroup:p.group||'—',
  ...(p.lanHost?{lanHost:p.lanHost}:{}),
  ...(p.lanSerial?{lanSerial:p.lanSerial}:{}),
  state:t(p.state),
  file:p.job||t('PRINT_NO_JOB'),
  layer:p.layer!=null||p.layers!=null?fmt(p.layer)+' / '+fmt(p.layers):'—',
  left:duration(p.remaining),
  finish:p.remaining!=null&&p.at?time(p.at+p.remaining*1000):'—',
  nozzle:p.nozzle?.length?p.nozzle.map((v,i)=>temp(v)+' / '+temp(p.targets?.[i])).join(' · '):'—',
  bed:temp(p.bed)+' / '+temp(p.bedTarget),
  chamber:temp(p.chamber),
  material:p.slots?.length?p.slots.map(s=>[s.id,s.material,s.color].filter(Boolean).join(' ')).join(', '):'—',
  error:[...(p.errors||[]),...(p.flags||[])].join(', ')||'—',
  seen:p.at?time(p.at):t('WAITING_TELEMETRY')
 }
 for(const [k,v] of Object.entries(entries))dl.append(node('dt',t(k)),node('dd',v))
 $('info').replaceChildren(dl,node('small',t('locked'),'lock-note'))
}

async function openDetail(p){
 selected=p.id
 $('details-title').textContent=p.name
 detail(p)
 $('records').replaceChildren(node('p',t('loading'),'muted'))
 $('details').showModal()
 const r=await fetch('/api/printers/'+p.id+'/history')
 const readings=r.ok?await r.json():[]
 if(selected!==p.id)return
 $('records').replaceChildren()
 if(!readings.length){$('records').append(node('p',t('noHistory'),'muted'));return}
 for(const x of readings){
  const row=node('div','','record-row')
  row.append(
   node('span',time(x.at),'muted'),
   node('span',t(x.state),'tag '+stateTone(x.state)),
   node('strong',x.percent==null?'—':x.percent+'%')
  )
  $('records').append(row)
 }
}

const cameras=new Map()
function release(key){
 const img=cameras.get(key)
 if(img?.src)URL.revokeObjectURL(img.src)
 cameras.delete(key)
}
async function refresh(id,img,mapKey=id){
 if(img.busy||document.hidden)return
 img.busy=true
 try{
  const r=await fetch('/camera/'+id)
  if(r.status!==200)throw Error()
  const b=await r.blob()
  if(cameras.get(mapKey)!==img)return
  if(img.src)URL.revokeObjectURL(img.src)
  img.src=URL.createObjectURL(b)
 }catch{
  if(img.src)URL.revokeObjectURL(img.src)
  img.removeAttribute('src')
  img.alt=t('waiting')
 }finally{img.busy=false}
}
setInterval(()=>{
 for(const [key,img] of cameras){
  const id=key.startsWith('detail:')?key.slice(7):key
  void refresh(id,img,key)
 }
},2500)

function render(){
 $('connection').textContent=t(online?'live':'lost')
 $('connection').className='status-pill '+(online?'live':'bad')

 const activeState=$('state').value
 $('stats').replaceChildren()
 for(const state of ['all','PRINTING','IDLE','PAUSED','FAILED','OFFLINE']){
  const btn=node('button','','kpi-card'+((state==='all'&&!activeState)||activeState===state?' active':''))
  btn.type='button'
  btn.dataset.kpi=state
  btn.append(node('small',t(state)),node('b',String(rows.filter(p=>state==='all'||p.state===state).length)))
  btn.onclick=()=>{
   $('state').value=state==='all'||$('state').value===state?'':state
   page=0
   render()
  }
  $('stats').append(btn)
 }

 $('layout').textContent=t(list?'grid':'list')
 $('layout').className=list&&!wall?'active':''
 $('cards').className='printer-grid'+(list&&!wall?' list':'')
 $('wall').className=wall?'active':''

 options('group',rows.map(p=>p.group))
 options('brand',rows.map(p=>p.model))
 updateGroupSuggestions()

 const q=$('search').value.trim().toLowerCase()
 $('search-clear').hidden=!q
 const hasFilter=Boolean(q||$('group').value||$('brand').value||$('state').value)
 $('reset-filters').hidden=!hasFilter

 let items=rows.filter(p=>
  (!wall||p.camera)&&
  (!$('group').value||p.group===$('group').value)&&
  (!$('brand').value||p.model===$('brand').value)&&
  (!$('state').value||p.state===$('state').value)&&
  [p.name,p.id,p.job,p.group,p.model].join(' ').toLowerCase().includes(q)
 )
 items.sort((a,b)=>Number(pins.has(b.id))-Number(pins.has(a.id))||a.name.localeCompare(b.name))

 const count=Number($('size').value)
 const pages=Math.max(1,Math.ceil(items.length/count))
 page=((page%pages)+pages)%pages
 $('size').hidden=!wall
 $('prev').hidden=$('next').hidden=$('page-indicator').hidden=!(wall&&pages>1)
 $('page-indicator').textContent=(page+1)+' / '+pages
 if(wall)items=items.slice(page*count,(page+1)*count)

 for(const key of [...cameras.keys()]){
  if(key.startsWith('detail:'))continue
  if(!wall||!items.some(p=>p.id===key))release(key)
 }

 const emptyEl=$('empty')
 if(!items.length){
  emptyEl.hidden=false
  emptyEl.replaceChildren()
  emptyEl.append(node('div',rows.length?'🔎':'🖨️','empty-icon'))
  emptyEl.append(node('h3',t(rows.length?'emptyTitle':'noPrintersTitle')))
  emptyEl.append(node('p',t(rows.length?'empty':'noPrinters')))
  if(!rows.length&&profile?.canAddPrinters){
   const cta=node('button',t('addPrinter'),'primary')
   cta.onclick=()=>openAddPrinter('manual')
   emptyEl.append(cta)
  }else if(hasFilter){
   const clearBtn=node('button',t('resetFilters'),'btn-secondary')
   clearBtn.onclick=resetFilters
   emptyEl.append(clearBtn)
  }
 }else{
  emptyEl.hidden=true
  emptyEl.replaceChildren()
 }

 const cards=[]
 for(const p of items){
  const el=node('article','','printer-card state-'+String(p.state||'UNKNOWN').toLowerCase())

  const head=node('div','','card-head')
  const titleRow=node('div','','card-title-row')
  const pin=node('button',pins.has(p.id)?'★':'☆','btn-pin'+(pins.has(p.id)?' pinned':''))
  pin.type='button'
  pin.title=pins.has(p.id)?'Unpin':'Pin'
  pin.onclick=()=>{
   if(pins.has(p.id))pins.delete(p.id);else pins.add(p.id)
   localStorage.pins=JSON.stringify([...pins])
   render()
  }
  const titleBlock=node('div','')
  titleBlock.append(node('h2',p.name))
  const meta=node('div','','card-meta')
  meta.append(node('span',[p.model,p.group].filter(Boolean).join(' · ')))
  if(p.lanHost)meta.append(node('span','LAN '+p.lanHost,'mini-badge'))
  else if(p.managed)meta.append(node('span',t('MANAGED_TAG'),'mini-badge'))
  titleBlock.append(meta)
  titleRow.append(pin,titleBlock)

  const tags=node('div','','card-tags')
  tags.append(node('span',t(p.state),'tag '+stateTone(p.state)))
  if(p.flags?.length)for(const f of p.flags)tags.append(node('span',f,'tag bad'))
  head.append(titleRow,tags)
  el.append(head)

  if(wall){
   const frame=node('div','','camera-frame')
   if(!cameras.has(p.id)){
    const img=new Image()
    img.alt=t('waiting')
    cameras.set(p.id,img)
    void refresh(p.id,img)
   }
   frame.append(cameras.get(p.id))
   el.append(frame)
  }

  const jobBox=node('div','','job-section')
  const jobRow=node('div','','job-row')
  const jobName=node('p',p.job||t('PRINT_NO_JOB'),'job-name')
  if(p.job)jobName.title=p.job
  jobRow.append(jobName)
  if(p.percent!=null){
   const pctText=p.layer!=null&&p.layers!=null?`${p.percent}% · ${p.layer}/${p.layers}`:`${p.percent}%`
   jobRow.append(node('span',pctText,'job-pct'))
  }
  jobBox.append(jobRow)
  if(p.percent!=null){
   const bar=document.createElement('progress')
   bar.max=100;bar.value=p.percent
   jobBox.append(bar)
  }

  const metrics=node('div','','metrics-row')
  const mNozzle=node('div','','metric')
  const nozzleVal=p.nozzle?.[0]
  mNozzle.append(node('small',t('nozzle')),node('span',nozzleVal==null?'—':Math.round(nozzleVal)+'°C'))
  const mBed=node('div','','metric')
  mBed.append(node('small',t('bed')),node('span',temp(p.bed)))
  const mLeft=node('div','','metric')
  if(p.remaining!=null){
   mLeft.append(node('small',t('left')),node('span',duration(p.remaining)))
  }else if(p.layer!=null&&p.layers!=null){
   mLeft.append(node('small',t('layer')),node('span',p.layer+'/'+p.layers))
  }else{
   mLeft.append(node('small',t('left')),node('span','—'))
  }
  metrics.append(mNozzle,mBed,mLeft)
  jobBox.append(metrics)
  el.append(jobBox)

  const foot=node('div','','card-foot')
  foot.append(node('small',p.at?time(p.at):t('WAITING_TELEMETRY')))
  const actions=node('div','','card-actions')
  if(profile?.canAddPrinters&&p.managed){
   const editBtn=node('button',t('edit'),'btn-ghost')
   editBtn.type='button'
   editBtn.onclick=()=>openPrinterEditor(p)
   actions.append(editBtn)
  }
  const detailBtn=node('button',t('detail'),'btn-secondary')
  detailBtn.type='button'
  detailBtn.onclick=()=>openDetail(p)
  actions.append(detailBtn)
  foot.append(actions)
  el.append(foot)

  cards.push(el)
  if(selected===p.id)detail(p)
 }
 $('cards').replaceChildren(...cards)
 if(selected&&!rows.some(p=>p.id===selected))$('details').close()
}

async function refreshPrinters(){
 try{
  const r=await fetch('/api/printers')
  if(r.status===401)return end()
  if(!r.ok)return
  rows=await r.json()
  render()
 }catch{}
}

function resetFilters(){
 $('search').value=''
 $('group').value=''
 $('brand').value=''
 $('state').value=''
 page=0
 render()
}

let lastGatewayReport=null
function renderGatewayPill(report){
 const pill=$('gateway-pill')
 if(!profile?.canAddPrinters||!report){pill.hidden=true;return}
 pill.hidden=false
 const pending=report.pending?` · ${report.pending} ${t('gatewayPending')}`:''
 pill.textContent=t(report.connected?'gatewayConnected':'gatewayWaiting')+pending
 pill.className='pill '+(report.connected?(report.pending?'pill-warn':''):'pill-muted')
}

async function pollGateway(token){
 if(!profile?.canAddPrinters)return
 try{
  const r=await fetch('/api/system/gateway')
  if(token!==session||!r.ok)return
  lastGatewayReport=await r.json()
  renderGatewayPill(lastGatewayReport)
 }catch{}
}

function connectSocket(token){
 if(ws){ws.onclose=null;ws.close()}
 const proto=location.protocol==='https:'?'wss://':'ws://'
 ws=new WebSocket(proto+location.host+'/ws/')
 ws.onmessage=e=>{if(token===session){online=true;rows=JSON.parse(e.data);render()}}
 ws.onclose=()=>{if(token===session){online=false;render();timer=setTimeout(start,5000)}}
}

function end(){
 $('production').hidden=true;$('ops').close();$('opbody').replaceChildren()
 session++;selected=null;editingPrinter=null;lastGatewayReport=null
 clearTimeout(timer);clearInterval(gatewayTimer)
 if(ws){ws.onclose=null;ws.close();ws=null}
 for(const key of [...cameras.keys()])release(key)
 profile=null
 $('workspace').hidden=$('account').hidden=$('add-printer').hidden=$('gateway-pill').hidden=true
 $('account-dialog').close();$('enrollment').close();$('printer-editor').close()
 $('login').hidden=false
 $('details').close();$('records').replaceChildren();$('info').replaceChildren()
 rows=[];online=false;translate()
}

async function start(){
 const token=++session
 try{
  const [r,identity]=await Promise.all([fetch('/api/printers'),fetch('/api/session')])
  if(token!==session)return
  if(r.status===401||identity.status===401)return end()
  if(!r.ok||!identity.ok)throw Error()
  const [data,user]=await Promise.all([r.json(),identity.json()])
  if(token!==session)return
  rows=data
  profile=user
  $('account-avatar').textContent=(user.name||'?').slice(0,2)
  $('account-label').textContent=user.name
  void refreshOps(token)
  $('workspace').hidden=$('account').hidden=false;$('login').hidden=true
  $('add-printer').hidden=!user.canAddPrinters
  translate()
  connectSocket(token)
  clearInterval(gatewayTimer)
  if(user.canAddPrinters){
   void pollGateway(token)
   gatewayTimer=setInterval(()=>void pollGateway(token),15000)
  }
 }catch{
  if(token===session){
   online=false;render()
   if(!profile){
    $('login').hidden=false
    const aside=$('login').querySelector('aside')
    aside.className='alert'
    aside.textContent=t('lost')
   }
   timer=setTimeout(start,5000)
  }
 }
}

/* Login */
$('login').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target
 const btn=$('login-submit')
 const aside=form.querySelector('aside')
 btn.disabled=true
 btn.textContent=t('signingIn')
 try{
  const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
  if(!r.ok)throw Error()
  form.reset()
  aside.textContent=''
  clearTimeout(timer)
  await start()
 }catch{
  aside.className='alert'
  aside.textContent=t('denied')
 }finally{
  btn.disabled=false
  btn.textContent=t('login')
 }
}

/* Password reveal toggles */
for(const btn of document.querySelectorAll('.btn-eye')){
 btn.onclick=()=>{
  const input=$(btn.dataset.toggleFor)
  if(!input)return
  const show=input.type==='password'
  input.type=show?'text':'password'
  btn.textContent=show?'🙈':'👁'
 }
}

/* Account & Change Password */
function updatePasswordStrength(){
 const val=$('pwd-new').value
 const hint=$('pwd-strength')
 if(!val){hint.textContent='';hint.className='strength-hint';return}
 if(val.length<6){hint.textContent=t('pwdHintShort');hint.className='strength-hint bad'}
 else if(val.length>=12){hint.textContent=t('pwdHintStrong');hint.className='strength-hint ok'}
 else{hint.textContent=t('pwdHintOk');hint.className='strength-hint ok'}
}
$('pwd-new').oninput=updatePasswordStrength

$('account').onclick=()=>{
 $('active-account').textContent=[profile.name,profile.role].join(' · ')
 $('password-form').reset()
 updatePasswordStrength()
 setBanner('password-status')
 setBanner('account-status')
 $('account-dialog').showModal()
}
$('account-close').onclick=()=>$('account-dialog').close()

$('password-form').onsubmit=async e=>{
 e.preventDefault()
 const currentPassword=$('pwd-current').value
 const newPassword=$('pwd-new').value
 const confirmPassword=$('pwd-confirm').value
 if(newPassword.length<6)return setBanner('password-status','passwordTooShort','bad')
 if(newPassword!==confirmPassword)return setBanner('password-status','passwordMismatch','bad')
 if(newPassword===currentPassword)return setBanner('password-status','passwordSame','bad')
 const submit=$('pwd-submit')
 submit.disabled=true
 setBanner('password-status','loading')
 try{
  const r=await fetch('/api/account/password',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({currentPassword,newPassword})
  })
  if(r.status===401){
   const err=await r.json().catch(()=>({}))
   if(err.error==='INVALID_PASSWORD')return setBanner('password-status','passwordWrong','bad')
   return end()
  }
  if(!r.ok){
   const err=await r.json().catch(()=>({}))
   if(err.error==='PASSWORD_LENGTH')return setBanner('password-status','passwordTooShort','bad')
   if(err.error==='SAME_PASSWORD')return setBanner('password-status','passwordSame','bad')
   throw Error()
  }
  $('password-form').reset()
  updatePasswordStrength()
  setBanner('password-status','passwordSaved','ok')
  toast('passwordSaved','ok')
  connectSocket(session)
 }catch{
  setBanner('password-status','requestFailed','bad')
 }finally{
  submit.disabled=false
 }
}

async function leaveAccount(switching){
 const controls=[$('out'),$('switch-account')]
 controls.forEach(button=>button.disabled=true)
 try{
  const r=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  if(!r.ok&&r.status!==401)throw Error()
  end()
  $('login').reset()
  const aside=$('login').querySelector('aside')
  aside.className=switching?'alert info':'alert'
  aside.textContent=switching?t('switchPrompt'):''
  $('login').elements.name.focus()
 }catch{setBanner('account-status','requestFailed','bad')}
 finally{controls.forEach(button=>button.disabled=false)}
}
$('out').onclick=()=>leaveAccount(false)
$('switch-account').onclick=()=>leaveAccount(true)

/* Add Printer Modal (Dual Tabs: Gateway + Manual) */
const deviceSelect=$('enrollment-device')
const enrollmentSubmit=$('enrollment-submit')
const enrollmentRefresh=$('enrollment-refresh')

function switchAddTab(tab){
 const isGateway=tab==='gateway'
 $('tab-gateway').className='tab'+(isGateway?' active':'')
 $('tab-gateway').setAttribute('aria-selected',String(isGateway))
 $('tab-manual').className='tab'+(!isGateway?' active':'')
 $('tab-manual').setAttribute('aria-selected',String(!isGateway))
 $('panel-gateway').hidden=!isGateway
 $('panel-manual').hidden=isGateway
 if(!isGateway)$('manual-name').focus()
}
$('tab-gateway').onclick=()=>switchAddTab('gateway')
$('tab-manual').onclick=()=>switchAddTab('manual')

function updateCameraOptionState(prefix,model){
 const box=$(prefix+'-camera')
 const label=$(prefix+'-camera-label')
 const a1Fields=$(prefix+'-a1-fields')
 const serialWrap=$(prefix+'-serial-wrap')
 const codeLabel=$(prefix+'-code-label')
 const lanHint=$(prefix+'-lan-hint')
 const isA1=model==='A1'
 if(a1Fields)a1Fields.hidden=!isA1
 if(serialWrap)serialWrap.hidden=isA1
 if(codeLabel)codeLabel.textContent=t(isA1?'lanCodeA1':'lanCodeFlashforge')
 if(lanHint&&prefix==='manual')lanHint.textContent=t(isA1?'lanHintA1':'lanHintFlashforge')
 if(!box)return
 box.disabled=isA1
 if(isA1)box.checked=false
 if(label)label.textContent=t(isA1?'cameraUnsupportedA1':'cameraOption')
}

function syncGatewayCustomization(){
 const chosen=stagedDevices.find(d=>d.id===deviceSelect.value)
 $('enrollment-customize').hidden=!chosen
 $('enrollment-camera-wrap').hidden=!chosen||chosen.model==='A1'
 if(chosen){
  $('enrollment-name').value=chosen.name
  $('enrollment-group').value=chosen.group||''
  $('enrollment-camera').checked=Boolean(chosen.camera)
 }
 renderStagedCards()
}

function renderStagedCards(){
 const container=$('gateway-cards')
 container.replaceChildren()
 for(const d of stagedDevices){
  const btn=node('button','','staged-card'+(deviceSelect.value===d.id?' selected':''))
  btn.type='button'
  btn.append(
   node('strong',d.name),
   node('small',[d.model,d.group,d.id].filter(Boolean).join(' · '))
  )
  btn.onclick=()=>{
   deviceSelect.value=d.id
   enrollmentSubmit.disabled=false
   syncGatewayCustomization()
  }
  container.append(btn)
 }
}

async function loadEnrollment(signal,message,tone=''){
 stagedDevices=[]
 deviceSelect.replaceChildren(new Option(t('selectPrinter'),''))
 deviceSelect.options[0].dataset.t='selectPrinter'
 renderStagedCards()
 syncGatewayCustomization()
 setBanner('enrollment-status','loading')
 const r=await fetch('/api/printer-enrollment',{signal})
 if(r.status===401)return end()
 if(!r.ok)throw Error()
 const {gatewayReady,devices}=await r.json()
 if(signal.aborted)return
 stagedDevices=devices
 for(const d of devices)deviceSelect.add(new Option([d.name,d.model,d.group,d.id].filter(Boolean).join(' · '),d.id))
 if(devices.length===1)deviceSelect.value=devices[0].id
 syncGatewayCustomization()
 setBanner('enrollment-status',message||(gatewayReady?(devices.length?'':'noEnrollment'):'noInventory'),message?tone:'')
}

async function updateEnrollment(payload){
 if(enrollmentRequest)return
 const request=enrollmentRequest=new AbortController()
 const {signal}=request
 for(const element of [deviceSelect,enrollmentSubmit,enrollmentRefresh])element.disabled=true
 try{
  let message,tone=''
  if(payload){
   setBanner('enrollment-status','loading')
   const r=await fetch('/api/printer-enrollment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal})
   if(r.status===401)return end()
   if(!r.ok&&r.status!==409)throw Error()
   message=r.ok?'enrolled':'enrollmentUnavailable'
   tone=r.ok?'ok':'bad'
   if(r.ok){toast('enrolled','ok');void refreshPrinters()}
  }
  await loadEnrollment(signal,message,tone)
 }catch{if(!signal.aborted)setBanner('enrollment-status','requestFailed','bad')}
 finally{
  if(enrollmentRequest===request){
   enrollmentRequest=null
   deviceSelect.disabled=deviceSelect.options.length<2
   enrollmentSubmit.disabled=!deviceSelect.value
   enrollmentRefresh.disabled=false
  }
 }
}

function openAddPrinter(defaultTab='manual'){
 $('manual-form').reset()
 manualIdTouched=false
 updateCameraOptionState('manual',$('manual-model').value)
 setBanner('manual-status')
 $('manual-snippet-box').hidden=true
 switchAddTab(defaultTab)
 $('enrollment').showModal()
 void updateEnrollment()
}

$('add-printer').onclick=()=>openAddPrinter('manual')
$('enrollment-close').onclick=()=>$('enrollment').close()
$('enrollment').onclose=()=>{
 if(!$('enrollment').open){enrollmentRequest?.abort();enrollmentRequest=null}
}
enrollmentRefresh.onclick=()=>updateEnrollment()
deviceSelect.onchange=()=>{
 enrollmentSubmit.disabled=!deviceSelect.value
 syncGatewayCustomization()
}
$('enrollment-form').onsubmit=e=>{
 e.preventDefault()
 if(!deviceSelect.value)return
 const chosen=stagedDevices.find(d=>d.id===deviceSelect.value)
 const payload={
  id:deviceSelect.value,
  name:$('enrollment-name').value.trim(),
  group:$('enrollment-group').value.trim(),
  ...(chosen?.model!=='A1'?{camera:$('enrollment-camera').checked}:{})
 }
 void updateEnrollment(payload)
}

/* Manual Printer Registration */
$('manual-name').oninput=()=>{
 if(!manualIdTouched)$('manual-id').value=slugify($('manual-name').value)
}
$('manual-id').oninput=()=>{
 manualIdTouched=Boolean($('manual-id').value.trim())
}
$('manual-model').onchange=()=>updateCameraOptionState('manual',$('manual-model').value)

$('manual-form').onsubmit=async e=>{
 e.preventDefault()
 const name=$('manual-name').value.trim()
 const id=$('manual-id').value.trim()
 const model=$('manual-model').value
 const group=$('manual-group').value.trim()
 const camera=$('manual-camera').checked&&model!=='A1'
 const host=$('manual-host').value.trim()
 const serial=(model==='A1'?$('manual-a1-serial').value:$('manual-serial').value).trim()
 const code=$('manual-code').value
 const ca=$('manual-ca').value.trim()
 const serverName=$('manual-servername').value.trim()
 if(!name||(id&&!/^[a-z0-9_-]{1,48}$/.test(id)))return setBanner('manual-status','invalidPrinterInput','bad')
 const hasLan=Boolean(host||serial||code||ca||serverName)
 const submit=$('manual-submit')
 submit.disabled=true
 setBanner('manual-status','loading')
 try{
  const body={id,name,model,group,camera,...(hasLan?{host,serial,code,...(model==='A1'?{ca,serverName}:{})}:{})}
  const r=await fetch('/api/printers',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify(body)
  })
  if(r.status===401)return end()
  if(r.status===409)return setBanner('manual-status','printerExists','bad')
  if(r.status===400){
   const err=await r.json().catch(()=>({}))
   return setBanner('manual-status',err.error==='INVALID_LAN_CONFIG'?'invalidLanConfig':'invalidPrinterInput','bad')
  }
  if(!r.ok)throw Error()
  const {printer}=await r.json()
  const msgKey=printer.hasLanConfig?'printerCreatedLan':'printerCreated'
  setBanner('manual-status',msgKey,'ok')
  toast(msgKey,'ok')
  void refreshPrinters()
  $('manual-snippet').textContent=gatewaySnippet({...printer,cameraEnabled:printer.camera})
  $('manual-snippet-box').hidden=printer.hasLanConfig
  $('manual-form').reset()
  manualIdTouched=false
  updateCameraOptionState('manual',$('manual-model').value)
 }catch{
  setBanner('manual-status','requestFailed','bad')
 }finally{
  submit.disabled=false
 }
}

async function copyText(text){
 try{
  await navigator.clipboard.writeText(text)
  toast('copied','ok')
 }catch{toast('requestFailed','bad')}
}
$('copy-manual-snippet').onclick=()=>void copyText($('manual-snippet').textContent)
$('copy-editor-snippet').onclick=()=>void copyText($('editor-snippet').textContent)

/* Edit & Archive Printer Modal */
function openPrinterEditor(p){
 editingPrinter=p
 $('editor-meta').textContent=[p.id,p.model].join(' · ')
 $('editor-name').value=p.name
 $('editor-group').value=p.group||''
 $('editor-host').value=p.lanHost||''
 $('editor-serial').value=p.lanSerial||''
 $('editor-a1-serial').value=p.lanSerial||''
 $('editor-code').value=''
 $('editor-ca').value=''
 $('editor-servername').value=''
 $('editor-lan-hint').textContent=t(p.hasLanConfig?'lanEditSaved':'lanEditEmpty')+' '+t(p.model==='A1'?'lanHintA1':'lanHintFlashforge')
 $('editor-camera').checked=Boolean(p.cameraEnabled)
 updateCameraOptionState('editor',p.model)
 $('editor-snippet').textContent=gatewaySnippet(p)
 $('editor-delete').hidden=false
 $('editor-delete-confirm').hidden=true
 setBanner('editor-status')
 $('printer-editor').showModal()
}
$('editor-close').onclick=()=>$('printer-editor').close()
$('printer-editor').onclose=()=>{editingPrinter=null}

$('details-edit').onclick=()=>{
 const p=rows.find(x=>x.id===selected)
 if(!p||!p.managed)return
 $('details').close()
 openPrinterEditor(p)
}

$('editor-form').onsubmit=async e=>{
 e.preventDefault()
 if(!editingPrinter)return
 const name=$('editor-name').value.trim()
 const group=$('editor-group').value.trim()
 const camera=$('editor-camera').checked&&editingPrinter.model!=='A1'
 const host=$('editor-host').value.trim()
 const serial=(editingPrinter.model==='A1'?$('editor-a1-serial').value:$('editor-serial').value).trim()
 const code=$('editor-code').value
 const ca=$('editor-ca').value.trim()
 const serverName=$('editor-servername').value.trim()
 if(!name)return setBanner('editor-status','invalidPrinterInput','bad')
 const hasLan=Boolean(host||serial||code||ca||serverName)
 const btn=$('editor-save')
 btn.disabled=true
 setBanner('editor-status','loading')
 try{
  const body={
   id:editingPrinter.id,name,group,camera,
   ...(hasLan?{host,serial,code,...(editingPrinter.model==='A1'?{ca,serverName}:{})}:{})
  }
  const r=await fetch('/api/printers/update',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify(body)
  })
  if(r.status===401)return end()
  if(r.status===409)return setBanner('editor-status','configManaged','bad')
  if(r.status===400){
   const err=await r.json().catch(()=>({}))
   return setBanner('editor-status',err.error==='INVALID_LAN_CONFIG'?'invalidLanConfig':'invalidPrinterInput','bad')
  }
  if(!r.ok)throw Error()
  const {printer}=await r.json()
  editingPrinter={...editingPrinter,...printer,cameraEnabled:printer.camera}
  $('editor-code').value=''
  $('editor-lan-hint').textContent=t(editingPrinter.hasLanConfig?'lanEditSaved':'lanEditEmpty')
  $('editor-snippet').textContent=gatewaySnippet(editingPrinter)
  setBanner('editor-status','printerUpdated','ok')
  toast('printerUpdated','ok')
  void refreshPrinters()
 }catch{
  setBanner('editor-status','requestFailed','bad')
 }finally{
  btn.disabled=false
 }
}

$('editor-delete').onclick=()=>{
 $('editor-delete').hidden=true
 $('editor-delete-confirm').hidden=false
}

$('editor-delete-confirm').onclick=async()=>{
 if(!editingPrinter)return
 const btn=$('editor-delete-confirm')
 btn.disabled=true
 setBanner('editor-status','loading')
 try{
  const r=await fetch('/api/printers/delete',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({id:editingPrinter.id})
  })
  if(r.status===401)return end()
  if(r.status===409)return setBanner('editor-status','configManaged','bad')
  if(!r.ok)throw Error()
  toast('printerRemoved','ok')
  $('printer-editor').close()
  void refreshPrinters()
 }catch{
  setBanner('editor-status','requestFailed','bad')
 }finally{
  btn.disabled=false
 }
}

/* Details, Controls & Shortcuts */
$('close').onclick=()=>$('details').close()
$('details').onclose=()=>{
 if(selected)release('detail:'+selected)
 selected=null
}
$('language').onclick=()=>{lang=1-lang;localStorage.lang=lang?'en':'vi';translate()}
document.body.classList.toggle('dark',localStorage.dark==='true')
$('theme').onclick=()=>{localStorage.dark=String(document.body.classList.toggle('dark'))}
$('layout').onclick=()=>{list=!list;wall=false;render()}
$('wall').onclick=()=>{wall=!wall;page=0;render()}
$('prev').onclick=()=>{page--;render()}
$('next').onclick=()=>{page++;render()}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('search-clear').onclick=()=>{$('search').value='';$('search').focus();page=0;render()}
$('reset-filters').onclick=resetFilters
for(const id of ['search','group','state','brand','size'])$(id).oninput=()=>{page=0;render()}

document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!document.querySelector('dialog[open]')&&!$('workspace').hidden){
  e.preventDefault()
  $('search').focus()
 }
})

/* Production Dialog */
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
 const tabs=node('div','','ops-tabs'),area=node('div','')
 root.append(tabs,area)
 for(const kind of ['spool','batch','schedule']){
  const b=node('button',t(kind),'btn-secondary')
  b.type='button'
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
    toast('save','ok')
    await refreshOps(session)
   }catch{form.append(node('p',t('invalid'),'status-banner bad'));button.disabled=false}
  }
  area.replaceChildren(form)
 }
 const listWrap=node('div','','ops-list')
 for(const x of summary.spools)listWrap.append(node('div',x.sku+' · '+x.material+' · '+x.remaining_g+' g'+(x.low?' ⚠':''),'ops-item'))
 for(const x of summary.products)listWrap.append(node('div',x.sku+' · '+['today','good','failed','skipped','replace','unit'].map(k=>t(k)+' '+fmt(x[k])).join(' · ')+' ₫','ops-item'))
 for(const x of summary.tasks){
  const row=node('div','','ops-item')
  const b=node('button',t('finishTask'),'btn-secondary')
  b.type='button'
  b.onclick=()=>edit('finish',x.id)
  row.append(node('span',x.due+' · '+x.printer+' · '+x.task),b)
  listWrap.append(row)
 }
 root.append(listWrap)
}

translate()
void start()
