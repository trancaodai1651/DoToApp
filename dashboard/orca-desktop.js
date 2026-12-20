export function attachDesktop(host,api,getFile,{attachFile,fileError,modelOptionsHtml,modelFilesLink,print,openPrinters}){
  const dialog=document.createElement('dialog')
  dialog.className='studio-session'
  dialog.innerHTML=`<header><strong>OrcaSlicer Desktop</strong><span role="status">Đang khởi động…</span>
    <button type="button" data-open>Mở tệp</button>
    <button type="button" data-project>Lưu dự án</button>
    <button type="button" data-presets>Lưu preset</button>
    <button type="button" data-files>Lưu vào Kho mẫu</button>
    <button type="button" data-printers>Máy in</button>
    <button type="button" data-size>Toàn màn hình</button>
    <button type="button" data-retry hidden>Kết nối lại</button>
    <button type="button" data-close>Đóng phiên</button></header>
    <aside hidden><button type="button" aria-label="Đóng bảng">×</button><h2></h2>
      <div class="studio-controls"></div><p role="status"></p></aside>
    <main></main>
    <footer><b>Phiên riêng</b><span>Chọn đúng máy và nhựa trước khi cắt. Lưu vào Home rồi đưa tệp vào Kho mẫu trước khi đóng.</span>
    <small>Giới hạn 4 giờ · Tệp tạm xóa sau 2 phút mất kết nối</small></footer>`
  host.append(dialog)
  const find=q=>dialog.querySelector(q)
  const status=find('header span'),screen=find('main'),panel=find('aside'),retry=find('[data-retry]')
  const controls=find('.studio-controls'),note=find('aside p'),hint=find('footer span')
  find('[data-printers]').onclick=openPrinters
  let rfb,active=false,pending=false,current={},timer,sync,revision=0,requested
  const hide=()=>{revision++;panel.hidden=true;rfb?.focus()}
  const show=(title,html)=>{
    panel.hidden=false
    find('aside h2').textContent=title
    controls.innerHTML=html
    note.textContent=''
    return ++revision
  }
  const syncPresets=()=>{
    if(!active)return Promise.resolve()
    if(!sync)sync=api('/api/desktop/presets',{}).finally(()=>{sync=null})
    return sync
  }
  const savePresets=async()=>{
    if(!active)return
    try{
      const {count}=await syncPresets()
      hint.textContent='Đã lưu '+count+' preset cá nhân và lựa chọn máy. Dùng biểu tượng đĩa mềm trong OrcaSlicer để tạo preset.'
    }catch{hint.textContent='Chưa lưu được preset. Kiểm tra cấu hình và loại bỏ script hậu xử lý.'}
  }
  async function launch(target){
    if(pending||!dialog.isConnected)return
    pending=true
    retry.hidden=true
    if(!dialog.open)dialog.showModal()
    status.textContent='Đang mở ứng dụng…'
    try{
      const {default:RFB}=await import('/novnc/core/rfb.js')
      requested=target??await getFile()
      current=await api('/api/desktop/start',requested)
      if(!dialog.isConnected)return
      active=true
      screen.replaceChildren()
      const url=new URL('/ws/orca',location.href)
      url.protocol=location.protocol==='https:'?'wss:':'ws:'
      const connection=rfb=new RFB(screen,url.href,{shared:false})
      connection.scaleViewport=true
      connection.addEventListener('connect',()=>{
        status.textContent=(current.resumed?'Tiếp tục · ':'')+(current.name||'Dự án mới')
        clearInterval(timer)
        timer=setInterval(()=>{void syncPresets().catch(()=>{hint.textContent='Chưa đồng bộ được preset cá nhân.'})},20000)
        connection.focus()
        if(requested.id&&requested.id!==current.sourceId)void switchFile(requested)
      })
      connection.addEventListener('disconnect',()=>{
        if(connection!==rfb)return
        clearInterval(timer)
        retry.hidden=false
        status.textContent='Mất kết nối. Kết nối lại trong 2 phút.'
      })
    }catch(e){
      status.textContent=e.status===409?'Desktop đang có người sử dụng. Thử lại sau.':
        e.message==='NO_SOURCE'?'Chọn tệp STL hoặc 3MF trong Kho mẫu.':'Chưa mở được Desktop. Kiểm tra tệp hoặc kết nối lại.'
      retry.hidden=false
    }finally{pending=false}
  }
  async function close(){
    if(pending)return false
    pending=true
    clearInterval(timer)
    if(active){
      try{await syncPresets()}catch{
        if(!confirm('Chưa thể lưu preset. Vẫn đóng phiên?')){pending=false;return false}
      }
    }
    const connection=rfb
    rfb=null
    connection?.disconnect()
    if(active)await api('/api/desktop/close',{}).catch(()=>{})
    active=false
    pending=false
    hide()
    return true
  }
  async function switchFile(target){
    if(!target||pending)return
    if(active&&!confirm('Đổi dự án sẽ xóa tệp tạm của phiên hiện tại. Bạn đã lưu các tệp cần giữ vào Kho mẫu chưa?'))return
    if(!await close())return
    status.textContent='Đang chuyển dự án…'
    history.replaceState(null,'','/OrcaSlicer?'+new URLSearchParams({model:target.modelId,file:target.id}))
    await new Promise(resolve=>setTimeout(resolve,1500))
    await launch(target)
  }
  const models=async(select,create)=>{
    const rows=await api('/api/models')
    select.add(new Option(create?'Tạo mẫu mới':'Chọn mẫu',''))
    for(const row of rows)select.add(new Option(row.name+' · '+row.sku,row.id))
    if(rows.some(row=>row.id===current.modelId))select.value=current.modelId
  }
  find('[data-open]').onclick=async()=>{
    const version=show('Mở tệp',`<label>Nhập vào Kho mẫu từ máy tính<input type="file" accept=".3mf,.stl"></label>
      <label>Hoặc chọn từ Kho mẫu<select data-model></select></label>
      <label>Tệp nguồn<select data-source></select></label>
      <button data-change disabled>Mở trong Desktop</button>`)
    const input=find('aside input'),model=find('[data-model]'),source=find('[data-source]'),change=find('[data-change]')
    const update=()=>{change.disabled=!source.value&&!input.files.length}
    input.onchange=()=>{if(input.files.length){model.value='';source.replaceChildren()}update()}
    source.onchange=update
    model.onchange=async()=>{
      source.replaceChildren()
      input.value=''
      update()
      const modelId=model.value
      if(!modelId)return
      try{
        const {files}=await api('/api/models/files?'+new URLSearchParams({modelId,profiles:'0'}))
        if(model.value!==modelId||version!==revision)return
        for(const file of files.filter(f=>f.kind==='source'))source.add(new Option(file.name,file.id))
        note.textContent=source.value?'':'Mẫu này chưa có tệp nguồn.'
        update()
      }catch(e){note.textContent=fileError(e)}
    }
    change.onclick=async()=>{
      change.disabled=true
      try{
        let target={id:source.value,modelId:model.value}
        if(input.files.length){
          note.textContent='Đang nhập vào Kho mẫu…'
          const {file}=await attachFile('',input.files[0],{sourceOnly:true})
          target={id:file.id,modelId:file.modelId}
        }
        if(version===revision)await switchFile(target)
      }catch(e){note.textContent=fileError(e)}
      finally{update()}
    }
    try{await models(model,false);if(version===revision&&model.value)await model.onchange()}catch(e){note.textContent=fileError(e)}
  }
  async function inspect(name){
    const version=show('Lưu vào Kho mẫu','Đang kiểm tra tệp…')
    try{
      const meta=await api('/api/desktop/inspect',{name})
      if(version!==revision)return
      const ready=meta.kind==='ready'
      find('aside h2').textContent=ready?'Lưu G-code':'Lưu dự án 3MF'
      controls.innerHTML=`<strong></strong><form>
        <label>Mẫu đích<select name="modelId"></select></label>
        <label>Tên mẫu mới<input name="title" maxlength="120"></label>
        ${ready?`<label>Model máy<select required name="model"><option value="">Chọn đúng máy đã cắt</option>${modelOptionsHtml('')}</select></label>
          <label>Loại nhựa<input required name="material" maxlength="32" placeholder="PLA"></label>
          <label>Đầu phun (mm)<select required name="nozzle"><option value="">Chọn</option><option>0.4</option><option>0.6</option></select></label>
          <label>Chiều cao lớp (mm)<input required name="layer" type="number" min="0.08" max="0.36" step="0.001"></label>`:''}
        <button type="submit">Lưu vào Kho mẫu</button></form>`
      find('aside strong').textContent=meta.name
      const form=find('aside form'),fields=form.elements
      const submit=form.querySelector('button')
      submit.disabled=true
      fields.title.value=meta.name.replace(/(?:\.gcode)?\.[^.]+$/i,'')
      if(ready)for(const key of ['model','material','nozzle','layer'])fields[key].value=meta[key]||''
      await models(fields.modelId,true)
      if(version!==revision)return
      fields.modelId.onchange=()=>{fields.title.parentElement.hidden=!!fields.modelId.value}
      fields.modelId.onchange()
      submit.disabled=false
      form.onsubmit=async ev=>{
        ev.preventDefault()
        if(submit.disabled)return
        submit.disabled=true
        note.textContent='Đang lưu…'
        try{
          const {file}=await api('/api/desktop/save',{...Object.fromEntries(new FormData(form)),name,kind:meta.kind,digest:meta.digest})
          current.modelId=file.modelId
          if(version!==revision)return
          controls.innerHTML=`<strong></strong>${ready?'<button data-print-saved>Chọn máy &amp; in</button>':''}<a target="_blank" rel="noopener">Xem trong Kho mẫu ↗</a>`
          find('aside strong').textContent=file.name
          find('aside a').href=modelFilesLink(file.modelId)
          note.textContent=ready?'Đã lưu bản in. Chưa gửi lệnh đến máy.':'Đã lưu dự án. Bạn có thể mở lại từ Kho mẫu.'
          if(ready)find('[data-print-saved]').onclick=()=>print(file)
        }catch(e){note.textContent=fileError(e);submit.disabled=false}
      }
    }catch(e){if(version===revision){controls.textContent='';note.textContent=fileError(e)}}
  }
  async function files(){
    const version=show('Tệp trong Home',`<p>Trong OrcaSlicer, lưu dự án hoặc xuất G-code vào Home (/tmp/Studio). Với Bambu Lab, xuất tệp .gcode.3mf.</p>
      <button data-refresh>Đọc lại thư mục</button><div class="studio-files"></div>`)
    find('[data-refresh]').onclick=files
    const list=find('.studio-files')
    try{
      const entries=await api('/api/desktop/files')
      if(version!==revision)return
      note.textContent=entries.length?'':'Chưa có tệp. Lưu vào Home rồi đọc lại thư mục.'
      for(const name of entries.sort((a,b)=>Number(a.startsWith('Model.'))-Number(b.startsWith('Model.')))){
        const row=document.createElement('div'),link=document.createElement('a'),label=document.createElement('strong')
        label.textContent=name
        link.href='/api/desktop/export?'+new URLSearchParams({name})
        link.download=name
        link.textContent='Tải về'
        row.append(label,link)
        if(/\.(3mf|gcode)$/i.test(name)){
          const save=document.createElement('button')
          save.textContent='Lưu vào kho'
          save.onclick=()=>inspect(name)
          row.append(save)
        }
        list.append(row)
      }
    }catch{note.textContent='Không đọc được thư mục phiên.'}
  }
  find('[data-files]').onclick=files
  find('[data-project]').onclick=()=>{
    if(!rfb)return
    hide()
    rfb.sendKey(0xffe3,'ControlLeft',true)
    rfb.sendKey(0x73,'KeyS')
    rfb.sendKey(0xffe3,'ControlLeft',false)
    hint.textContent='Lưu dự án 3MF vào Home rồi chọn “Lưu vào Kho mẫu” để giữ dự án sau khi đóng phiên.'
  }
  find('[data-presets]').onclick=savePresets
  host.querySelector('#orca-desktop').onclick=()=>launch()
  retry.onclick=()=>launch(requested)
  find('[data-size]').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  find('aside button').onclick=hide
  dialog.oncancel=e=>{e.preventDefault();hide()}
  find('[data-close]').onclick=async()=>{
    if(active&&!confirm('Đóng Desktop và xóa tệp tạm chưa lưu vào Kho mẫu?'))return
    if(await close()){
      dialog.close()
      history.replaceState(null,'','/OrcaSlicer?quick=1')
    }
  }
  const observer=new MutationObserver(()=>{
    if(dialog.isConnected)return
    observer.disconnect()
    clearInterval(timer)
    rfb?.disconnect()
  })
  observer.observe(host,{childList:true})
  return launch
}
