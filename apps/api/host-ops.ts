import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { nodeKey,MAX_FILE_BYTES,type Location } from '../../packages/contracts/host-ops.js';
import { RuleError } from './fault.js';

const target=z.object({
  id:nodeKey,label:z.string(),origin:z.url(),certificate:z.string(),tokenFile:z.string(),
}).strict().refine(({origin})=>{
  const url=new URL(origin);
  return url.origin===origin&&url.protocol==='https:'&&!url.username&&!url.password;
},'Agent phải dùng HTTPS.');
type Target=z.infer<typeof target>;
const boundedResponse=1920*1024;

export class HostOps {
  private readonly targets:Target[];
  constructor(config=process.env.HOST_OPS_FILE) {
    this.targets=config?z.array(target).max(10).parse(JSON.parse(readFileSync(config,'utf8'))):[];
    if (new Set(this.targets.map(item=>item.id)).size!==this.targets.length) throw new Error('Mã máy chủ bị trùng.');
  }

  private host(id:string) {
    const host=this.targets.find(item=>item.id===id);
    if (!host) throw new RuleError('Máy chủ chưa được cấu hình.',404);
    return host;
  }

  private connect(id:string,route:string,method='GET',body?:{length:number;content:Readable;type:string}) {
    const host=this.host(id);
    const url=new URL(route,host.origin);
    const headers:Record<string,string|number>={
      authorization:'Bearer '+readFileSync(host.tokenFile,'utf8').trim(),
    };
    if (body) {
      headers['content-type']=body.type;
      headers['content-length']=body.length;
    }
    return new Promise<IncomingMessage>((resolve,reject)=>{
      const upstream=request(url,{method,headers,ca:readFileSync(host.certificate),rejectUnauthorized:true,timeout:20_000},resolve);
      upstream.on('timeout',()=>upstream.destroy());
      upstream.on('error',()=>reject(new RuleError('Máy chủ lưu trữ không phản hồi.',503)));
      if (!body) upstream.end();
      else {
        body.content.on('error',()=>upstream.destroy());
        body.content.pipe(upstream);
        upstream.once('close',()=>body.content.unpipe(upstream));
      }
    });
  }

  private async decode(res:IncomingMessage) {
    const chunks:Buffer[]=[];
    let size=0;
    for await (const piece of res) {
      const bytes=Buffer.from(piece);
      size+=bytes.length;
      if (size>boundedResponse) {res.destroy(); throw new RuleError('Phản hồi máy chủ quá lớn.',502);}
      chunks.push(bytes);
    }
    const value=z.json().safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if (!value.success) throw new RuleError('Phản hồi máy chủ không hợp lệ.',502);
    const status=res.statusCode??502;
    if (status>=300) {
      const message=z.object({message:z.string().max(300)}).safeParse(value.data);
      throw new RuleError(message.success?message.data.message:'Máy chủ từ chối yêu cầu.',status);
    }
    return value.data;
  }

  async nodes() {
    return Promise.all(this.targets.map(async ({id,label})=>{
      try {
        const info=await this.json(id,'/info');
        return {id,label,available:true,info};
      } catch {
        return {id,label,available:false,info:null};
      }
    }));
  }

  async json(id:string,route:string,payload?:object) {
    const data=payload===undefined?undefined:Buffer.from(JSON.stringify(payload));
    return this.decode(await this.connect(id,route,data===undefined?'GET':'POST',data&&{
      type:'application/json',length:data.length,content:Readable.from([data]),
    }));
  }

  async download(id:string,from:Location,ref?:string,anchor?:{path:string;ref:string}) {
    const search=new URLSearchParams(from);
    if (ref) search.set('ref',ref);
    if (anchor) {
      search.set('anchor',anchor.path);
      search.set('anchorRef',anchor.ref);
    }
    const res=await this.connect(id,'/file?'+search);
    if (res.statusCode!==200) {
      await this.decode(res);
      throw new RuleError('Không thể mở tệp.',502);
    }
    return res;
  }

  async upload(id:string,to:Location,content:Readable,length:number) {
    if (!Number.isSafeInteger(length)||length<0||length>MAX_FILE_BYTES) throw new RuleError('Tệp tải lên tối đa 64 MiB.',413);
    return this.decode(await this.connect(id,'/file?'+new URLSearchParams(to),'PUT',{
      type:'application/octet-stream',length,content,
    }));
  }

  async copy(from:Location & {node:string},to:Location & {node:string}) {
    const {node:source,...origin}=from;
    const {node:destination,...target}=to;
    const content=await this.download(source,origin);
    try {
      return await this.upload(destination,target,content,Number(content.headers['content-length']));
    } finally {
      content.destroy();
    }
  }
}
