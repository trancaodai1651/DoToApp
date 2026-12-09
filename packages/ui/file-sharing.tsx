import { useEffect,useState,type FormEvent } from 'react';
import { api } from './api.js';

export type FileTarget={node:string;root:string;path:string};
const when=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const labels={READ:'Đọc và tải',WRITE:'Đọc và ghi',DENY:'Chặn truy cập'};
type Permission=keyof typeof labels;
type Grant={principal:string;permission:Permission;updated_at:string};
type Member={login:string;role:string};

export function FolderPermissions({target}:{target:FileTarget}) {
  const [grants,setGrants]=useState<Grant[]>([]),[accounts,setAccounts]=useState<Member[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const url='/files/grants?'+new URLSearchParams(target);
  useEffect(()=>{
    const controller=new AbortController();
    Promise.all([api<Grant[]>(url,undefined,controller.signal),api<Member[]>('/files/accounts',undefined,controller.signal)])
      .then(([rules,users])=>{setGrants(rules);setAccounts(users.filter(user=>user.role!=='ADMIN'));})
      .catch((reason:Error)=>{if(!controller.signal.aborted)setError(reason.message);});
    return ()=>controller.abort();
  },[url]);
  async function save(principal:string,permission:Permission|'REMOVE') {
    setError('');setNotice('');setBusy(true);
    try {
      await api('/files/grants',{...target,principal,permission});
      setGrants(await api<Grant[]>(url));
      setNotice('Đã lưu quy tắc cho '+principal+'.');
    } catch(reason) {setError((reason as Error).message);}
    finally {setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    void save(String(data.get('principal')),String(data.get('permission')) as Permission);
  }
  return <>
    <p>Quy tắc áp dụng cho thư mục này và các mục con. Quy tắc ở thư mục sâu hơn được ưu tiên.</p>
    <form onSubmit={submit}>
      <fieldset className="ops-form" disabled={busy}>
        <label>Tài khoản<select name="principal" required defaultValue=""><option disabled value="">Chọn tài khoản</option>
          {accounts.map(account=><option key={account.login}>{account.login}</option>)}</select></label>
        <label>Quyền<select name="permission" defaultValue="READ">
          {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      </fieldset>
      <button className="primary" disabled={busy||!accounts.length}>Lưu quyền</button>
    </form>
    {!accounts.length&&<p className="notice">Cần tài khoản vận hành hoặc chỉ đọc để cấp quyền.</p>}
    {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
    <div className="table-scroll"><table><thead><tr><th>Tài khoản</th><th>Quyền tại thư mục</th><th></th></tr></thead>
      <tbody>{grants.map(grant=><tr key={grant.principal}><td>{grant.principal}</td><td>{labels[grant.permission]}</td>
        <td><button disabled={busy} onClick={()=>void save(grant.principal,'REMOVE')}>Xóa quy tắc</button></td></tr>)}
        {!grants.length&&<tr><td className="empty" colSpan={3}>Chưa có quy tắc riêng</td></tr>}</tbody></table></div>
  </>;
}

type Created={id:string;key:string;expiresAt:string};
type LinkRow={id:string;name:string;kind:'file'|'directory';expires_at:string;revoked_at:string|null};

export function CreateFileLink({target}:{target:FileTarget}) {
  const [result,setResult]=useState<Created>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  async function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setError('');setBusy(true);
    try {setResult(await api<Created>('/files/links',{...target,minutes:Number(data.get('minutes'))}));}
    catch(reason) {setError((reason as Error).message);}
    finally {setBusy(false);}
  }
  if (result) {
    const url=window.location.origin+'/#share='+result.key;
    return <>
      <p>Hết hạn {when.format(new Date(result.expiresAt))}. Người có liên kết có thể tải xuống trong thời gian hiệu lực.</p>
      <label>Liên kết chia sẻ<input readOnly value={url} onFocus={event=>event.currentTarget.select()}/></label>
      <button className="primary" onClick={()=>void navigator.clipboard.writeText(url).then(()=>setCopied(true)).catch(()=>setError('Hãy chọn và sao chép liên kết.'))}>
        {copied?'Đã sao chép':'Sao chép liên kết'}</button>
      {error&&<p className="error">{error}</p>}
    </>;
  }
  return <form onSubmit={create}>
    <p>Người có liên kết được xem thư mục hoặc tải tệp đã chọn. Với thư mục, nội dung mới thêm vào cũng xuất hiện trên liên kết.</p>
    <fieldset className="ops-form" disabled={busy}>
      <label>Thời hạn<select name="minutes" defaultValue="60"><option value="15">15 phút</option><option value="60">1 giờ</option>
        <option value="1440">1 ngày</option><option value="10080">7 ngày</option></select></label>
      <label><span><input type="checkbox" required/> Tôi cho phép người có liên kết tải nội dung này</span></label>
    </fieldset>
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>Tạo liên kết</button>
  </form>;
}

export function ManageFileLinks() {
  const [links,setLinks]=useState<LinkRow[]>([]),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const refresh=()=>api<LinkRow[]>('/files/links').then(setLinks);
  useEffect(()=>{void refresh().catch((reason:Error)=>setError(reason.message));},[]);
  async function revoke(id:string) {
    setBusy(id);setError('');
    try {await api('/files/links/'+id+'/revoke',{});await refresh();}
    catch(reason) {setError((reason as Error).message);}
    finally {setBusy('');}
  }
  return <div className="table-scroll">
    {error&&<p className="error" role="alert">{error}</p>}
    <table><thead><tr><th>Tên</th><th>Hết hạn</th><th>Trạng thái</th><th></th></tr></thead><tbody>
      {links.map(link=>{
        const active=!link.revoked_at&&new Date(link.expires_at)>new Date();
        return <tr key={link.id}><td>{link.name}</td><td>{when.format(new Date(link.expires_at))}</td>
          <td>{link.revoked_at?'Đã thu hồi':active?'Đang mở':'Hết hạn'}</td>
          <td>{active&&<button disabled={Boolean(busy)} onClick={()=>void revoke(link.id)}>Thu hồi</button>}</td></tr>;
      })}
      {!links.length&&<tr><td colSpan={4} className="empty">Chưa có liên kết</td></tr>}
    </tbody></table>
  </div>;
}
