import { useEffect,useState } from 'react';

type Session={id:string;name:string;kind:'file'|'directory';expiresAt:string};
type Entry={name:string;path:string;type:'file'|'directory';size:number};
type Listing={entries:Entry[];nextOffset:number|null};
const when=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
async function get<T>(route:string,signal:AbortSignal,body?:unknown) {
  const reply=await fetch('/api'+route,{signal,cache:'no-store',credentials:'same-origin',
    method:body===undefined?'GET':'POST',headers:body===undefined?undefined:{'Content-Type':'application/json'},
    body:body===undefined?undefined:JSON.stringify(body)});
  const response=await reply.json().catch(()=>null);
  if (!reply.ok) throw new Error(response?.message??'Không thể mở liên kết.');
  return response as T;
}

export function SharedGuest({shareKey}:{shareKey:string}) {
  const [link,setLink]=useState<Session>(),[listing,setListing]=useState<Listing>(),[error,setError]=useState('');
  const [path,setPath]=useState(''),[offset,setOffset]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void get<Session>('/shared/access',controller.signal,{key:shareKey}).then(setLink)
      .catch((reason:Error)=>{if(!controller.signal.aborted)setError(reason.message);});
    return ()=>controller.abort();
  },[shareKey]);
  useEffect(()=>{
    if (!link||link.kind==='file') return;
    const controller=new AbortController();
    setListing(undefined);setError('');
    void get<Listing>('/shared/'+link.id+'?'+new URLSearchParams({path,offset:String(offset)}),controller.signal)
      .then(setListing).catch((reason:Error)=>{if(!controller.signal.aborted)setError(reason.message);});
    return ()=>controller.abort();
  },[link,path,offset]);
  const location=(part:string)=>{setOffset(0);setPath(part);};
  const download=(entry?:Entry)=>'/api/shared/'+link?.id+'/download?'+new URLSearchParams({path:entry?.path??''});
  const parts=path?path.split('/'):[];
  return <main className="guest-share">
    <section className="panel inset">
      <h1>{link?.name??'DotoApp · Tệp chia sẻ'}</h1>
      {link&&<p>Hết hạn {when.format(new Date(link.expiresAt))}</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      {!link&&!error&&<p>Đang kiểm tra liên kết…</p>}
      {link?.kind==='file'&&<a className="button-link" href={download()}>Tải tệp xuống</a>}
      {link?.kind==='directory'&&<>
        <nav className="ops-crumbs" aria-label="Thư mục chia sẻ"><button onClick={()=>location('')}>{link.name}</button>
          {parts.map((part,index)=><button key={index} onClick={()=>location(parts.slice(0,index+1).join('/'))}>› {part}</button>)}</nav>
        <div className="table-scroll"><table><thead><tr><th>Tên</th><th>Kích thước</th><th></th></tr></thead><tbody>
          {listing?.entries.map(entry=><tr key={entry.path}><td>{entry.type==='directory'?
            <button className="ops-entry" onClick={()=>location(entry.path)}>{entry.name}</button>:entry.name}</td>
            <td>{entry.type==='directory'?'—':entry.size.toLocaleString('vi-VN')+' B'}</td>
            <td>{entry.type==='file'&&<a className="button-link" href={download(entry)}>Tải xuống</a>}</td></tr>)}
          {!listing?.entries.length&&<tr><td colSpan={3} className="empty">{listing?'Không có tệp ở đây':'Đang đọc thư mục…'}</td></tr>}
        </tbody></table></div>
        {(offset>0||listing?.nextOffset!=null)&&<footer className="pagination">
          <button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-200))}>Trước</button>
          <button disabled={listing?.nextOffset==null} onClick={()=>setOffset(listing!.nextOffset!)}>Sau</button>
        </footer>}
      </>}
    </section>
  </main>;
}
