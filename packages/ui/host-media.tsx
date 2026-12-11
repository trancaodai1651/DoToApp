import { useEffect,useState,type FormEvent,type MouseEvent } from 'react';
import { api } from './api.js';
import { igam3Hosts,type Igam3Id } from '../contracts/igam3-hosts.js';
import { mediaLink,mediaViewport,receiverWindow,type AudioOutput,type BluetoothReceiver,type MediaAction,
  type MediaSnapshot } from '../contracts/media-player.js';

const providers={youtube:'YouTube',spotify:'Spotify',soundcloud:'SoundCloud'};
const outputLabels={usb:'USB / cổng âm thanh',analog:'Cổng analog',bluetooth:'Bluetooth',hdmi:'HDMI',other:'Âm thanh'};
const issueLabels={
  youtubePlayback:'YouTube gặp lỗi phát video trên máy này. Bạn có thể tải lại trình phát hoặc mở video trên thiết bị đang dùng.',
  youtubeSignIn:'YouTube yêu cầu xác thực cho video này. Hãy mở video trên YouTube để đăng nhập bằng thiết bị đang dùng.',
  soundcloudRecommendations:'Widget SoundCloud đang hiện phần đề xuất. Mở trang bài hát trên máy chủ để tiếp tục.',
  soundcloudConsent:'SoundCloud đang chờ lựa chọn cookie trước khi phát.',
  soundcloudSignIn:'SoundCloud yêu cầu đăng nhập để phát bản này. Mở bản nhạc trên SoundCloud để tiếp tục trên thiết bị đang dùng.',
};

export function HostMedia() {
  const [node,setNode]=useState<Igam3Id>(igam3Hosts[0].id);
  return <section className="screen-studio">
    <header className="studio-header"><div><h2>Trình phát trên máy chủ</h2><p>Phát qua cổng âm thanh, loa hoặc tai nghe trên máy được chọn.</p></div>
      <div className="studio-switch" aria-label="Chọn máy phát">{igam3Hosts.map(({id,label,hostname})=>
        <button key={id} title={hostname} aria-pressed={node===id} onClick={()=>setNode(id)}>{label}</button>)}</div>
    </header>
    <Player key={node} node={node}/>
  </section>;
}

function Player({node}:{node:Igam3Id}) {
  const route='/hosts/'+node+'/media';
  const [data,setData]=useState<MediaSnapshot>();
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState('');
  const [link,setLink]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  const [volume,setVolume]=useState<number>();
  const player=data?.player;
  const seconds=player?.youtubePosition??0;
  const youtubeTime=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'';
  const output=data?.outputs.find(item=>item.default);
  useEffect(()=>{setVolume(undefined);},[output?.id]);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false;
    async function update() {
      if (pending||busy) return;
      pending=true;
      try {
        const state=await api<MediaSnapshot>(route+'?frame=1',undefined,controller.signal);
        if (!controller.signal.aborted) {setData(state);setLoadError('');}
      } catch (problem) {
        if (!controller.signal.aborted) setLoadError((problem as Error).message);
      } finally {pending=false;}
    }
    void update();
    const timer=window.setInterval(()=>void update(),1250);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[route,revision,busy]);

  async function change(action:MediaAction) {
    if (busy) return;
    setBusy(true);setError('');
    try {
      const next=await api<MediaSnapshot>(route,action);
      setData(prior=>{
        const frame=prior?.player?.generation===next.player?.generation?prior?.player?.frame:undefined;
        return next.player&&frame?{...next,player:{...next.player,frame}}:next;
      });
      refresh(value=>value+1);
    } catch (problem) {setError((problem as Error).message);}
    finally {setBusy(false);}
  }
  function open(event:FormEvent) {
    event.preventDefault();
    if (!mediaLink(link.trim())) {setError('Dán liên kết YouTube, Spotify hoặc SoundCloud được hỗ trợ.');return;}
    void change({action:'open',link:link.trim()});
  }
  function click(event:MouseEvent<HTMLButtonElement>) {
    if (!player?.frame) return;
    const box=event.currentTarget.getBoundingClientRect();
    const x=Math.max(0,Math.min(mediaViewport.width-1,Math.floor((event.clientX-box.left)*mediaViewport.width/box.width)));
    const y=Math.max(0,Math.min(mediaViewport.height-1,Math.floor((event.clientY-box.top)*mediaViewport.height/box.height)));
    void change({action:'click',generation:player.generation,x,y});
  }
  return <>
    {(error||loadError)&&<p className="error" role="alert">{error||loadError}</p>}
    <div className="media-grid">
      <section className="studio-card">
        <div className="studio-card-head"><h3>Phát nhạc</h3><span>{player?providers[player.provider]:'YouTube · Spotify · SoundCloud'}</span></div>
        <div className="wireless-content">
          <form className="media-form" onSubmit={open}>
            <label>Liên kết bài hát hoặc video<input type="url" autoComplete="off" value={link} maxLength={500}
              placeholder="https://…" onChange={event=>setLink(event.target.value)} required/></label>
            <button className="primary" disabled={busy||!data?.browserReady} type="submit">Mở trình phát</button>
          </form>
          {data&&!data.browserReady&&<p>Trình phát trình duyệt của máy chưa sẵn sàng.</p>}
          {player&&<>
            <button className="media-frame" disabled={!player.frame||busy} onClick={click}
              aria-label="Điều khiển trực tiếp trình phát của dịch vụ">
              {player.frame?<img src={'data:image/jpeg;base64,'+player.frame} alt={'Trình phát '+providers[player.provider]}/>:<span>Đang tải trình phát…</span>}
            </button>
            <div className="row-actions">
              <button disabled={busy||!!player.issue} onClick={()=>void change({action:'play'})}>Phát</button>
              <button disabled={busy||!!player.issue} onClick={()=>void change({action:'pause'})}>Tạm dừng</button>
              {player.provider==='soundcloud'&&!player.view&&<button disabled={busy}
                onClick={()=>void change({action:'open',link:player.url,view:'soundcloudPage'})}>Trang SoundCloud trên máy chủ</button>}
              {player.issue==='soundcloudConsent'&&<button disabled={busy}
                onClick={()=>void change({action:'soundcloudRejectOptional'})}>Chỉ dùng cookie cần thiết</button>}
              <button disabled={busy} onClick={()=>void change({action:'retry'})}>
                {player.issue==='youtubePlayback'&&youtubeTime?'Tải lại từ '+youtubeTime:'Tải lại'}
              </button>
              <button disabled={busy} onClick={()=>void change({action:'stop'})}>Đóng trình phát</button>
              <a href={player.url+(youtubeTime?'&t='+seconds:'')} target="_blank" rel="noreferrer">Mở trên {providers[player.provider]}</a>
            </div>
            {player.issue&&<p className="notice" role="status">{issueLabels[player.issue]}</p>}
            {player.provider==='spotify'&&<p>Trình phát nhúng có thể chỉ phát bản nghe thử. Chọn máy IGAM3 M1 trong Spotify Connect để phát đầy đủ sau khi cấp quyền.</p>}
          </>}
          <div className="media-connect"><strong>Spotify Connect</strong>
            {data?.spotifyConnect?<><p role="status">{data.spotifyPlaying?'Spotify Connect đang phát':'Đã kết nối Spotify'}</p><div className="row-actions">
              {([['spotifyPrevious','Bài trước'],['spotifyPlay','Phát'],['spotifyPause','Tạm dừng'],['spotifyNext','Bài tiếp']] as const)
                .map(([action,label])=><button disabled={busy} key={action} onClick={()=>void change({action})}>{label}</button>)}
            </div></>:data?.spotifyService?<><p>Mở ứng dụng Spotify trên cùng mạng và chọn {node==='backup'?'IGAM3 M1 A':'IGAM3 M1 B'} trong Thiết bị khả dụng.</p>
              <p>Spotify Connect chỉ phát với tài khoản Premium. Với Spotify Free, phát trên điện thoại rồi dùng Nhận âm thanh Bluetooth.</p>
              <button disabled={busy} onClick={()=>void change({action:'spotifyRestart'})}>Khởi động lại Spotify Connect</button></>:
              <button disabled={busy||!data} onClick={()=>void change({action:'spotifyStart'})}>Bật Spotify Connect</button>}
          </div>
        </div>
      </section>
      <div className="media-side"><section className="studio-card">
        <div className="studio-card-head"><h3>Đầu ra âm thanh</h3></div>
        <div className="wireless-content">
          {data?.outputs.length?<label>Loa hoặc tai nghe<select value={output?.id??''}
            disabled={busy} onChange={event=>void change({action:'output',sink:event.target.value})}>
            {!output&&<option value="" disabled>Chọn thiết bị</option>}
            {data.outputs.map(item=><option value={item.id} key={item.id}>{item.label} · {outputLabels[item.kind]}</option>)}
          </select></label>:<p>{data?.audioReady?'Chưa nhận loa hoặc tai nghe. Có thể ghép đôi trong Kết nối không dây.':'Đang chờ bộ điều khiển âm thanh.'}</p>}
          {output&&<>
            {!!output.ports.length&&<label>Cổng phát<select value={output.port??''} disabled={busy}
              onChange={event=>void change({action:'output',sink:output.id,port:event.target.value})}>
              {!output.port&&<option value="" disabled>Chọn cổng</option>}
              {output.ports.map(port=><option key={port.id} value={port.id} disabled={port.unavailable}>{port.label}</option>)}
            </select></label>}
            <form className="media-form" onSubmit={event=>{event.preventDefault();void change({action:'volume',sink:output.id,percent:volume??output.volume});}}>
              <label>Âm lượng {volume??output.volume}%<input type="range" min={0} max={100}
                value={volume??output.volume} onChange={event=>setVolume(Number(event.target.value))}/></label>
              <button disabled={busy||volume===undefined}>Áp dụng</button>
            </form>
          </>}
        </div>
      </section>
      <Receiver receiver={data?.receiver} output={output} busy={busy} change={change}/></div>
    </div>
  </>;
}

const windowNotes:Partial<Record<NonNullable<BluetoothReceiver['window']>['state'],string>>={
  expired:'Đã hết thời gian ghép đôi. Máy đã ẩn lại.',closed:'Đã đóng ghép đôi. Máy đang ẩn.',
};

export function Receiver({receiver,output,busy,change}:{receiver?:BluetoothReceiver;output?:AudioOutput;busy:boolean;
  change:(action:MediaAction)=>Promise<void>}) {
  const [seconds,setSeconds]=useState<number>(receiverWindow.choices[1]);
  const pairing=receiver?.window;
  const open=!!pairing&&['starting','open','confirm','pairing'].includes(pairing.state);
  const left=pairing?.until?Math.max(0,Math.round((pairing.until-Date.now())/1000)):0;
  const stream=receiver?.streams[0];
  const usable=!!receiver?.ready&&receiver.sink;
  const status=!receiver?'Đang tải…':!receiver.hardware?'Máy chưa có bộ thu Bluetooth.':!receiver.ready?'BlueZ chưa sẵn sàng.':
    !receiver.sink?'Chưa bật nhận âm thanh. Chạy infra/media/bluetooth-receiver.sh trên máy này.':
    stream?'Đang nhận từ '+stream.name+(stream.output?' → '+stream.output:''):
    open?'Đang hiện với tên '+receiver.name+(left?' · còn '+left+' giây':''):'Đang ẩn · tên '+receiver.name;
  return <section className="studio-card">
    <div className="studio-card-head"><h3>Nhận âm thanh Bluetooth</h3>{stream&&<span className="studio-state is-live">Đang nhận</span>}</div>
    <div className="wireless-content">
      <p role="status">{status}</p>
      {usable&&<p>Điện thoại hoặc máy tính phát nhạc (kể cả Spotify Free) qua Bluetooth vào máy này. Âm thanh ra {output?.label??'đầu ra đang chọn'}.</p>}
      {usable&&!open&&<form className="media-form" onSubmit={event=>{event.preventDefault();void change({action:'receiverOpen',seconds});}}>
        <label>Thời gian cho ghép đôi<select value={seconds} disabled={busy} onChange={event=>setSeconds(Number(event.target.value))}>
          {receiverWindow.choices.map(value=><option key={value} value={value}>{value<120?value+' giây':value/60+' phút'}</option>)}
        </select></label>
        <button className="primary" disabled={busy}>Mở ghép đôi</button>
      </form>}
      {pairing&&<div className="wireless-pair" role="status">
        {pairing.state==='confirm'?<>
          <p>{(pairing.device?.name??'Một thiết bị')+' muốn ghép đôi.'}{pairing.code?<> Mã trên thiết bị phải là <strong>{pairing.code}</strong>.</>:''}</p>
          <div className="row-actions">
            <button className="primary" disabled={busy} onClick={()=>void change({action:'receiverReply',id:pairing.id,accept:true})}>Cho phép</button>
            <button disabled={busy} onClick={()=>void change({action:'receiverReply',id:pairing.id,accept:false})}>Từ chối</button>
          </div>
        </>:open?<p>{pairing.state==='pairing'?'Đang ghép đôi '+(pairing.device?.name??'')+'…':
          'Trên điện thoại, bật Bluetooth và chọn '+(receiver?.name||'máy này')+'. DotoApp sẽ hỏi bạn trước khi cho ghép đôi.'}</p>:
          <p>{pairing.state==='paired'?'Đã ghép đôi '+(pairing.device?.name??'thiết bị')+'. Phát nhạc trên thiết bị đó để nghe qua máy này.':
            pairing.message??windowNotes[pairing.state]??''}</p>}
        {open&&<button disabled={busy} onClick={()=>void change({action:'receiverClose'})}>Đóng ghép đôi</button>}
      </div>}
      {!!receiver?.devices.length&&<ul className="wireless-list">
        {receiver.devices.map(device=><li key={device.address}>
          <div><strong>{device.name}</strong><small>{device.connected?'Đang kết nối':'Đã ghép đôi'}</small></div>
          <div className="row-actions">
            {device.connected&&<button disabled={busy} onClick={()=>void change({action:'receiverDisconnect',address:device.address})}>Ngắt</button>}
            <button disabled={busy} onClick={()=>{
              if (window.confirm('Quên '+device.name+'? Thiết bị sẽ phải ghép đôi lại.')) void change({action:'receiverForget',address:device.address});
            }}>Quên</button>
          </div>
        </li>)}
      </ul>}
    </div>
  </section>;
}
