import { useEffect,useState,type FormEvent } from 'react';
import { columnsByKind,reportFields,reportInput,type ReportField,type ReportInput,type ReportKind,type ReportRow,type ShopReport } from '../contracts/shop-report.js';
import { api } from './api.js';
import { reportCsv,suggestColumns } from './shop-report-csv.js';

const platformLabel={TIKTOK_SHOP:'TikTok Shop',SHOPEE:'Shopee'};
const titles={ADS:'Quảng cáo từ sàn',FLASH_SALE:'Flash Sale từ sàn'};
const clock=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const pageSize=50;

function ReportTable({kind,rows}:{kind:ReportKind;rows:ReportRow[]}) {
  const columns=columnsByKind[kind].filter(field=>rows.some(row=>row[field]!==undefined));
  if(!rows.length) return null;
  return <div className="table-scroll"><table><thead><tr>{columns.map(field=><th key={field}>{reportFields[field]}</th>)}</tr></thead>
    <tbody>{rows.map((row,index)=><tr key={index}>{columns.map(field=><td key={field}>{row[field]??'—'}</td>)}</tr>)}</tbody>
  </table></div>;
}

function ImportReport({kind,saved}:{kind:ReportKind;saved:(message:string,id:string)=>void}) {
  const [source,setSource]=useState<(ReturnType<typeof reportCsv>&{meta:Omit<ReportInput,'rows'>})>();
  const [mapping,setMapping]=useState<Partial<Record<ReportField,number>>>({});
  const [preview,setPreview]=useState<ReportInput>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [count,setCount]=useState<number>();
  const clear=()=>{setSource(undefined);setPreview(undefined);setCount(undefined);setError('');};

  async function open(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();clear();setBusy(true);
    try {
      const form=new FormData(event.currentTarget),file=form.get('file');
      if(!(file instanceof File)||!file.size||file.size>5_000_000) throw new Error('Hãy chọn bản xuất CSV dưới 5 MB.');
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      const parsed=reportCsv(content,Number(form.get('header')));
      const meta={kind,platform:form.get('platform') as ReportInput['platform'],shop:String(form.get('shop')),
        from:String(form.get('from')),to:String(form.get('to'))};
      setSource({...parsed,meta});setCount(parsed.rows.length);
      setMapping(suggestColumns(kind,parsed.headers));
    } catch(failure) {setError(failure instanceof TypeError?'Hãy lưu tệp dưới dạng CSV UTF-8.':(failure as Error).message);}
    finally {setBusy(false);}
  }

  function check(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('');setPreview(undefined);
    if(!source||count===undefined) return;
    const entries=Object.entries(mapping) as [ReportField,number][];
    if(new Set(entries.map(([,index])=>index)).size!==entries.length) {
      setError('Mỗi cột nguồn chỉ được dùng cho một trường báo cáo.');return;
    }
    const rows=source.rows.slice(0,count).filter(cells=>cells.some(cell=>cell.trim()))
      .map(cells=>Object.fromEntries(entries.flatMap(([field,index])=>{
        const value=cells[index]?.trim();
        return value?[[field,value]]:[];
      })));
    const result=reportInput.safeParse({...source.meta,rows});
    if(!result.success) {
      const issue=result.error.issues[0];
      setError(issue?.path[0]==='rows'?(typeof issue.path[1]==='number'?
        'Kiểm tra dữ liệu dòng '+(issue.path[1]+1)+': cần mã hoặc tên chiến dịch hay sản phẩm, mỗi ô tối đa 240 ký tự.':
        'Báo cáo cần từ 1 đến 5.000 dòng có dữ liệu.'):issue?.message??'Kiểm tra lại thông tin báo cáo.');
      return;
    }
    if(new TextEncoder().encode(JSON.stringify(result.data)).length>1_750_000) {
      setError('Dữ liệu đã chọn vượt 1,75 MB. Hãy xuất báo cáo theo khoảng thời gian ngắn hơn.');return;
    }
    setPreview(result.data);
  }

  async function save() {
    if(!preview||busy) return;
    setBusy(true);setError('');
    try {
      const result=await api<ShopReport & {duplicate:boolean}>('/marketplace/reports',preview);
      clear();saved(result.duplicate?'Bản báo cáo này đã có trong DoToApp.':'Đã lưu báo cáo sàn.',result.id);
    } catch(failure) {setError((failure as Error).message);}
    finally {setBusy(false);}
  }

  return <details><summary>Nhập báo cáo chính thức</summary>
    <p>Tải bản xuất trong tài khoản người bán. Với tệp Excel, mở trang dữ liệu rồi lưu thành CSV UTF-8 để nhập.</p>
    <form onSubmit={open} onChange={clear}>
      <fieldset disabled={busy} className="form-grid">
        <label>Sàn<select name="platform"><option value="TIKTOK_SHOP">TikTok Shop</option><option value="SHOPEE">Shopee</option></select></label>
        <label>Mã shop<input name="shop" required maxLength={80}/></label>
        <label>Từ ngày<input name="from" type="date" required/></label><label>Đến ngày<input name="to" type="date" required/></label>
        <label>Dòng tiêu đề<input name="header" type="number" min="1" max="500" defaultValue="1" required/></label>
        <label>Tệp báo cáo<input name="file" type="file" accept=".csv,text/csv" required/></label>
      </fieldset><button disabled={busy}>Đọc tiêu đề</button>
    </form>
    {source&&<form onSubmit={check}><h3>Đối chiếu cột báo cáo</h3>
      <p>Chọn cột mã hoặc tên chiến dịch hay sản phẩm. Giảm số dòng nếu cuối tệp có tổng kết hoặc ghi chú.</p>
      <fieldset disabled={busy} className="form-grid">
        <label>Số dòng sau tiêu đề<input type="number" min="1" max={source.rows.length} required value={count??''} onChange={event=>{
          setCount(event.currentTarget.valueAsNumber||undefined);setPreview(undefined);
        }}/></label>
        {columnsByKind[kind].map(field=><label key={field}>{reportFields[field]}<select value={mapping[field]??''} onChange={event=>{
          const value=event.currentTarget.value;
          setMapping(current=>Object.fromEntries([...Object.entries(current).filter(([key])=>key!==field),...(value?[ [field,Number(value)] ]:[])]));
          setPreview(undefined);
        }}><option value="">Bỏ qua</option>
          {source.headers.map((label,index)=><option key={index} value={index}>{index+1} · {label}</option>)}</select></label>)}
      </fieldset><button disabled={busy}>Xem trước báo cáo</button>
    </form>}
    {preview&&<div>
      <p><strong>{preview.rows.length}</strong> dòng từ {platformLabel[preview.platform]} · Shop {preview.shop} · {preview.from} – {preview.to}. Hiển thị tối đa 10 dòng.</p>
      <ReportTable kind={kind} rows={preview.rows.slice(0,10)}/>
      <button className="primary" type="button" disabled={busy} onClick={()=>void save()}>Xác nhận lưu báo cáo</button>
    </div>}
    {error&&<p className="error" role="alert">{error}</p>}
  </details>;
}

export function ShopReportPanel({kind,interactive,revision}:{kind:ReportKind;interactive:boolean;revision:number}) {
  const [list,setList]=useState<ShopReport[]>();
  const [id,setId]=useState(''),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0);
  const [page,setPage]=useState<{count:number;rows:ReportRow[]}>();
  const [notice,setNotice]=useState(''),[listError,setListError]=useState(''),[pageError,setPageError]=useState('');
  const selected=list?.find(report=>report.id===id);
  const path='/marketplace/reports?'+new URLSearchParams({kind});
  useEffect(()=>{
    let cancelled=false;
    setListError('');
    void api<ShopReport[]>(path).then(result=>{
      if(cancelled) return;
      setList(result);
      setId(current=>result.some(item=>item.id===current)?current:result[0]?.id??'');
    }).catch((failure:Error)=>{if(!cancelled)setListError(failure.message);});
    return ()=>{cancelled=true;};
  },[path,revision,refresh]);
  useEffect(()=>{
    setPage(undefined);setPageError('');
    if(!id) return;
    let cancelled=false;
    void api<{count:number;rows:ReportRow[]}>(path+'&'+new URLSearchParams({id,offset:String(offset)}))
      .then(result=>{if(!cancelled)setPage(result);}).catch((failure:Error)=>{if(!cancelled)setPageError(failure.message);});
    return ()=>{cancelled=true;};
  },[path,id,offset,revision]);

  return <section className="panel inset">
    <h2>{titles[kind]}</h2>
    {interactive?<ImportReport kind={kind} saved={(message,newId)=>{
      setNotice(message);setId(newId);setOffset(0);setRefresh(value=>value+1);
    }}/>:<p>Xem báo cáo đã lưu. Tài khoản vận hành dùng DoToApp Desktop để nhập bản mới.</p>}
    {notice&&<p role="status" className="notice">{notice}</p>}
    {listError&&<p role="alert" className="error">{listError}</p>}
    {list?.length===0&&<p>Chưa có báo cáo đã lưu.</p>}
    {!!list?.length&&<>
      <label>Báo cáo đã nhập<select value={id} onChange={event=>{setId(event.currentTarget.value);setOffset(0);}}>
        {list.map(report=><option key={report.id} value={report.id}>{platformLabel[report.platform]} · {report.shop} · {report.from} – {report.to} · {clock.format(new Date(report.importedAt))}</option>)}
      </select></label>
      {selected&&<p>{selected.count} dòng · Lưu lúc {clock.format(new Date(selected.importedAt))}</p>}
      {pageError&&<p role="alert" className="error">{pageError}</p>}
      {!page&&!pageError&&id&&<p role="status">Đang tải báo cáo…</p>}
      {page&&<>
        <ReportTable kind={kind} rows={page.rows}/>
        {page.count>pageSize&&<div className="row-actions">
          <button disabled={!offset} onClick={()=>setOffset(offset-pageSize)}>Trước</button>
          <span>{offset+1}–{offset+page.rows.length} / {page.count}</span>
          <button disabled={offset+pageSize>=page.count} onClick={()=>setOffset(offset+pageSize)}>Sau</button>
        </div>}
      </>}
    </>}
  </section>;
}
