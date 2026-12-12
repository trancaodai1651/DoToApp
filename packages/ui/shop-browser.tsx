import { useEffect,useRef,useState,type FormEvent,type KeyboardEvent,type PointerEvent } from 'react';
import { api,ApiError } from './api.js';
import { browserViewport,type BrowserAction,type BrowserGesture,type ShopBrowserFrame,
  type ShopBrowserSession,type ShopPlatform,type ShopPilot } from '../contracts/shop-browser.js';

const platforms={TIKTOK_SHOP:'TikTok Shop',SHOPEE:'Shopee'};
type Session=ShopBrowserSession & {online:boolean};
type BrowserRegistry={available:boolean;sessions:Session[]};
const time=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
const keys=new Set(['Tab','Enter','Escape','Backspace','Delete','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown']);
const pilotStatus={RUNNING:'Đang kiểm tra và đọc trên Ubuntu',PARTIAL:'Đã đồng bộ một phần',NEEDS_PROFILE:'Cần lưu từ Thông tin người bán',
  NEEDS_LOGIN:'Cần đăng nhập lại',WRONG_SHOP:'Mã cửa hàng đã thay đổi',UI_CHANGED:'Giao diện cần kiểm tra',RETRY:'Đang chờ thử lại',DENIED:'Thiếu quyền đọc',
  VERIFY:'Chờ chủ shop xác minh OTP/CAPTCHA',SELLER_ERROR:'Sàn trả trang lỗi, sẽ thử lại'};
const readStatus={OBSERVED:'Đã đọc',EMPTY:'Trang này không có dữ liệu',UI_CHANGED:'Không nhận diện được bảng',DENIED:'Thiếu quyền',RETRY:'Chờ thử lại',
  SELLER_ERROR:'Sàn trả trang lỗi',NEEDS_PROFILE:'Chưa xác minh được mã shop'};
const scopeLabel:Record<string,string>={VISIBLE_PAGE:'Trang đang hiển thị',ALL_ORDERS_FIRST_PAGE:'Trang đầu tab Tất cả',ALL_ORDERS_PARTIAL:'Một phần tab Tất cả',
  ALL_ORDERS_TAB:'Toàn bộ tab Tất cả',AFTER_SALES_TAB:'Toàn bộ tab hậu mãi',AFTER_SALES_PARTIAL:'Một phần tab hậu mãi'};
const stageNotice={
  CHALLENGE:'Shopee đang yêu cầu xác minh (OTP, CAPTCHA hoặc QR). Chủ shop hoàn tất trực tiếp trên trang Shopee.',
  SELLER_ERROR:'Shopee đang hiển thị trang lỗi. Dùng Về Kênh Người Bán để mở lại địa chỉ chính thức.',
  BUYER:'Cửa sổ đang ở trang mua sắm Shopee, không phải Kênh Người Bán.',
  OTHER:'Cửa sổ chưa ở Kênh Người Bán.',
} as const;

function ShopProgress({pilot,platform}:{pilot:ShopPilot;platform:ShopPlatform}) {
  const modules=platform==='SHOPEE'?['ORDERS','PRODUCTS','VOUCHERS'] as const:['ORDERS','AFTER_SALES','PRODUCTS'] as const;
  const labels={ORDERS:'Đơn hàng',AFTER_SALES:'Trả hàng và hoàn tiền',PRODUCTS:'Sản phẩm',VOUCHERS:'Voucher'};
  const step=pilot.diagnostic?.steps[0];
  return <div className="table-scroll">
    <p>{pilot.shop&&<>Mã cửa hàng <strong>{pilot.shop}</strong> · </>}Lần thử {time.format(new Date(pilot.attemptedAt))} · Tác vụ <code>{pilot.job.slice(0,8)}</code></p>
    {step&&<p>Điểm dừng gần nhất: <code>{[step.stage,step.state,step.host,step.route].filter(Boolean).join(' · ')}</code></p>}
    {!!pilot.diagnostic?.egress?.length&&<p>Kết nối DotoApp đã chặn hoặc chưa mở được trong lượt này:{' '}
      <code>{pilot.diagnostic.egress.map(item=>item.host+' · '+item.reason+' ×'+item.count).join(', ')}</code></p>}
    <table><thead><tr><th>Dữ liệu</th><th>Kết quả lần thử</th><th>Phạm vi</th><th>Đọc / lưu</th><th>Lần đọc thành công gần nhất</th></tr></thead><tbody>
      {modules.map(module=>{
        const result=pilot.modules[module];
        // Counts belong to the last successful read only. A failed attempt never shows 0.
        const success=result?.successfulAt;
        return <tr key={module}><th scope="row">{labels[module]}</th>
          <td>{result?readStatus[result.state]:'Chưa có kết quả'}</td>
          <td>{success&&result.scope?(scopeLabel[result.scope]??result.scope)+(result.pages?' · '+result.pages+' trang':''):'—'}</td>
          <td>{success?result.count+' / '+(result.stored??'—'):'—'}</td>
          <td>{success?time.format(new Date(success)):'—'}</td></tr>;
      })}
    </tbody></table>
    {!!pilot.products?.length&&<details><summary>Sản phẩm đã đọc gần đây</summary>
      <table><thead><tr><th>Mã sản phẩm</th><th>Tên</th><th>Trạng thái</th></tr></thead><tbody>
        {pilot.products.map(product=><tr key={product.id}><td>{product.id}</td><td>{product.name??'—'}</td><td>{product.status??'—'}</td></tr>)}
      </tbody></table>
    </details>}
  </div>;
}

function SellerWindow({session,close,update}:{session:Session;close:()=>void;update:()=>void}) {
  const [controller]=useState(()=>crypto.randomUUID());
  const [frame,setFrame]=useState<ShopBrowserFrame>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [saving,setSaving]=useState(false);
  const [focusing,setFocusing]=useState(false);
  const [sendingCredentials,setSendingCredentials]=useState(false);
  const [showCredentials,setShowCredentials]=useState(true);
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const waiting=useRef(0);
  const typed=useRef('');
  const typingTimer=useRef<number|undefined>(undefined);
  const surface=useRef<HTMLImageElement>(null);
  const start=useRef<{x:number;y:number}|null>(null);
  const active=useRef(false);
  const {id,platform}=session;

  function enqueue<T>(action:BrowserAction,signal?:AbortSignal) {
    waiting.current++;
    const result=queue.current.then(()=>active.current&&!signal?.aborted?api<T>('/shop-browser/action',action,signal):undefined);
    queue.current=result.catch(()=>undefined).finally(()=>{waiting.current--;});
    return result;
  }

  useEffect(()=>{
    const abort=new AbortController();
    active.current=true;
    let timer:number;
    async function refresh() {
      try {
        if (!document.hidden&&!waiting.current) {
          const data=await enqueue<ShopBrowserFrame>({action:'frame',id,controller},abort.signal);
          if (data&&!abort.signal.aborted) {
            setFrame(data);
            setError(previous=>previous.startsWith('Worker')||previous.startsWith('Phiên đang mở')||previous.startsWith('Mất kết nối')?'':previous);
          }
        }
      } catch (failure) {
        if (abort.signal.aborted) return;
        if (failure instanceof ApiError&&[401,403,404].includes(failure.status)) {update();close();return;}
        if (!(failure instanceof ApiError&&failure.status===429)) {setFrame(undefined);setError((failure as Error).message);}
      }
      if (!abort.signal.aborted) timer=window.setTimeout(()=>void refresh(),750);
    }
    void refresh();
    return ()=>{
      active.current=false;abort.abort();window.clearTimeout(timer);window.clearTimeout(typingTimer.current);typed.current='';
    };
  },[id,controller]);

  function dispatch(gesture:BrowserGesture) {
    return enqueue({action:'input',id,controller,gesture}).catch((failure:Error)=>{
      if (active.current) setError(failure.message);
    });
  }

  function flushTyping() {
    window.clearTimeout(typingTimer.current);
    typingTimer.current=undefined;
    if (!typed.current) return;
    const text=typed.current;
    typed.current='';
    return dispatch({type:'text',text});
  }

  function send(gesture:BrowserGesture) {
    if (saving||focusing||sendingCredentials||!frame?.frame) return;
    if (gesture.type==='text') {
      if (typed.current.length+gesture.text.length>512) void flushTyping();
      typed.current+=gesture.text;
      if (typingTimer.current===undefined) typingTimer.current=window.setTimeout(()=>void flushTyping(),55);
      return;
    }
    void flushTyping();
    void dispatch(gesture);
  }

  async function focusLogin(field:'account'|'password'|'switch-password') {
    setFocusing(true);setError('');
    try {
      await flushTyping();
      await enqueue({action:'input',id,controller,gesture:{type:'login',field}});
      if (field!=='switch-password') surface.current?.focus();
    } catch (failure) {setError((failure as Error).message);}
    finally {setFocusing(false);}
  }

  function point(clientX:number,clientY:number,element:HTMLElement) {
    const box=element.getBoundingClientRect();
    return {x:Math.max(0,Math.min(browserViewport.width-1,Math.floor((clientX-box.left)/box.width*browserViewport.width))),
      y:Math.max(0,Math.min(browserViewport.height-1,Math.floor((clientY-box.top)/box.height*browserViewport.height)))};
  }

  useEffect(()=>{
    const image=surface.current;
    if (!image) return;
    const scroll=(event:WheelEvent)=>{
      event.preventDefault();
      if (!waiting.current) send({type:'scroll',...point(event.clientX,event.clientY,image),delta:Math.max(-900,Math.min(900,Math.round(event.deltaY)))});
    };
    image.addEventListener('wheel',scroll,{passive:false});
    return ()=>image.removeEventListener('wheel',scroll);
  },[!!frame?.frame,saving,focusing]);

  function pointer(event:PointerEvent<HTMLImageElement>) {
    if (event.button!==0) return;
    const next=point(event.clientX,event.clientY,event.currentTarget);
    if (event.type==='pointerdown') {
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current=next;
      return;
    }
    const from=start.current;
    start.current=null;
    if (from) send(Math.hypot(from.x-next.x,from.y-next.y)>8?{type:'drag',...from,to:next}:{type:'click',...next});
  }

  function keyboard(event:KeyboardEvent<HTMLImageElement>) {
    // Leave a keyboard route out of the image even when Tab is sent to Seller Center.
    if (event.altKey||event.nativeEvent.isComposing) return;
    if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a') {
      event.preventDefault();send({type:'key',key:'Control+a'});
    } else if (!event.ctrlKey&&!event.metaKey&&keys.has(event.key)) {
      event.preventDefault();
      send({type:'key',key:event.shiftKey&&event.key==='Tab'?'Shift+Tab':event.key} as BrowserGesture);
    } else if (!event.ctrlKey&&!event.metaKey&&[...event.key].length===1) {
      event.preventDefault();send({type:'text',text:event.key});
    }
  }

  async function returnToSeller() {
    setFocusing(true);setError('');setNotice('');
    try {
      await flushTyping();
      await enqueue({action:'input',id,controller,gesture:{type:'seller'}});
    } catch (failure) {setError((failure as Error).message);}
    finally {setFocusing(false);}
  }

  async function save() {
    setSaving(true);setError('');
    try {await flushTyping();if(await enqueue({action:'save',id,controller})) {close();update();}}
    catch (failure) {setError((failure as Error).message);}
    finally {setSaving(false);}
  }
  const marketplaceChallenge=frame?.stage==='CHALLENGE'&&!(frame.host==='shopee.vn'&&(frame.tabs??1)>1);

  async function signIn(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    if (sendingCredentials||!frame?.login?.account||!frame.login.password) return;
    const account=(form.elements.namedItem('seller-account') as HTMLInputElement).value.trim();
    const password=(form.elements.namedItem('seller-password') as HTMLInputElement).value;
    if (!account||!password) return;
    form.reset();
    setSendingCredentials(true);setShowCredentials(false);setError('');setNotice('');
    try {
      await flushTyping();
      await enqueue({action:'credentials',id,controller,account,password});
      setNotice('Đã gửi biểu mẫu. Xem kết quả trên trang của sàn và hoàn tất xác minh nếu được yêu cầu.');
    } catch (failure) {setError((failure as Error).message);}
    finally {setSendingCredentials(false);}
  }

  return <section className="shop-seller-window" aria-label={'Đăng nhập '+platforms[platform]}>
    <div className="shop-browser-bar">
      <strong>{platforms[platform]}{frame?.host?' · '+frame.host:''}</strong>
      <button onClick={close}>Đóng cửa sổ</button>
    </div>
    {frame?.login?.account&&frame.login.password&&showCredentials&&<form method="post" autoComplete="off" onSubmit={signIn}>
      <fieldset className="form-grid" disabled={sendingCredentials||saving||focusing}>
        <label>Tài khoản <input name="seller-account" required maxLength={160} autoComplete="off" autoCapitalize="none" spellCheck={false}
          placeholder={platform==='TIKTOK_SHOP'?'Email hoặc số điện thoại Seller Center':'Email, số điện thoại hoặc tên đăng nhập'}/></label>
        <label>Mật khẩu <input name="seller-password" type="password" required maxLength={256} autoComplete="off"/></label>
      </fieldset>
      <button className="primary" disabled={sendingCredentials||saving||focusing}>Đăng nhập {platforms[platform]}</button>
    </form>}
    {sendingCredentials&&<p role="status">Worker đang gửi biểu mẫu đăng nhập của sàn…</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {frame?.verification==='VERIFY'&&<p className="notice" role="status">TikTok đang xác minh hai bước. Nhập mã mới nhất và xác nhận trên trang của sàn.</p>}
    {frame?.verification==='UPDATE_REQUIRED'&&<p className="error" role="alert">
      TikTok báo không thể hoàn tất đăng nhập. Chrome trên worker{frame.browserVersion?' '+frame.browserVersion:''}.
      Nếu vừa cập nhật trình duyệt, mở phiên TikTok Shop mới rồi xác minh lại bằng mã mới.
    </p>}
    {frame?.stage&&frame.stage!=='SELLER'&&frame.stage!=='LOGIN'&&<p className={frame.stage==='CHALLENGE'?'notice':'error'} role="status">{stageNotice[frame.stage]}</p>}
    {(frame?.tabs??1)>1&&<p role="status">Sàn đã mở thêm {(frame?.tabs??1)-1} tab. Cửa sổ đang hiển thị tab mới nhất.</p>}
    {frame&&((frame.tabs??1)>1||(frame.stage&&!['SELLER','LOGIN','CHALLENGE'].includes(frame.stage))||!frame.frame)&&<div className="shop-browser-bar">
      <button disabled={focusing||saving||sendingCredentials} onClick={()=>void returnToSeller()}>Về Kênh Người Bán</button>
    </div>}
    <p id="shop-browser-guide">Dùng cửa sổ của sàn để xem kết quả hoặc xác minh. Nhấn Alt + Mũi tên xuống để thoát vùng điều khiển.</p>
    {frame?.login&&<div className="shop-browser-bar" aria-label="Đăng nhập bằng tài khoản và mật khẩu">
      {!showCredentials&&frame.login.account&&frame.login.password&&<button disabled={sendingCredentials} onClick={()=>setShowCredentials(true)}>Mở lại biểu mẫu</button>}
      {frame.login.account&&<button disabled={focusing||saving||sendingCredentials} onClick={()=>void focusLogin('account')}>Ô tài khoản</button>}
      {frame.login.password&&<button disabled={focusing||saving||sendingCredentials} onClick={()=>void focusLogin('password')}>Ô mật khẩu</button>}
      {frame.login.switchPassword&&<button disabled={focusing||saving||sendingCredentials} onClick={()=>void focusLogin('switch-password')}>Dùng mật khẩu</button>}
    </div>}
    {platform==='TIKTOK_SHOP'?<p>Sau khi đăng nhập, mở <strong>Hồ sơ người bán → Thông tin người bán</strong> để thấy mã cửa hàng rồi lưu phiên.</p>:
      <p>Sau khi đăng nhập, chọn đúng shop rồi lưu phiên để worker kiểm <strong>Hồ sơ Shop</strong>.</p>}
    {error&&<p className="error" role="alert">{error}</p>}
    {frame?.frame?<img ref={surface} className="shop-browser-frame" draggable={false} tabIndex={0} alt={'Trang Seller Center của '+platforms[platform]}
      aria-describedby="shop-browser-guide" src={'data:image/jpeg;base64,'+frame.frame} onPointerDown={pointer} onPointerUp={pointer}
      onPointerCancel={()=>{start.current=null;}} onKeyDown={event=>{
        if(event.altKey&&event.key==='ArrowDown'){event.preventDefault();document.getElementById('shop-browser-save')?.focus();}
        else keyboard(event);
      }} onPaste={event=>{
        event.preventDefault();
        const text=event.clipboardData.getData('text');
        if(text.length&&text.length<=512)send({type:'text',text});
      }}/>:!error&&<p role="status">Đang mở Seller Center trên Ubuntu…</p>}
    <button id="shop-browser-save" className="primary" disabled={!frame?.frame||!!frame.verification||marketplaceChallenge||saving||focusing||sendingCredentials} onClick={()=>void save()}>Lưu phiên để xác minh shop</button>
  </section>;
}

export function ShopBrowser({interactive}:{interactive:boolean}) {
  const [registry,setRegistry]=useState<BrowserRegistry>();
  const [platform,setPlatform]=useState<ShopPlatform>('TIKTOK_SHOP');
  const [session,setSession]=useState<Session>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const reload=()=>void api<BrowserRegistry>('/shop-browser').then(setRegistry).catch((failure:Error)=>setError(failure.message));
  useEffect(()=>{
    reload();
    const timer=window.setInterval(()=>{if(!document.hidden)reload();},5000);
    return ()=>window.clearInterval(timer);
  },[]);

  async function add() {
    setBusy(true);setError('');
    try {
      const opened=await api<ShopBrowserSession>('/shop-browser',{platform});
      if (opened.state==='LOGIN') setSession({...opened,online:true});
      reload();
    } catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }

  async function cancel(id:string) {
    setBusy(true);setError('');
    try {await api('/shop-browser/action',{action:'cancel',id});if(session?.id===id)setSession(undefined);reload();}
    catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }

  async function reauth(item:Session) {
    setBusy(true);setError('');
    try {
      const reopened=await api<ShopBrowserSession>('/shop-browser/action',{action:'reauth',id:item.id});
      setSession({...reopened,online:item.online});
      reload();
    } catch (failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }

  return <section className="panel inset">
    <h2>Phiên đăng nhập Shop</h2>
    <p>{interactive?'Chọn sàn để đăng nhập và lưu phiên cho luồng đọc đã xác minh.':'Dùng DoToApp Desktop để mở, lưu hoặc hủy phiên đăng nhập Shop.'} Flash Sale và quảng cáo lấy từ báo cáo chính thức.</p>
    <div className="shop-browser-bar">
      {interactive&&<><label>Nền tảng<select value={platform} onChange={event=>setPlatform(event.target.value as ShopPlatform)}>
        <option value="TIKTOK_SHOP">TikTok Shop</option><option value="SHOPEE">Shopee</option>
      </select></label>
      <button className="primary" disabled={busy||!!session||!registry?.available||registry.sessions.some(item=>item.platform===platform)}
        onClick={()=>void add()}>Mở đăng nhập</button></> }
      <button onClick={reload}>Làm mới</button>
    </div>
    {registry&&!registry.available&&<p role="status">Worker trình duyệt đang ngoại tuyến.</p>}
    {error&&<p className="error" role="alert">{error}</p>}
    {registry?.sessions.map(item=>{
      const verificationUnavailable=item.pilot?.state==='SELLER_ERROR'&&item.pilot.diagnostic?.steps[0]?.route==='VERIFY';
      const reauthenticate=item.platform==='SHOPEE'&&item.pilot&&
        (verificationUnavailable||['NEEDS_LOGIN','VERIFY','WRONG_SHOP'].includes(item.pilot.state));
      return <div key={item.id}><div className="shop-browser-bar">
      <span><strong>{platforms[item.platform]}</strong> · {item.pilot?.state==='NEEDS_PROFILE'&&item.platform==='SHOPEE'?
        'Đã lưu phiên · đang chờ xác minh mã shop':verificationUnavailable?'Trang xác minh Shopee không khả dụng':
          item.pilot?pilotStatus[item.pilot.state]:item.state==='REVIEW'?'Chờ xác minh shop và quyền đọc':'Chờ đăng nhập'}
        {item.node?' · Máy '+(item.node==='master'?'A':item.node==='backup'?'B':item.node):''}
        {!item.online?' · Worker ngoại tuyến':''} · Hết hạn {time.format(new Date(item.expiresAt))}</span>
      {interactive&&item.state==='LOGIN'&&<button disabled={!item.online||!!session||busy} onClick={()=>setSession(item)}>Tiếp tục đăng nhập</button>}
      {interactive&&reauthenticate&&
        <button disabled={!item.online||!!session||busy} onClick={()=>void reauth(item)}>Đăng nhập lại Shopee</button>}
      {interactive&&<button disabled={busy} onClick={()=>void cancel(item.id)}>Hủy phiên</button>}
    </div>{item.pilot&&<ShopProgress pilot={item.pilot} platform={item.platform}/>}</div>})}
    {interactive&&session&&<SellerWindow key={session.id} session={session} close={()=>setSession(undefined)} update={reload}/>}
  </section>;
}
