import { z } from 'zod';

export const clusterNode=z.enum(['master','backup']);
export const switchWriter=z.object({target:clusterNode}).strict();
export const clusterStatus=z.object({
  role:z.enum(['primary','standby','stopped','unknown']),
  cluster:z.string().regex(/^\d{5,30}$/).optional(),
  replayLsn:z.string().regex(/^[0-9A-F]+\/[0-9A-F]+$/).optional(),
  flushLsn:z.string().regex(/^[0-9A-F]+\/[0-9A-F]+$/).optional(),
  streaming:z.boolean().optional(),
  lag:z.number().nonnegative().nullable().optional(),
  promotionReady:z.boolean().optional(),
}).strict();
export type ClusterStatus=z.infer<typeof clusterStatus>;
export const switchProgress=z.object({
  from:clusterNode,target:clusterNode,
  phase:z.enum(['verifying','draining','matching','fencing','promoting','rejoining','complete','failed']),
  at:z.iso.datetime(),message:z.string().max(200),fingerprint:z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type SwitchProgress=z.infer<typeof switchProgress>;
export type ClusterOverview={nodes:Record<'master'|'backup',ClusterStatus>;job:SwitchProgress|null;canSwitch:boolean};

export const rejoinLimitMs=300_000;
export const rejoinFailureMessage='Máy mới đã mở ghi. Máy cũ cần kiểm tra trước khi đưa lại vào cụm.';

export function standbyRejoined(writer:ClusterStatus,standby:ClusterStatus) {
  return Boolean(writer.cluster&&writer.cluster===standby.cluster&&writer.role==='primary'&&
    standby.role==='standby'&&standby.promotionReady&&writer.streaming&&standby.streaming);
}

export function reconcileRejoin(job:SwitchProgress|null,nodes:ClusterOverview['nodes'],now:number):SwitchProgress|null {
  if (!job||(job.phase!=='rejoining'&&(job.phase!=='failed'||job.message!==rejoinFailureMessage))) return job;
  const writer=nodes[job.target],standby=nodes[job.from];
  if (standbyRejoined(writer,standby)) return {...job,phase:'complete',message:'Máy đích đang ghi, máy cũ đã sao chép WAL.'};
  if (job.phase==='failed'||now-Date.parse(job.at)<rejoinLimitMs) return job;
  if (writer.role!=='unknown'&&standby.role!=='unknown') return {...job,phase:'failed',message:rejoinFailureMessage};
  return {...job,message:'Đang chờ xác minh kết nối với hai máy.'};
}

export const integrationName=z.enum(['n8n','openclaw']);
export const integrationAction=z.object({action:z.enum(['start','stop'])}).strict();
export type IntegrationName=z.infer<typeof integrationName>;
export const integrationPorts={n8n:{local:5678,https:8443},openclaw:{local:18789,https:8444}} as const;
export type IntegrationStatus={name:IntegrationName;state:'running'|'starting'|'stopping'|'stopped'|'failed'|'unavailable';ready:boolean;
  writer?:boolean;consoleUrl?:string};

export function consoleOrigin(value:string,name?:IntegrationName) {
  try {
    const url=new URL(value);
    const ports=name?[integrationPorts[name].https]:Object.values(integrationPorts).map(entry=>entry.https);
    if (url.protocol!=='https:'||!/^(?:[a-z0-9-]+\.){2,}ts\.net$/.test(url.hostname)||
        !ports.includes(Number(url.port) as 8443|8444)||url.username||url.password||url.pathname!=='/'||url.search||url.hash) return;
    return url.origin;
  } catch { return undefined; }
}

export function privateConsoleUrl(name:IntegrationName,dnsName:string,config:unknown) {
  const host=dnsName.toLowerCase().replace(/\.$/,'');
  const {https,local}=integrationPorts[name];
  if (!/^(?:[a-z0-9-]+\.){2,}ts\.net$/.test(host)) return;
  const entry=host+':'+https;
  const shape=z.object({
    TCP:z.record(z.string(),z.object({HTTPS:z.boolean().optional()})),
    Web:z.record(z.string(),z.object({Handlers:z.record(z.string(),z.object({Proxy:z.string().optional()}))})),
    AllowFunnel:z.record(z.string(),z.boolean()).optional(),
  }).safeParse(config);
  if (!shape.success) return;
  const {TCP,Web,AllowFunnel}=shape.data;
  if (TCP[String(https)]?.HTTPS!==true||AllowFunnel?.[entry]||
      Web[entry]?.Handlers['/']?.Proxy!=='http://127.0.0.1:'+local) return;
  return 'https://'+entry+'/';
}

export function activeIntegrationConsole(name:IntegrationName,hosts:{services:IntegrationStatus[]}[]) {
  const ready=hosts.flatMap(host=>host.services).filter(service=>service.name===name&&service.ready);
  const only=ready[0];
  return ready.length===1&&only?.writer?only.consoleUrl:undefined;
}
export type HardwareSnapshot={
  at:string; disks:{device:string;model:string;size:number;transport:string;temperature?:number;wear?:number;
    mediaErrors?:number;hours?:number;health:'passed'|'failed'|'unavailable'}[];
  interfaces:{name:string;physical:boolean;state:string;speed:number|null;rx:number;tx:number;errors:number;
    duplex:string;mtu:number|null}[];
  gateways:{name:string;via:string;state:string;metric:number|null}[];
  neighbors:{name:string;system:string;port:string}[];
  peripherals:{bus:string;description:string}[];
  lldp:'available'|'unavailable';
};
