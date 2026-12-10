import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { nodeKey,MAX_FILE_BYTES,type Location,type SyncFolderAnchor,type SyncEntry } from '../../packages/contracts/host-ops.js';
import { RuleError } from './fault.js';
import { igam3Hosts } from '../../packages/contracts/igam3-hosts.js';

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

  peer(id:string) {
    this.host(id);
    const peers=this.targets.filter(item=>item.id!==id);
    if (peers.length!==1) throw new RuleError('Cần cấu hình đúng hai máy lưu trữ để đồng bộ.',503);
    return peers[0]!.id;
  }

  private connect(id:string,route:string,method='GET',body?:{length:number;content:Readable;type:string},signal?:AbortSignal,timeout=20_000) {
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
      const upstream=request(url,{method,headers,ca:readFileSync(host.certificate),rejectUnauthorized:true,
        timeout,...(signal?{signal}:{})},resolve);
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

  private async decode(res:IncomingMessage,limit=boundedResponse) {
    const chunks:Buffer[]=[];
    let size=0;
    for await (const piece of res) {
      const bytes=Buffer.from(piece);
      size+=bytes.length;
      if (size>limit) {res.destroy(); throw new RuleError('Phản hồi máy chủ quá lớn.',502);}
      chunks.push(bytes);
    }
    let body:unknown;
    try {body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
    catch {throw new RuleError('Máy chủ trả về phản hồi không đọc được. Hãy thử lại.',502);}
    const value=z.json().safeParse(body);
    if (!value.success) throw new RuleError('Phản hồi máy chủ không hợp lệ.',502);
    const status=res.statusCode??502;
    if (status>=300) {
      const message=z.object({message:z.string().max(300)}).safeParse(value.data);
      throw new RuleError(message.success?message.data.message:'Máy chủ từ chối yêu cầu.',status);
    }
    return value.data;
  }

  async nodes() {
    const order=new Map<string,number>(igam3Hosts.map((item,index)=>[item.id,index]));
    const targets=[...this.targets].sort((a,b)=>(order.get(a.id)??order.size)-(order.get(b.id)??order.size));
    return Promise.all(targets.map(async ({id,label:configured})=>{
      const label=igam3Hosts.find(item=>item.id===id)?.label??configured;
      try {
        const info=await this.json(id,'/info');
        return {id,label,available:true,info};
      } catch {
        return {id,label,available:false,info:null};
      }
    }));
  }

  async browserNodes() {
    const nodes=await Promise.all(this.targets.map(async ({id})=>{
      try {
        const status=await this.json(id,'/shop-browser/ready',undefined,{timeout:2500});
        return z.object({node:nodeKey}).parse(status).node===id?id:null;
      } catch {return null;}
    }));
    return nodes.filter(node=>node!==null);
  }

  async json(id:string,route:string,payload?:object,options:{limit?:number;signal?:AbortSignal;timeout?:number}={}) {
    const data=payload===undefined?undefined:Buffer.from(JSON.stringify(payload));
    return this.decode(await this.connect(id,route,data===undefined?'GET':'POST',data&&{
      type:'application/json',length:data.length,content:Readable.from([data]),
    },options.signal,options.timeout),options.limit);
  }

  async download(id:string,from:Location,ref?:string,anchor?:{path:string;ref:string},signal?:AbortSignal,seal=false) {
    const search=new URLSearchParams(from);
    if (ref) search.set('ref',ref);
    if (anchor) {
      search.set('anchor',anchor.path);
      search.set('anchorRef',anchor.ref);
    }
    if (seal) search.set('seal','1');
    const res=await this.connect(id,'/file?'+search,'GET',undefined,signal);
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

  async syncFile(node:string,target:string,id:string,source:Location,
    entry:{path:string;ref:string;size:number},ref:string,signal:AbortSignal,paired:boolean) {
    const content=await this.download(node,{root:source.root,path:[source.path,entry.path].filter(Boolean).join('/')},entry.ref,
      {path:source.path,ref},signal);
    try {
      if (Number(content.headers['content-length'])!==entry.size)
        throw new RuleError('Tệp nguồn đã đổi trong khi đồng bộ.',409);
      const destination=new URLSearchParams({id,path:entry.path});
      if (paired) destination.set('ref',entry.ref);
      await this.decode(await this.connect(target,(paired?'/paired-sync/file?':'/folder-sync/file?')+destination,'PUT',{
        type:'application/octet-stream',length:entry.size,content,
      },signal));
    } finally {
      content.destroy();
    }
  }

  async downloadVersion(node:string,folder:SyncFolderAnchor,entry:Extract<SyncEntry,{type:'file'}>,signal:AbortSignal) {
    const path=[folder.path,entry.path].filter(Boolean).join('/');
    return this.download(node,{root:folder.root,path},entry.ref,folder,signal,true);
  }

  async hashVersion(node:string,folder:SyncFolderAnchor,entry:Extract<SyncEntry,{type:'file'}>,signal:AbortSignal) {
    const stream=await this.downloadVersion(node,folder,entry,signal);
    try {
      const hash=createHash('sha256');
      let bytes=0;
      for await (const piece of stream) {hash.update(piece);bytes+=piece.length;}
      if (bytes!==entry.size) throw new RuleError('Tệp đã thay đổi trong lúc kiểm tra phiên bản.',409);
      return hash.digest('hex');
    } finally {stream.destroy();}
  }

  async exchange(node:string,target:string,id:string,folder:SyncFolderAnchor,
    entry:Extract<SyncEntry,{type:'file'}>,expected:string|undefined,signal:AbortSignal,outputPath=entry.path) {
    const content=await this.downloadVersion(node,folder,entry,signal);
    try {
      if (Number(content.headers['content-length'])!==entry.size)
        throw new RuleError('Tệp nguồn đã đổi trong khi đồng bộ.',409);
      const destination=new URLSearchParams({id,path:outputPath});
      if (expected) destination.set('expected',expected);
      return await this.decode(await this.connect(target,'/bidirectional-sync/file?'+destination,'PUT',{
        type:'application/octet-stream',length:entry.size,content,
      },signal));
    } finally {content.destroy();}
  }
}
