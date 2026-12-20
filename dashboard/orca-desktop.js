export function attachDesktop(host,api,getFile){
  const dialog=document.createElement('dialog')
  dialog.className='studio-session'
  dialog.innerHTML=`<header><strong>OrcaSlicer 2.5.4</strong><span role="status">Đang khởi động…</span>
    <button type="button" data-files>Tệp đã xuất</button>
    <button type="button" data-size>Toàn màn hình</button>
    <button type="button" data-retry hidden>Kết nối lại</button>
    <button type="button" data-close>Đóng phiên</button></header>
    <aside hidden><button type="button">×</button><b>Tải về máy</b>
      <p>Trong OrcaSlicer, lưu tệp vào Home (/tmp/Studio), sau đó mở lại danh sách này. Tối đa 32 MiB mỗi tệp.</p><div></div></aside>
    <main></main>
    <footer>Phiên riêng · Ngoại tuyến · Kiểm tra đúng máy và nhựa trước khi cắt. Tải tệp về trước khi đóng. Phiên tự xóa sau 2 phút mất kết nối hoặc tối đa 4 giờ.</footer>`
  host.append(dialog)
  const find=q=>dialog.querySelector(q)
  const status=find('span'),screen=find('main'),panel=find('aside'),retry=find('[data-retry]')
  const open=host.querySelector('#orca-desktop')
  let rfb,active=false,pending=false
  const launch=async()=>{
    if(pending)return
    pending=true
    retry.hidden=true
    if(!dialog.open)dialog.showModal()
    status.textContent='Đang mở ứng dụng…'
    try{
      const {default:RFB}=await import('/novnc/core/rfb.js')
      const target=active?{}:await getFile()
      const session=await api('/api/desktop/start',target)
      active=true
      screen.replaceChildren()
      const url=new URL('/ws/orca',location.href)
      url.protocol=location.protocol==='https:'?'wss:':'ws:'
      const connection=rfb=new RFB(screen,url.href,{shared:false})
      connection.scaleViewport=true
      connection.addEventListener('connect',()=>{
        status.textContent=(session.resumed?'Tiếp tục phiên trước · ':'')+(session.name||'Dự án mới')
        connection.focus()
      })
      connection.addEventListener('disconnect',()=>{
        if(connection!==rfb)return
        retry.hidden=false
        status.textContent='Đã ngắt kết nối. Hãy kết nối lại trong 2 phút.'
      })
    }catch(e){
      status.textContent=e.status===409?'Ứng dụng đang có người sử dụng. Thử lại sau.':
        e.message==='NO_SOURCE'?'Chọn tệp STL hoặc 3MF trong Kho mẫu.':'Chưa mở được ứng dụng. Kiểm tra tệp và dịch vụ Desktop.'
      retry.hidden=false
    }finally{pending=false}
  }
  open.onclick=retry.onclick=launch
  find('[data-size]').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  find('aside button').onclick=()=>{panel.hidden=true;rfb?.focus()}
  find('[data-files]').onclick=async()=>{
    panel.hidden=false
    const list=find('aside div')
    list.textContent='Đang đọc…'
    try{
      const files=await api('/api/desktop/files')
      list.textContent=files.length?'':'Chưa có tệp.'
      for(const name of files){
        const link=document.createElement('a')
        link.href='/api/desktop/export?'+new URLSearchParams({name})
        link.download=name
        link.textContent=name
        list.append(link)
      }
    }catch{list.textContent='Không đọc được thư mục phiên.'}
  }
  dialog.oncancel=e=>e.preventDefault()
  find('[data-close]').onclick=async()=>{
    if(pending||active&&!confirm('Đóng ứng dụng và xóa toàn bộ tệp tạm trong phiên này?'))return
    pending=true
    const connection=rfb
    rfb=null
    connection?.disconnect()
    if(active)await api('/api/desktop/close',{}).catch(()=>{})
    active=false
    pending=false
    panel.hidden=true
    dialog.close()
  }
  const observer=new MutationObserver(()=>{
    if(dialog.isConnected)return
    observer.disconnect()
    rfb?.disconnect()
  })
  observer.observe(host,{childList:true})
}
