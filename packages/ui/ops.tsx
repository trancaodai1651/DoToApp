import { useEffect,useState,type FormEvent,type ReactNode } from 'react';
import type { ConflictChoice,ConflictVersions,DeletedVersionFile,FolderSync,FolderSyncAction,FolderSyncConflict,RestoreSide,SyncDirection,
  ManagedService,StorageEntry } from '../contracts/host-ops.js';
import { api } from './api.js';
import { CreateFileLink,FolderPermissions,ManageFileLinks } from './file-sharing.js';

type Root={id:string;label:string;writable:boolean;capacity:number;available:number;kind?:string;online?:boolean;mountable?:boolean;mount?:string};
type Bookmark={root:string;path:string;permission:'READ'|'WRITE'};
type ReplicaState={state:'ok'|'error';lastSuccess:string|null;finishedAt:string};
type Node={id:string;label:string;available:boolean;info:{roots:Root[];sync?:ReplicaState|null}|null;bookmarks?:Bookmark[]};
type Listing={entries:StorageEntry[];nextOffset:number|null;truncated:boolean;writable:boolean;syncable?:boolean;syncDestination?:boolean};
type Disk={name:string;type:string;size:number;fstype:string|null;mountpoints?:(string|null)[];fsavail?:number|null;
  volumes?:{id:string;mount:string;system:boolean}[];children?:Disk[]};
type TrashEntry={ticket:string;path:string;at:string};
type Prompt={title:string;body:ReactNode;wide?:boolean};
type DeletedSearch={id:string;q:string;offset:number};

const formatDate=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const syncLabels:Record<FolderSync['state'],string>={
  pending:'Chờ đồng bộ',running:'Đang đồng bộ',ok:'Đã đồng bộ',conflict:'Có xung đột',error:'Lỗi đồng bộ',paused:'Đã tạm dừng',
};
function size(bytes:number) {
  if (bytes<1024) return bytes+' B';
  const power=Math.min(4,Math.floor(Math.log(bytes)/Math.log(1024)));
  return (bytes/1024**power).toLocaleString('vi-VN',{maximumFractionDigits:1})+' '+['B','KiB','MiB','GiB','TiB'][power];
}

function resource<T>(path:string|null,revision:number):{loading:boolean;data?:T;error?:string} {
  const [state,setState]=useState<{path:string|null;loading:boolean;data?:T;error?:string}>({path,loading:Boolean(path)});
  useEffect(()=>{
    const abort=new AbortController();
    if (!path) {setState({path,loading:false});return;}
    setState({path,loading:true});
    api<T>(path,undefined,abort.signal).then(data=>{
      if (!abort.signal.aborted) setState({path,data,loading:false});
    }).catch((error:Error)=>{
      if (!abort.signal.aborted) setState({path,error:error.message,loading:false});
    });
    return ()=>abort.abort();
  },[path,revision]);
  return state.path===path?state:{loading:Boolean(path)};
}

function Nodes({nodes,active,pick}:{nodes:Node[];active?:string;pick:(node:string)=>void}) {
  return <div className="ops-nodes">{nodes.map(node=><button key={node.id} className={'ops-node '+(node.id===active?'ops-selected':'')}
    aria-pressed={node.id===active} onClick={()=>pick(node.id)}>
    <span className={'ops-status '+(node.available?'online':'')}/><span><strong>{node.label}</strong>
      <small>{node.available?'Đã kết nối':'Mất kết nối'}</small></span>
  </button>)}</div>;
}
function Dialog({prompt,close}:{prompt:Prompt;close:()=>void}) {
  return <div role="presentation" className="scrim" onClick={close}><section className={prompt.wide?'drawer ops-sync-drawer':'drawer'} role="dialog"
    aria-modal="true" aria-label={prompt.title} onClick={event=>event.stopPropagation()}>
    <header><h2>{prompt.title}</h2><button autoFocus onClick={close} aria-label="Đóng">×</button></header>{prompt.body}
  </section></div>;
}

function ActionForm({run,label,children,saved,blocked=false}:{run:(data:FormData)=>Promise<unknown>;label:string;
  children?:ReactNode;saved:()=>void;blocked?:boolean}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <form onSubmit={event=>{
    event.preventDefault();
    if (blocked||busy) return;
    const data=new FormData(event.currentTarget);
    setError('');setBusy(true);
    void run(data).then(saved).catch((err:Error)=>setError(err.message)).finally(()=>setBusy(false));
  }}>{children&&<fieldset className="ops-form" disabled={busy}>{children}</fieldset>}{error&&<p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy||blocked}>{busy?'Đang xử lý…':label}</button>
  </form>;
}

function Destination({nodes,node,root,path,cross}:{nodes:Node[];node:string;root:string;path:string;cross:boolean}) {
  const [destination,setDestination]=useState(node);
  const target=nodes.find(item=>item.id===destination);
  return <>
    {cross?<label>Máy đích<select name="node" value={destination} onChange={event=>setDestination(event.target.value)}>
      {nodes.filter(item=>item.available).map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
    </select></label>:<input type="hidden" name="node" value={node}/>}
    <label>Vùng lưu trữ đích<select key={destination} name="root" defaultValue={root} required>
      {target?.info?.roots.filter(item=>item.writable).map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
    </select></label>
    <label>Đường dẫn và tên đích<input name="path" defaultValue={path} required autoComplete="off"/></label>
  </>;
}

export function FileStation({revision,admin}:{revision:number;admin:boolean}) {
  const [refresh,setRefresh]=useState(0),[selected,setSelected]=useState(''),[root,setRoot]=useState(''),[chosenPath,setPath]=useState<string|null>(null);
  const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[recursive,setRecursive]=useState(false);
  const [offset,setOffset]=useState(0),[trash,setTrash]=useState(false);
  const [prompt,setPrompt]=useState<Prompt|null>(null),[notice,setNotice]=useState('');
  const [syncs,setSyncs]=useState<FolderSync[]>([]),[syncError,setSyncError]=useState('');
  const [syncOpen,setSyncOpen]=useState(false),[syncRev,setSyncRev]=useState(0);
  const [fileHistory,setFileHistory]=useState<{id:string;path:string;fromDeleted?:boolean}|null>(null);
  const [deletedOpen,setDeletedOpen]=useState(false);
  const [lastDeletedSearch,setLastDeletedSearch]=useState<DeletedSearch|null>(null);
  useEffect(()=>{
    if (!admin||'__TAURI_INTERNALS__' in window) return;
    const abort=new AbortController();
    let timer=0;
    async function poll() {
      try {
        const result=await api<FolderSync[]>('/files/syncs',undefined,abort.signal);
        if (!abort.signal.aborted) {setSyncs(result);setSyncError('');}
      } catch(error) {
        if (!abort.signal.aborted) setSyncError((error as Error).message);
      } finally {
        if (!abort.signal.aborted) timer=window.setTimeout(()=>void poll(),5000);
      }
    }
    void poll();
    return ()=>{abort.abort();window.clearTimeout(timer);};
  },[admin,syncRev]);
  const nodes=resource<Node[]>('/hosts',revision);
  const server=nodes.data?.find(node=>node.id===selected)??nodes.data?.find(node=>node.available)??nodes.data?.[0];
  const roots=server?.info?.roots??[];
  const volume=roots.find(item=>item.id===root)??roots[0];
  const shortcuts=server?.bookmarks?.filter(item=>item.root===volume?.id)??[];
  const path=chosenPath??shortcuts[0]?.path??'';
  const visibleBase=admin?'':shortcuts.filter(item=>!item.path||path===item.path||path.startsWith(item.path+'/'))
    .sort((left,right)=>left.path.length-right.path.length)[0]?.path??path;
  const prefix=server?'/hosts/'+server.id:null;
  const directory=volume?new URLSearchParams({root:volume.id,path,q:search,offset:String(offset),recursive:recursive?'1':'0'}):null;
  const listing=resource<Listing>(prefix&&directory&&!trash?prefix+'/files?'+directory:null,revision+refresh);
  const discarded=resource<TrashEntry[]>(prefix&&volume&&trash?prefix+'/trash?root='+encodeURIComponent(volume.id):null,revision+refresh);
  const disks=resource<{blockdevices:Disk[]}>(prefix&&admin?prefix+'/disks':null,revision+refresh);
  const diskView=volume?.kind==='disk';
  const writable=Boolean(volume?.writable&&((admin&&!diskView)||listing.data?.writable));
  const manage=admin&&volume?.kind!=='replica'&&!diskView;
  const volumeSyncs=new Map<string,FolderSync[]>();
  for (const item of syncs) {
    const path=item.node===server?.id&&item.root===volume?.id?item.path:
      item.direction==='two-way'&&item.target===server?.id&&item.targetRoot===volume?.id?item.targetPath:undefined;
    if (path===undefined) continue;
    const samePath=volumeSyncs.get(path)??[];
    samePath.push(item);
    volumeSyncs.set(path,samePath);
  }
  const currentSyncs=volumeSyncs.get(path)??[];
  const twoWay=currentSyncs.find(item=>item.direction==='two-way');
  const historyJob=syncs.find(item=>item.id===fileHistory?.id);
  const peer=nodes.data?.find(item=>item.id!==server?.id);
  function navigate(folder:string|null) {setPath(folder);setQuery('');setSearch('');setOffset(0);setTrash(false);}
  function chooseVolume(id:string) {setRoot(id);navigate('');setNotice('');}
  const saved=(message='Đã cập nhật.')=>{setRefresh(value=>value+1);setNotice(message);setPrompt(null);};
  const address=(entry:string)=>new URLSearchParams({root:volume!.id,path:entry});
  const getFile=(entry:string)=>'/api'+prefix+'/file?'+address(entry);
  const mutation=(operation:object)=>api(prefix+'/mutation',{root:volume!.id,...operation});
  const join=(name:string)=>path?path+'/'+name:name;
  function historyFor(file:string) {
    for (const item of syncs) {
      if (item.direction!=='two-way') continue;
      const anchor=item.node===server?.id&&item.root===volume?.id?item.path:
        item.target===server?.id&&item.targetRoot===volume?.id?item.targetPath:undefined;
      if (anchor!==undefined&&(!anchor||file.startsWith(anchor+'/')))
        return {id:item.id,path:anchor?file.slice(anchor.length+1):file};
    }
    return null;
  }
  function closeFileHistory() {
    if (fileHistory?.fromDeleted) setDeletedOpen(true);
    setFileHistory(null);
  }

  function startSync() {
    const source={node:server!.id,root:volume!.id,path};
    setPrompt({title:'Chọn thư mục đích',body:<SyncDestinationPicker
      source={server!.label+' · '+volume!.label+(path?' / '+path:'')} peer={peer!}
      sourceWritable={Boolean(listing.data?.syncDestination)}
      save={(destination,direction)=>api('/files/syncs',{...source,destination,direction})} saved={()=>{
        setPrompt(null);setSyncRev(value=>value+1);setSyncOpen(true);
      }}/>});
  }

  function openPairFolder(job:FolderSync,source=false) {
    setSelected(source?job.node:job.target);setRoot(source?job.root:job.targetRoot);
    navigate(source?job.path:job.targetPath??job.id);setNotice('');setSyncOpen(false);
  }

  function upload() {
    setPrompt({title:'Tải tệp lên máy chủ',body:<ActionForm label="Tải lên" saved={()=>saved('Đã lưu trên '+server!.label+'.')} run={async data=>{
      const file=data.get('file');
      if (!(file instanceof File)||!file.name) throw new Error('Hãy chọn tệp.');
      if (file.size>64*1024*1024) throw new Error('Mỗi tệp tải lên tối đa 64 MiB.');
      const result=await fetch(getFile(join(file.name)),{method:'POST',body:file,headers:{'Content-Type':'application/octet-stream'}});
      if (!result.ok) throw new Error((await result.json().catch(()=>null))?.message??'Không thể tải tệp.');
    }}><label>Chọn tệp<input name="file" type="file" required/></label>
      <p>Tệp tối đa 64 MiB. Đích lưu là thư mục đang mở.</p>
    </ActionForm>});
  }

  function move(entry:StorageEntry,action:'move'|'copy') {
    const cross=action==='copy'&&entry.type==='file';
    setPrompt({title:(action==='move'?'Đổi tên hoặc di chuyển':'Sao chép')+' · '+entry.name,body:
      <ActionForm label={action==='move'?'Di chuyển':'Sao chép'} saved={()=>saved()} run={data=>{
        const node=String(data.get('node'));
        const destination={root:String(data.get('root')),path:String(data.get('path'))};
        return node!==server!.id
          ?api('/hosts/copy',{from:{node:server!.id,root:volume!.id,path:entry.path},to:{node,...destination}})
          :mutation({operation:action,path:entry.path,destination});
      }}><Destination nodes={nodes.data??[]} node={server!.id} root={volume!.id}
        path={action==='move'?entry.path:join('Bản sao '+entry.name)} cross={cross}/></ActionForm>});
  }

  function preview(entry:StorageEntry) {
    setPrompt({title:entry.name,body:<FilePreview url={getFile(entry.path)} entry={entry}/>});
  }
  function archive(entry:StorageEntry,operation:'archive'|'extract') {
    const label=operation==='archive'?'Tạo gói nén':'Giải nén';
    const parent=entry.path.split('/').slice(0,-1).join('/');
    const targetName=operation==='archive'?entry.name+'.tar.gz':entry.name.replace(/\.tar\.gz$/,'')+' · Giải nén';
    setPrompt({title:label+' · '+entry.name,body:<ActionForm label={label} saved={()=>saved()} run={data=>mutation({
      operation,path:entry.path,destination:{root:volume!.id,path:String(data.get('destination'))},
    })}><label>Đường dẫn đích<input name="destination" required defaultValue={(parent?parent+'/':'')+targetName}/></label>
    <p>Hỗ trợ .tar.gz với tối đa 4.000 mục và 192 MiB dữ liệu trước khi nén.</p></ActionForm>});
  }
  function permissions(entry:StorageEntry) {
    setPrompt({title:'Quyền Unix · '+entry.name,body:<ActionForm label="Lưu quyền" saved={()=>saved()}
      run={data=>mutation({operation:'chmod',path:entry.path,mode:String(data.get('mode'))})}>
      <label>Quyền ba chữ số, ví dụ 640 hoặc 750<input name="mode" pattern="[0-7][0145][0145]" defaultValue={entry.mode} required/></label>
      <p>Nhóm và người khác có thể được cấp quyền đọc hoặc mở. Quyền ghi áp dụng cho chủ sở hữu.</p>
    </ActionForm>});
  }

  if ('__TAURI_INTERNALS__' in window) return <p className="notice">Truy cập mục Tệp bằng trình duyệt web.</p>;
  if (nodes.loading) return <p className="notice">Đang kết nối hai máy chủ…</p>;
  if (nodes.error) return <p className="error" role="alert">{nodes.error}</p>;
  if (!server) return <p className="notice">Chưa cấu hình máy chủ lưu trữ.</p>;
  const parts=path?path.split('/'):[];
  const hidden=visibleBase?visibleBase.split('/').length:0;
  const diskRows=(disks.data?.blockdevices??[]).flatMap(function rows(disk):Disk[]{return [disk,...(disk.children??[]).flatMap(rows)];});
  const drives=diskRows.filter(row=>row.type==='disk');
  return <>
    <Nodes nodes={nodes.data??[]} active={server.id} pick={id=>{setSelected(id);setRoot('');navigate(null);setNotice('');}}/>
    {admin&&drives.length>0&&<div className="ops-nodes" aria-label="Mở ổ đĩa">
      {drives.map(drive=>{
        const start=drive.volumes?.find(item=>item.system)??drive.volumes?.[0];
        return <button key={drive.name} className={'ops-node '+(drive.volumes?.some(item=>item.id===volume?.id)?'ops-selected':'')}
          disabled={!start} aria-pressed={Boolean(drive.volumes?.some(item=>item.id===volume?.id))}
          onClick={()=>{if(start)chooseVolume(start.id);}}>
          <span className="ops-status online"/><span><strong>Ổ {drive.name}</strong>
            <small>{size(drive.size)} · {start?'Mở dữ liệu':'Chưa gắn phân vùng dữ liệu'}</small></span>
        </button>;
      })}
    </div>}
    {admin&&<details className="panel ops-disk-list">
      <summary>Ổ đĩa và phân vùng · {server.label}</summary>
      {disks.error&&<p className="error inset" role="alert">{disks.error}</p>}
      <div className="table-scroll"><table><thead><tr><th>Thiết bị</th><th>Loại</th><th>Dung lượng</th><th>Còn trống</th><th>Hệ tệp</th><th>Điểm gắn</th><th></th></tr></thead>
        <tbody>{diskRows.map(disk=><tr key={disk.name}><td>{disk.name}</td><td>{{disk:'Ổ đĩa',part:'Phân vùng'}[disk.type]??disk.type}</td>
          <td>{size(disk.size)}</td><td>{disk.fsavail==null?'—':size(disk.fsavail)}</td>
          <td>{disk.fstype??'—'}</td><td>{disk.mountpoints?.filter(Boolean).join(', ')||'—'}</td>
          <td>{disk.type!=='disk'&&disk.volumes?.map(item=><button key={item.id} onClick={()=>chooseVolume(item.id)}>Mở {item.mount}</button>)}</td></tr>)}
          {!diskRows.length&&<tr><td colSpan={7} className="empty">{disks.loading?'Đang đọc thông tin ổ đĩa…':'Chưa có dữ liệu ổ đĩa'}</td></tr>}
        </tbody></table></div>
    </details>}
    {admin&&server.info?.sync&&<p className={'notice '+(server.info.sync.state==='error'?'error':'')} role="status">
      Bản sao tệp {server.info.sync.state==='ok'?'đã đồng bộ':'đang gặp lỗi'}
      {server.info.sync.lastSuccess?' · Lần thành công '+formatDate.format(new Date(server.info.sync.lastSuccess)):''}
    </p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <section className="panel ops-files">
      <aside className="ops-roots"><h2>Vùng lưu trữ</h2>
        {roots.map(item=><button key={item.id} aria-pressed={item.id===volume?.id} onClick={()=>{setRoot(item.id);navigate(null);}}>
          <strong>{item.label}</strong><small>{item.online===false?'Chưa gắn':item.capacity?size(item.available)+' khả dụng':(item.writable?'Đọc và ghi':'Chỉ đọc')}</small>
        </button>)}
        {!admin&&shortcuts.map(item=><button key={item.path} aria-pressed={item.path===path} onClick={()=>navigate(item.path)}>
          {item.path||'Toàn bộ vùng chia sẻ'}</button>)}
        {!roots.length&&<p>Chưa có vùng chia sẻ.</p>}
      </aside>
      <div className="ops-file-content">
        {volume&&<>
          <header className="ops-toolbar">
            <nav className="ops-crumbs" aria-label="Đường dẫn thư mục"><button onClick={()=>navigate(visibleBase)}>{visibleBase||volume.label}</button>
              {parts.slice(hidden).map((part,index)=><button key={index} onClick={()=>navigate(parts.slice(0,index+hidden+1).join('/'))}>› {part}</button>)}
            </nav>
            <div className="ops-actions">
              {admin&&volume.writable&&<button aria-pressed={trash} onClick={()=>{setTrash(!trash);setOffset(0);}}>Thùng rác</button>}
              {manage&&!trash&&volume.online!==false&&<>
                <button onClick={()=>setPrompt({title:'Quyền thư mục',body:<FolderPermissions target={{node:server.id,root:volume.id,path}}/>})}>Quyền thư mục</button>
                <button onClick={()=>setPrompt({title:'Chia sẻ thư mục',body:<CreateFileLink target={{node:server.id,root:volume.id,path}}/>})}>Chia sẻ thư mục</button>
              </>}
              {admin&&<button onClick={()=>setPrompt({title:'Liên kết đã tạo',body:<ManageFileLinks/>})}>Liên kết</button>}
              {admin&&<button onClick={()=>setSyncOpen(true)}>Lịch đồng bộ</button>}
              {admin&&syncs.some(item=>item.direction==='two-way')&&<button onClick={()=>{
                setLastDeletedSearch(null);setDeletedOpen(true);
              }}>Tệp đã xóa</button>}
              {admin&&!trash&&listing.data?.syncable&&peer&&
                <button onClick={twoWay?()=>setSyncOpen(true):startSync}>
                  {twoWay?syncLabels[twoWay.state]:currentSyncs.length?'Thêm cặp đồng bộ':'Đồng bộ thư mục này'}</button>}
              {admin&&volume.mountable&&<button onClick={()=>setPrompt({
                title:volume.online?'Ngắt nguồn từ xa':'Kết nối nguồn từ xa',
                body:<ActionForm label={volume.online?'Ngắt kết nối':'Kết nối'} saved={()=>saved('Đã gửi thao tác. Tải lại để xem trạng thái gắn.')}
                  run={()=>api(prefix+'/mount',{root:volume.id,action:volume.online?'disconnect':'connect'})}><p>{volume.label}</p></ActionForm>,
              })}>{volume.online?'Ngắt nguồn':'Gắn nguồn'}</button>}
              {!trash&&writable&&<>
                <button onClick={()=>setPrompt({title:'Tạo thư mục',body:<ActionForm label="Tạo thư mục" saved={()=>saved()}
                  run={data=>mutation({operation:'mkdir',path:join(String(data.get('name')))})}>
                  <label>Tên thư mục<input name="name" required/></label></ActionForm>})}>Tạo thư mục</button>
                <button className="primary" onClick={upload}>Tải tệp lên</button>
              </>}
            </div>
          </header>
          {!trash&&<form className="ops-search" onSubmit={event=>{event.preventDefault();setOffset(0);setSearch(query);}}>
            <input aria-label="Tìm tệp trong thư mục" placeholder="Tìm trong thư mục này" value={query} onChange={e=>setQuery(e.target.value)}/>
            <label className="ops-search-depth"><input type="checkbox" checked={recursive} onChange={event=>{setRecursive(event.target.checked);setOffset(0);}}/> Bao gồm thư mục con</label>
            <button>Tìm</button><button type="button" onClick={()=>{setQuery('');setSearch('');setOffset(0);}}>Xóa bộ lọc</button>
          </form>}
          {listing.data?.truncated&&<p className="notice inset">Đã xét 20.000 mục. Chọn thư mục gần hơn để thu hẹp bộ lọc.</p>}
          {(trash?discarded.error:listing.error)&&<p className="error inset" role="alert">{trash?discarded.error:listing.error}</p>}
          <div className="table-scroll">{trash?
            <table><thead><tr><th>Vị trí trước khi xóa</th><th>Đã chuyển lúc</th><th></th></tr></thead><tbody>
              {discarded.data?.map(item=><tr key={item.ticket}><td>{item.path}</td><td>{formatDate.format(new Date(item.at))}</td>
                <td><button onClick={()=>setPrompt({title:'Khôi phục vào vị trí cũ',body:<ActionForm label="Khôi phục"
                  saved={()=>saved()} run={()=>mutation({operation:'restore',path:'',ticket:item.ticket})}><p>{item.path}</p></ActionForm>})}>Khôi phục</button></td></tr>)}
              {!discarded.data?.length&&<tr><td className="empty" colSpan={3}>{discarded.loading?'Đang tải…':'Thùng rác trống'}</td></tr>}
            </tbody></table>:
            <table><thead><tr><th>Tên</th><th>Kích thước</th><th>Thay đổi</th><th>Quyền Unix</th><th>Thao tác</th></tr></thead><tbody>
              {listing.data?.entries.map(entry=><tr key={entry.path}>
                <td><button className="ops-entry" onClick={()=>entry.linkedRoot?chooseVolume(entry.linkedRoot):entry.type==='directory'?navigate(entry.path):preview(entry)}>
                  <span className={entry.type==='directory'?'ops-folder-icon':'ops-file-icon'} aria-hidden="true"/>{search&&recursive?entry.path:entry.name}</button>
                  {volumeSyncs.has(entry.path)&&
                    <small className="ops-row-sub">{volumeSyncs.get(entry.path)!.length===1
                      ?syncLabels[volumeSyncs.get(entry.path)![0]!.state]:volumeSyncs.get(entry.path)!.length+' cặp đồng bộ'}</small>}</td>
                <td>{entry.type==='directory'?'—':size(entry.size)}</td><td>{formatDate.format(new Date(entry.modifiedAt))}</td>
                <td><code>{entry.mode}</code></td><td><div className="row-actions">
                  {entry.linkedRoot?<button onClick={()=>chooseVolume(entry.linkedRoot!)}>Mở vùng chia sẻ</button>:<>
                  {entry.type==='file'&&<>
                    <a className="button-link" href={getFile(entry.path)} download={entry.name}>Tải</a>
                    {admin&&historyFor(entry.path)&&<button onClick={()=>setFileHistory(historyFor(entry.path))}>
                      Lịch sử phiên bản</button>}
                  </>}
                  <button onClick={()=>move(entry,'copy')}>Sao chép</button>
                  {manage&&<button onClick={()=>setPrompt({title:'Chia sẻ · '+entry.name,body:
                    <CreateFileLink target={{node:server.id,root:volume.id,path:entry.path}}/>})}>Chia sẻ</button>}
                  {writable&&<><button onClick={()=>move(entry,'move')}>Di chuyển</button>
                    <button onClick={()=>archive(entry,entry.type==='file'&&entry.name.endsWith('.tar.gz')?'extract':'archive')}>
                      {entry.type==='file'&&entry.name.endsWith('.tar.gz')?'Giải nén':'Nén'}</button>
                    {admin&&<button onClick={()=>permissions(entry)}>Quyền Unix</button>}
                    <button onClick={()=>setPrompt({title:'Chuyển vào thùng rác',body:<ActionForm label="Chuyển vào thùng rác"
                      run={()=>mutation({operation:'trash',path:entry.path})} saved={()=>saved()}><p>{entry.name}</p></ActionForm>})}>Bỏ vào rác</button></>}
                  </>}
                </div></td></tr>)}
              {!listing.data?.entries.length&&<tr><td className="empty" colSpan={5}>{listing.loading?'Đang tải…':'Chưa có tệp hoặc thư mục'}</td></tr>}
            </tbody></table>}</div>
          {!trash&&(offset>0||listing.data?.nextOffset!=null)&&<footer className="pagination">
            <button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-200))}>Trước</button>
            <button disabled={listing.data?.nextOffset==null} onClick={()=>setOffset(listing.data!.nextOffset!)}>Sau</button>
          </footer>}
        </>}
        {!volume&&<p className="inset">Máy này chưa trả về vùng lưu trữ khả dụng.</p>}
      </div>
    </section>
    {prompt&&<Dialog prompt={prompt} close={()=>setPrompt(null)}/>}
    {syncOpen&&<Dialog prompt={{title:'Lịch đồng bộ thư mục',wide:true,body:<SyncSchedule jobs={syncs} error={syncError}
      nodes={nodes.data??[]} openFolder={openPairFolder} refresh={()=>setSyncRev(value=>value+1)}/>}}
      close={()=>setSyncOpen(false)}/>}
    {fileHistory&&historyJob&&<Dialog prompt={{title:'Lịch sử phiên bản',wide:true,body:<SyncConflicts job={historyJob}
      file={fileHistory.path} fromDeleted={fileHistory.fromDeleted} label={id=>nodes.data?.find(item=>item.id===id)?.label??id}
      back={closeFileHistory}/>}}
      close={()=>setFileHistory(null)}/>}
    {deletedOpen&&<Dialog prompt={{title:'Tệp đã xóa',wide:true,body:<DeletedFiles
      jobs={syncs.filter(item=>item.direction==='two-way')} nodes={nodes.data??[]} initialPair={twoWay?.id}
      resume={lastDeletedSearch} open={(search,path)=>{
        setLastDeletedSearch(search);setDeletedOpen(false);setFileHistory({id:search.id,path,fromDeleted:true});
      }}/>}} close={()=>setDeletedOpen(false)}/>}
  </>;
}

function DeletedFiles({jobs,nodes,initialPair,resume,open}:{jobs:FolderSync[];nodes:Node[];initialPair?:string;
  resume:DeletedSearch|null;open:(search:DeletedSearch,path:string)=>void}) {
  const [id,setId]=useState(resume?.id??initialPair??jobs[0]?.id??'');
  const [draft,setDraft]=useState(resume?.q??''),[q,setQuery]=useState(resume?.q??'');
  const [offset,setOffset]=useState(resume?.offset??0),[revision,setRevision]=useState(0);
  const label=(node:string)=>nodes.find(item=>item.id===node)?.label??node;
  const selected=jobs.find(item=>item.id===id)??jobs[0];
  const query=new URLSearchParams({q,offset:String(offset)});
  const result=resource<{items:DeletedVersionFile[];nextOffset:number|null;missingRoots?:string[]}>(
    selected?'/files/syncs/'+selected.id+'/deleted?'+query:null,revision);
  return <>
    <label>Cặp đồng bộ hai chiều<select aria-label="Cặp đồng bộ hai chiều" value={selected?.id??''}
      onChange={event=>{setId(event.target.value);setOffset(0);}}>
      {jobs.map(item=><option key={item.id} value={item.id}>
        {label(item.node)} · {item.path||item.root} ↔ {label(item.target)} · {item.targetPath||item.targetRoot}
      </option>)}
    </select></label>
    <form className="ops-search" onSubmit={event=>{event.preventDefault();setQuery(draft.trim());setOffset(0);setRevision(value=>value+1);}}>
      <input aria-label="Tìm tệp đã xóa" placeholder="Tên tệp hoặc đường dẫn cũ" maxLength={180}
        value={draft} onChange={event=>setDraft(event.target.value)}/>
      <button type="submit">Tìm</button>
      <button type="button" onClick={()=>setRevision(value=>value+1)}>Kiểm tra lại</button>
    </form>
    {result.loading&&<p role="status">Đang kiểm tra trên cả hai máy…</p>}
    {result.error&&<p className="error" role="alert">{result.error}</p>}
    {Boolean(result.data?.missingRoots?.length)&&<p className="notice">
      DotoApp sẽ tạo lại thư mục gốc còn thiếu khi khôi phục bản đã chọn.
      {' '}{result.data!.missingRoots!.map(label).join(' · ')}
    </p>}
    {result.data?.items.map(item=><section key={item.path} className="ops-sync-job">
      <strong>{item.path}</strong>
      <small className="ops-row-sub">{item.missing==='both'?'Đã mất trên cả hai máy':
        'Đã mất trên '+label(item.missing==='left'?selected!.node:selected!.target)}</small>
      <small className="ops-row-sub">{item.versions} bản lưu · Lần lưu gần nhất {formatDate.format(new Date(item.savedAt))}</small>
      <div className="row-actions">
        <button onClick={()=>open({id:selected!.id,q,offset},item.path)}>Xem lịch sử phiên bản</button>
      </div>
    </section>)}
    {result.data?.items.length===0&&<p>{result.data.nextOffset==null
      ?'Chưa thấy tệp đã xóa có bản lưu trong kết quả này.'
      :'Chưa thấy tệp đã xóa trong phần vừa kiểm tra. Bấm Sau hoặc tìm theo tên tệp.'}</p>}
    {(offset>0||result.data?.nextOffset!=null)&&<div className="row-actions">
      <button disabled={result.loading||!offset} onClick={()=>setOffset(Math.max(0,offset-200))}>Trước</button>
      <button disabled={result.loading||result.data?.nextOffset==null} onClick={()=>setOffset(result.data!.nextOffset!)}>Sau</button>
    </div>}
  </>;
}

function SyncDestinationPicker({source,sourceWritable,peer,save,saved}:{source:string;sourceWritable:boolean;peer:Node;
  save:(target:{root:string;path:string},direction:SyncDirection)=>Promise<unknown>;saved:()=>void}) {
  const roots=peer.info?.roots.filter(item=>item.writable&&item.online!==false&&
    (!item.kind||item.kind==='local'||item.kind==='disk'))??[];
  const [rootId,setRoot]=useState(roots.find(item=>item.kind==='disk')?.id??roots[0]?.id??'');
  const [path,setPath]=useState(''),[offset,setOffset]=useState(0);
  const [direction,setDirection]=useState<SyncDirection>('one-way');
  const root=roots.find(item=>item.id===rootId);
  const query=root?new URLSearchParams({root:root.id,path,offset:String(offset)}):null;
  const route=query?'/hosts/'+peer.id+'/files?'+query:null;
  const listing=resource<Listing>(route,0);
  const parts=path?path.split('/'):[];
  function navigate(folder:string) {setPath(folder);setOffset(0);}
  function selectRoot(id:string) {setRoot(id);navigate('');}

  return <ActionForm label="Bật đồng bộ" blocked={!root||listing.loading||!listing.data?.syncDestination}
    run={()=>save({root:root!.id,path},direction)} saved={saved}>
    <p><strong>Nguồn</strong> · {source}</p>
    <p><strong>Máy đích</strong> · {peer.label}</p>
    <label>Vùng lưu trữ đích<select value={rootId} onChange={event=>selectRoot(event.target.value)}>
      {!roots.length&&<option value="">Chưa có vùng ghi khả dụng</option>}
      {roots.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
    </select></label>
    {root&&<>
      <nav className="ops-crumbs" aria-label="Đường dẫn đích">
        <button type="button" onClick={()=>navigate('')}>{root.label}</button>
        {parts.map((part,index)=><button type="button" key={index} onClick={()=>navigate(parts.slice(0,index+1).join('/'))}>› {part}</button>)}
      </nav>
      <div className="ops-sync-picker" aria-label="Thư mục trên máy đích">
        {listing.data?.entries.filter(item=>item.type==='directory'&&(!item.linkedRoot||roots.some(r=>r.id===item.linkedRoot)))
          .map(item=><button type="button" key={item.path} className="ops-entry" onClick={()=>
            item.linkedRoot?selectRoot(item.linkedRoot):navigate(item.path)}>
            <span className="ops-folder-icon" aria-hidden="true"/>{item.name}
          </button>)}
        {listing.loading&&<p>Đang đọc thư mục…</p>}
        {listing.error&&<p className="error" role="alert">{listing.error}</p>}
      </div>
      {(offset>0||listing.data?.nextOffset!=null)&&<div className="row-actions">
        <button type="button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-200))}>Trước</button>
        <button type="button" disabled={listing.data?.nextOffset==null} onClick={()=>setOffset(listing.data!.nextOffset!)}>Sau</button>
      </div>}
      {!listing.loading&&listing.data&&!listing.data.syncDestination&&<small>Mở một thư mục dữ liệu có quyền ghi để đặt làm đích.</small>}
    </>}
    <label>Chế độ đồng bộ<select value={direction} onChange={event=>setDirection(event.target.value as SyncDirection)}>
      <option value="one-way">Một chiều</option>
      <option value="two-way" disabled={!sourceWritable}>Hai chiều</option>
    </select></label>
    {direction==='two-way'
      ?<small>Cả hai máy nhận tệp mới và thay đổi. Khi cùng sửa một tệp, DotoApp giữ nguyên hai bản và lưu chúng trong Lịch đồng bộ.</small>
      :<small>Tệp mới và thay đổi được chép một chiều. Hai chế độ chạy mỗi 5 phút và giữ dữ liệu khi xóa ở một máy.</small>}
  </ActionForm>;
}

function SyncSchedule({jobs,error,nodes,openFolder,refresh}:{jobs:FolderSync[];error:string;nodes:Node[];
  openFolder:(job:FolderSync,source?:boolean)=>void;refresh:()=>void}) {
  const [busy,setBusy]=useState(''),[failure,setFailure]=useState('');
  const [history,setHistory]=useState('');
  const label=(id:string)=>nodes.find(node=>node.id===id)?.label??id;
  const rootLabel=(node:string,root:string)=>nodes.find(item=>item.id===node)?.info?.roots.find(item=>item.id===root)?.label??root;
  async function change(job:FolderSync,action:FolderSyncAction|SyncDirection) {
    setBusy(job.id);setFailure('');
    try {
      const path='/files/syncs/'+job.id;
      if (action==='one-way'||action==='two-way') await api(path+'/mode',{direction:action});
      else await api(path,{action});
      refresh();
    }
    catch(problem) {setFailure((problem as Error).message);}
    finally {setBusy('');}
  }
  const viewing=jobs.find(job=>job.id===history);
  if (viewing) return <SyncConflicts job={viewing} label={label} back={()=>setHistory('')}/>;
  return <>
    {(failure||error)&&<p className="error" role="alert">{failure||error}</p>}
    {jobs.length===0&&!error&&<p>Chưa có lịch. Mở thư mục trên ổ và chọn Đồng bộ thư mục này.</p>}
    {jobs.map(job=><section key={job.id} className="ops-sync-job">
      <strong>{label(job.node)} {job.direction==='two-way'?'↔':'→'} {label(job.target)}</strong>
      <small className="ops-row-sub">Nguồn · {rootLabel(job.node,job.root)}{job.path?' / '+job.path:''}</small>
      <small className="ops-row-sub">Đích · {rootLabel(job.target,job.targetRoot)}{job.paired&&job.targetPath?' / '+job.targetPath:''}</small>
      <p><span className={'pill '+(job.state==='ok'?'good':job.state==='error'||job.state==='conflict'?'bad':'')}>{syncLabels[job.state]}</span>
        {' · '+(job.direction==='two-way'?'Hai chiều':'Một chiều')}
        {job.state!=='paused'&&job.state!=='running'&&' · Lượt tiếp theo '+formatDate.format(new Date(job.nextRunAt))}
      </p>
      {job.lastSuccessAt&&<small className="ops-row-sub">Lần thành công gần nhất {formatDate.format(new Date(job.lastSuccessAt))}
        {job.fileCount!=null&&' · '+job.fileCount+' tệp đã chép'}
        {job.byteCount!=null&&' · '+size(Number(job.byteCount))}
        {Boolean(job.skippedCount)&&' · '+job.skippedCount+' mục không đủ điều kiện'}</small>}
      {job.lastError&&<p className="error">{job.lastError}</p>}
      <div className="row-actions">
        {job.state==='paused'?<>
          <button disabled={Boolean(busy)} onClick={()=>void change(job,'resume')}>Tiếp tục</button>
          <button disabled={Boolean(busy)} onClick={()=>void change(job,'remove')}>Bỏ lịch, giữ bản sao</button>
        </>:<>
          <button disabled={Boolean(busy)||job.state==='running'} onClick={()=>void change(job,'run')}>Đồng bộ ngay</button>
          <button disabled={Boolean(busy)} onClick={()=>void change(job,'pause')}>Tạm dừng</button>
        </>}
        {(job.paired||job.lastSuccessAt)&&<button disabled={!nodes.find(node=>node.id===job.target)?.available}
          onClick={()=>openFolder(job)}>{job.paired?'Mở thư mục đích':'Mở bản sao'}</button>}
        {job.direction==='two-way'&&<button onClick={()=>openFolder(job,true)}>Mở thư mục nguồn</button>}
        {job.paired&&<button disabled={Boolean(busy)||job.state==='running'}
          onClick={()=>void change(job,job.direction==='two-way'?'one-way':'two-way')}>
          {job.direction==='two-way'?'Chuyển sang một chiều':'Bật hai chiều'}
        </button>}
        {job.hasConflictHistory&&<button onClick={()=>setHistory(job.id)}>
          {job.conflicts?job.conflicts+' xung đột':'Lịch sử xung đột'}</button>}
      </div>
    </section>)}
  </>;
}

function SyncConflicts({job,label,back,file,fromDeleted=false}:{job:FolderSync;label:(id:string)=>string;back:()=>void;
  file?:string;fromDeleted?:boolean}) {
  const [offset,setOffset]=useState(0);
  const [opened,setOpened]=useState<{item:FolderSyncConflict;side?:RestoreSide}|null>(null);
  const [refresh,setRefresh]=useState(0);
  const revision=Math.max(Date.parse(job.finishedAt??'')||0,Date.parse(job.resolutionUpdatedAt??'')||0)+refresh;
  const route='/files/syncs/'+job.id+(file===undefined?'/conflicts?offset='+offset:
    '/versions?'+new URLSearchParams({path:file,offset:String(offset)}));
  const events=resource<{replicaRoot:string;items:FolderSyncConflict[];nextOffset:number|null}>(
    route,revision);
  const version=(node:string,item:FolderSyncConflict)=>
    '/api/hosts/'+node+'/file?'+new URLSearchParams({root:events.data!.replicaRoot,path:item.id+'/'+item.filename});
  if (opened) {
    const current=events.data?.items.find(item=>item.id===opened.item.id)??opened.item;
    return <ConflictReview key={current.id} job={job} item={current} label={label} busy={events.loading}
      restoreSide={opened.side} back={()=>setOpened(null)} refresh={()=>setRefresh(value=>value+1)} fileHistory={file!==undefined}/>;
  }
  return <>
    {file===undefined&&<button onClick={back}>Quay lại lịch đồng bộ</button>}
    {fromDeleted&&<button onClick={back}>Quay lại tệp đã xóa</button>}
    <h3>{file??('Xung đột · '+label(job.node)+' ↔ '+label(job.target))}</h3>
    {events.error&&<p className="error" role="alert">{events.error}</p>}
    {events.loading&&<p>{file===undefined?'Đang tải xung đột…':'Đang tải phiên bản…'}</p>}
    {file!==undefined&&events.data?.items.length===0&&<p>Chưa có phiên bản đã lưu. DotoApp lưu phiên bản trong lượt đồng bộ hai chiều.</p>}
    {events.data?.items.map(item=><section key={item.id} className="ops-sync-job">
      <strong>{item.path}</strong>
      <small className="ops-row-sub">{formatDate.format(new Date(item.createdAt))} · {item.kind==='sync-version'?'Tự lưu khi đồng bộ':
        item.kind==='restore-backup'?'Bản trước khi khôi phục':item.resolvedAt?'Đã xử lý':
        item.kind==='type'?'Tệp và thư mục trùng tên':'Hai bản có nội dung khác nhau'}</small>
      {item.resolutionState&&<small className="ops-row-sub">{resolutionLabel(item)}</small>}
      {item.restore&&<small className="ops-row-sub">{restoreLabel(item.restore.state)}</small>}
      <div className="row-actions">
        {(item.leftSaved||item.rightSaved)&&<button onClick={()=>setOpened({item})}>
          {item.leftSaved&&item.rightSaved?'Xem hai bản':'Xem bản đã lưu'}</button>}
        {item.leftSaved&&<a className="button-link" href={version(job.node,item)} download={item.filename}>Tải bản {label(job.node)}</a>}
        {item.rightSaved&&<a className="button-link" href={version(job.target,item)} download={item.filename}>Tải bản {label(job.target)}</a>}
        {item.resolvedAt&&job.direction==='two-way'&&<>
          {item.leftSaved&&<button onClick={()=>setOpened({item,side:'left'})}>Khôi phục bản {label(job.node)}</button>}
          {item.rightSaved&&<button onClick={()=>setOpened({item,side:'right'})}>Khôi phục bản {label(job.target)}</button>}
        </>}
      </div>
    </section>)}
    {(offset>0||events.data?.nextOffset!=null)&&<div className="row-actions">
      <button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-50))}>Trước</button>
      <button disabled={events.data?.nextOffset==null} onClick={()=>setOffset(events.data!.nextOffset!)}>Sau</button>
    </div>}
  </>;
}

function resolutionLabel(item:FolderSyncConflict) {
  switch(item.resolutionState) {
    case 'queued': return 'Đã nhận lựa chọn';
    case 'running': return 'Đang áp dụng trên hai máy';
    case 'retry': return 'Chờ thử lại';
    case 'stale': return 'Cần xem lại bản hiện hành';
    case 'done': return 'Đã áp dụng trên cả hai máy';
    default: return '';
  }
}

function restoreLabel(state:NonNullable<FolderSyncConflict['restore']>['state']) {
  switch(state) {
    case 'queued': return 'Đã nhận yêu cầu khôi phục';
    case 'running': return 'Đang khôi phục trên hai máy';
    case 'retry': return 'Khôi phục đang chờ thử lại';
    case 'stale': return 'Cần xem lại tệp hiện hành';
    case 'done': return 'Đã khôi phục trên cả hai máy';
  }
}

function ConflictReview({job,item,label,busy,restoreSide,back,refresh,fileHistory=false}:{job:FolderSync;item:FolderSyncConflict;
  label:(id:string)=>string;busy:boolean;restoreSide?:RestoreSide;back:()=>void;refresh:()=>void;fileHistory?:boolean}) {
  const [choice,setChoice]=useState<ConflictChoice|null>(null);
  const [submitted,setSubmitted]=useState(false);
  const [restore,setRestore]=useState(()=>restoreSide?{side:restoreSide,requestId:crypto.randomUUID()}:null);
  const [restoreSent,setRestoreSent]=useState<string|null>(null);
  const route='/files/syncs/'+job.id+'/conflicts/'+item.id;
  const versions=resource<ConflictVersions>(route+'/versions',0);
  const pending=item.resolutionState==='queued'||item.resolutionState==='running'||item.resolutionState==='retry';
  const awaitingRestore=Boolean(restoreSent&&item.restore?.id!==restoreSent);
  const restorePending=awaitingRestore||item.restore?.state==='queued'||item.restore?.state==='running'||item.restore?.state==='retry';
  const canRestore=Boolean(item.resolvedAt&&job.direction==='two-way');
  const replicas=[
    {node:job.node,side:'left' as const,saved:item.leftSaved,bytes:versions.data?.leftSize},
    {node:job.target,side:'right' as const,saved:item.rightSaved,bytes:versions.data?.rightSize},
  ];
  const labels={left:'Giữ bản '+label(job.node),right:'Giữ bản '+label(job.target),both:'Giữ cả hai'};
  async function apply(selected:ConflictChoice) {
    await api(route+'/resolve',{choice:selected});
  }
  function applied() {setSubmitted(true);refresh();}
  function selectRestore(side:RestoreSide) {setRestore({side,requestId:crypto.randomUUID()});setRestoreSent(null);}
  function restored(id:string) {setRestore(null);setRestoreSent(id);refresh();}

  return <>
    <button onClick={back}>{fileHistory?'Quay lại lịch sử phiên bản':'Quay lại danh sách xung đột'}</button>
    <h3>{item.path}</h3>
    <div className="ops-conflict-comparison">
      {replicas.map(({node,side,saved,bytes})=><section key={node} aria-label={'Bản '+label(node)}>
        <h4>{label(node)}</h4>
        {saved&&bytes!=null?<FilePreview url={'/api/hosts/'+node+'/file?'+
          new URLSearchParams({root:versions.data!.replicaRoot,path:item.id+'/'+item.filename})}
          entry={{name:item.filename,size:bytes,modifiedAt:item.createdAt}}/>:
          <p>{versions.loading?'Đang tải bản xem trước…':'Bản xem trước chưa khả dụng.'}</p>}
        {canRestore&&saved&&<button className="ops-restore-version" disabled={busy||restorePending||bytes==null}
          onClick={()=>selectRestore(side)}>Khôi phục bản {label(node)}</button>}
      </section>)}
    </div>
    {versions.error&&<p className="error" role="alert">{versions.error}</p>}
    {awaitingRestore&&<p className="notice" role="status">Đã gửi yêu cầu khôi phục.</p>}
    {item.restore&&!awaitingRestore&&<p className="notice" role="status">{restoreLabel(item.restore.state)}
      {' · Bản '+label(item.restore.side==='left'?job.node:job.target)}</p>}
    {item.restore?.error&&!awaitingRestore&&<p className="error" role="alert">{item.restore.error}</p>}
    {item.restore?.state==='retry'&&<ActionForm label="Thử khôi phục lại ngay"
      run={()=>api(route+'/restore',{side:item.restore!.side,requestId:item.restore!.id})}
      saved={()=>restored(item.restore!.id)} blocked={busy}/>}
    {canRestore&&restore&&!restorePending&&<ActionForm key={restore.requestId} label="Khôi phục trên hai máy"
      run={()=>api(route+'/restore',restore)} saved={()=>restored(restore.requestId)}
      blocked={busy||replicas.find(version=>version.side===restore.side)?.bytes==null}>
      <p>Bản {label(restore.side==='left'?job.node:job.target)} sẽ được khôi phục về <strong>{item.path}</strong> trên cả hai máy.
        Nội dung hiện hành được lưu lại trong lịch sử.</p>
      <button type="button" onClick={()=>setRestore(null)}>Hủy</button>
    </ActionForm>}
    {item.resolutionState&&<p className="notice" role="status">{resolutionLabel(item)}
      {item.resolutionChoice?' · '+labels[item.resolutionChoice]:''}</p>}
    {item.resolutionError&&<p className="error" role="alert">{item.resolutionError}</p>}
    {item.resolutionState==='done'&&item.resolutionChoice==='both'&&
      <p>Bản thứ hai nằm cùng thư mục với tệp gốc dưới tên <strong>{item.copyPath.split('/').at(-1)}</strong>.</p>}
    {item.resolutionState==='retry'&&item.resolutionChoice&&<ActionForm label="Thử lại ngay"
      run={()=>apply(item.resolutionChoice!)} saved={applied} blocked={busy}/>}
    {item.canResolve&&!pending&&!item.resolvedAt&&<ActionForm label="Áp dụng trên hai máy"
      blocked={busy||(submitted&&item.resolutionState!=='stale')||!choice||replicas.some(item=>item.bytes==null)}
      run={()=>apply(choice!)} saved={applied}>
      <div role="radiogroup" aria-label="Cách xử lý xung đột" className="ops-conflict-choices">
        {(['left','right','both'] as const).map(value=><label key={value}>
          <input type="radio" name="resolution" value={value} checked={choice===value}
            onChange={()=>{setChoice(value);setSubmitted(false);}}/>{labels[value]}
        </label>)}
      </div>
      {choice==='both'&&<small>Bản {label(job.node)} giữ tên gốc. Bản {label(job.target)} được lưu cùng thư mục dưới tên
        {' '}<strong>{item.copyPath.split('/').at(-1)}</strong> trên cả hai máy.</small>}
      {submitted&&!item.resolutionState&&<small role="status">Đã gửi lựa chọn. Đang chờ xác minh trên hai máy.</small>}
    </ActionForm>}
  </>;
}

const textPreviewLimit=512*1024;
async function previewText(response:Response) {
  const reader=response.body?.getReader();
  if (!reader) return '';
  const decoder=new TextDecoder();
  let content='',remaining=textPreviewLimit;
  try {
    while (remaining>0) {
      const {value,done}=await reader.read();
      if (done) break;
      const bytes=value.subarray(0,remaining);
      content+=decoder.decode(bytes,{stream:true});
      remaining-=bytes.length;
    }
    return content+decoder.decode();
  } finally {await reader.cancel().catch(()=>undefined);}
}

function FilePreview({url,entry}:{url:string;entry:Pick<StorageEntry,'name'|'size'|'modifiedAt'>}) {
  const [text,setText]=useState(''),[image,setImage]=useState(''),[error,setError]=useState('');
  const plain=/\.(?:txt|md|csv|tsv|json|log|xml|svg|yaml|yml|ini|conf)$/i.test(entry.name);
  const raster=/\.(?:png|jpe?g|webp|gif|avif)$/i.test(entry.name)&&entry.size<=8*1024*1024;
  useEffect(()=>{
    if (!plain&&!raster) return;
    const controller=new AbortController();
    let object='';
    void fetch(url,{signal:controller.signal}).then(async result=>{
      if (!result.ok) throw new Error('Không tải được bản xem trước.');
      if (plain) {
        const preview=await previewText(result);
        if (!controller.signal.aborted) setText(preview);
      }
      else {
        const bytes=await result.arrayBuffer();
        if (controller.signal.aborted) return;
        const suffix=entry.name.split('.').at(-1)!.toLowerCase();
        object=URL.createObjectURL(new Blob([bytes],{type:'image/'+(suffix==='jpg'?'jpeg':suffix)}));
        setImage(object);
      }
    }).catch((e:Error)=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>{controller.abort();if(object)URL.revokeObjectURL(object);};
  },[url,plain,raster,entry.name]);
  return <><p>{size(entry.size)} · {formatDate.format(new Date(entry.modifiedAt))}</p>
    {error&&<p role="alert" className="error">{error}</p>}
    {plain&&<pre className="ops-preview">{text}</pre>}{image&&<img className="ops-preview-image" src={image} alt={entry.name}/>}
    {plain&&entry.size>textPreviewLimit&&<small className="ops-row-sub">Xem trước 512 KiB đầu tệp.</small>}
    {!plain&&!raster&&<p className="ops-row-sub">Tải tệp để mở bằng ứng dụng phù hợp.</p>}
    <a className="button-link" href={url} download={entry.name}>Tải tệp xuống</a></>;
}

export function HostServices({revision}:{revision:number}) {
  const [selected,setSelected]=useState(''),[refresh,setRefresh]=useState(0),[query,setQuery]=useState(''),[only,setOnly]=useState(false),[running,setRunning]=useState(true);
  const [prompt,setPrompt]=useState<Prompt|null>(null),[message,setMessage]=useState('');
  const nodes=resource<Node[]>('/hosts',revision);
  const node=nodes.data?.find(value=>value.id===selected)??nodes.data?.[0];
  const path=node?'/hosts/'+node.id+'/services':null;
  const services=resource<ManagedService[]>(path,revision+refresh);
  const results=services.data?.filter(item=>(!running||item.active==='active')&&(!only||item.manageable)&&
    (item.name+' '+(item.description??'')).toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))??[];
  const labels:Record<string,string>={active:'Đang chạy',inactive:'Đã dừng',failed:'Lỗi',activating:'Đang khởi động',deactivating:'Đang dừng'};
  function action(row:ManagedService,action:'stop'|'restart') {
    const label=action==='stop'?'Dừng dịch vụ':'Khởi động lại';
    setPrompt({title:label,body:<ActionForm label={label} run={()=>api(path!,{id:row.id,action})} saved={()=>{
      setPrompt(null);setRefresh(value=>value+1);setMessage('Máy chủ đã nhận thao tác cho '+row.name+'.');
    }}><p>{row.name} · {node?.label}</p></ActionForm>});
  }
  if ('__TAURI_INTERNALS__' in window) return <p className="notice">Quản trị dịch vụ bằng trình duyệt web.</p>;
  if (nodes.error) return <p className="error">{nodes.error}</p>;
  return <>
    <Nodes nodes={nodes.data??[]} active={node?.id} pick={setSelected}/>
    <section className="panel">
      <header className="panel-head"><h2>Dịch vụ {node?.label}</h2><button onClick={()=>setRefresh(value=>value+1)}>Cập nhật</button></header>
      <div className="filters ops-service-filters">
        <input aria-label="Tìm dịch vụ" placeholder="Tìm tên dịch vụ" value={query} onChange={event=>setQuery(event.target.value)}/>
        <label><input type="checkbox" checked={running} onChange={event=>setRunning(event.target.checked)}/> Đang chạy</label>
        <label><input type="checkbox" checked={only} onChange={event=>{setOnly(event.target.checked);if(event.target.checked)setRunning(false);}}/> Có quyền điều khiển</label>
      </div>
      {message&&<p className="notice inset" role="status">{message}</p>}
      {services.error&&<p className="error inset" role="alert">{services.error}</p>}
      <div className="table-scroll"><table><thead><tr><th>Dịch vụ</th><th>Phạm vi</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        {results.map(item=><tr key={item.scope+item.id}><td><strong>{item.name}</strong>{item.description&&<small className="ops-row-sub">{item.description}</small>}</td>
          <td>{{system:'Hệ thống',user:'Người dùng',managed:'Tiến trình'}[item.scope]??item.scope}</td>
          <td><span className={'pill '+(item.active==='active'?'good':item.active==='failed'?'bad':'')}>{labels[item.active]??item.active}</span></td>
          <td>{item.manageable?<div className="row-actions"><button disabled={item.active!=='active'} onClick={()=>action(item,'stop')}>Dừng</button>
            <button onClick={()=>action(item,'restart')}>Khởi động lại</button></div>:'Chỉ xem'}</td></tr>)}
        {!results.length&&<tr><td className="empty" colSpan={4}>{services.loading?'Đang tải…':'Chưa có dịch vụ phù hợp'}</td></tr>}
      </tbody></table></div>
    </section>
    {prompt&&<Dialog prompt={prompt} close={()=>setPrompt(null)}/>}
  </>;
}
