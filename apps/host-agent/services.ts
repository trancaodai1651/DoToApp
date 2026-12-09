import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { HostFault } from './storage.js';
import type { ManagedService } from '../../packages/contracts/host-ops.js';

const exec=promisify(execFile);
type ConfiguredService={
  id:string;label:string;scope:'system'|'user'|'managed';unit:string;
  commands?:{status:string[];stop:string[];restart:string[]};
};
function systemctl(scope:'system'|'user', args:string[],timeout=6000) {
  return exec('/usr/bin/systemctl',[...(scope==='user'?['--user']:[]),...args],{
    timeout,maxBuffer:512*1024,env:{...process.env,LANG:'C',SYSTEMD_COLORS:'0',SYSTEMD_PAGER:'cat'},
  });
}

export class Services {
  constructor(private readonly services:ConfiguredService[]) {}

  async list() {
    const scopes=['system','user'] as const;
    const chunks=await Promise.all(scopes.map(async scope=>{
      const rows:ManagedService[]=[];
      try {
        const {stdout}=await systemctl(scope,['list-units','--type=service','--all','--plain','--no-legend','--no-pager']);
        for (const line of stdout.split('\n').filter(Boolean)) {
          const [name,_load,active,sub,...description]=line.trim().split(/\s+/);
          if (!name||!active||!sub) continue;
          const management=this.services.find(entry=>entry.scope===scope&&entry.unit===name);
          rows.push({name,id:management?.id??name,active,sub,scope,manageable:Boolean(management),description:description.join(' ')});
        }
      } catch {
        // A user bus can be absent after reboot. Configured custom processes still have status.
      }
      for (const item of this.services.filter(item=>item.scope===scope&&!rows.some(row=>row.id===item.id))) {
        rows.push({id:item.id,name:item.unit,description:item.label,scope,sub:'dead',active:'inactive',manageable:true});
      }
      return rows;
    }));
    for (const item of this.services.filter(item=>item.scope==='managed')) {
      const active=await this.run(item,'status').then(()=>true,()=>false);
      chunks[0]!.push({id:item.id,name:item.unit,description:item.label,scope:item.scope,
        sub:active?'running':'dead',active:active?'active':'inactive',manageable:true});
    }
    return chunks.flat();
  }

  private run(item:ConfiguredService,action:'status'|'stop'|'restart') {
    if (item.scope!=='managed') return systemctl(item.scope,[action,'--',item.unit]);
    const [file,...args]=item.commands?.[action]??[];
    if (!file?.startsWith('/')) throw new HostFault('Thiếu cấu hình lệnh dịch vụ.',503);
    return exec(file,args,{timeout:14_000,maxBuffer:12_000});
  }

  async change(id:string,action:'stop'|'restart') {
    const service=this.services.find(item=>item.id===id);
    if (!service) throw new HostFault('Dịch vụ này chưa được cấp quyền điều khiển từ web.',403);
    try {
      await this.run(service,action);
      return {ok:true};
    } catch {
      throw new HostFault('Máy chủ không xác nhận thao tác dịch vụ. Kiểm tra lại trạng thái.',409);
    }
  }

  async mount(unit:string,action:'connect'|'disconnect') {
    if (!/^dotoapp-remote@[a-z0-9-]{1,40}\.service$/.test(unit))
      throw new HostFault('Nguồn này không có cấu hình gắn từ xa.',403);
    try {
      await systemctl('user',[action==='connect'?'start':'stop','--',unit],17_000);
      return {ok:true};
    } catch {
      throw new HostFault('Máy chủ chưa xác nhận thao tác gắn nguồn. Kiểm tra cấu hình từ xa.',409);
    }
  }
}
