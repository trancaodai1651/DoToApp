import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { clusterStatus,integrationPorts,privateConsoleUrl,type IntegrationName,type IntegrationStatus } from '../../packages/contracts/infrastructure.js';
import { localPgOperation } from './postgres-ha.js';
import { HostFault } from './storage.js';

const execute=promisify(execFile);
const unit=(name:IntegrationName)=>'doto-integration@'+name+'.service';
const systemctl=(...args:string[])=>execute('/usr/bin/systemctl',['--user',...args],{timeout:5000,maxBuffer:8192});
async function consoleUrl(name:IntegrationName) {
  const tailscale=(...args:string[])=>execute('/usr/bin/tailscale',args,{timeout:1600,maxBuffer:512*1024});
  try {
    const [status,serve]=await Promise.all([tailscale('status','--json'),tailscale('serve','status','--json')]);
    const dns=JSON.parse(status.stdout).Self?.DNSName;
    if (typeof dns==='string') return privateConsoleUrl(name,dns,JSON.parse(serve.stdout));
  } catch { /* Private ingress has not been configured. */ }
}

export async function integrationStatus(name:IntegrationName):Promise<IntegrationStatus> {
  const {stdout}=await systemctl('show',unit(name),'-p','ActiveState','-p','LoadState');
  const fields=new URLSearchParams(stdout.trim().split('\n').join('&'));
  if (fields.get('LoadState')!=='loaded') return {name,ready:false,state:'unavailable'};
  const active=fields.get('ActiveState');
  const ready=active==='active'&&await fetch('http://127.0.0.1:'+integrationPorts[name].local+
    (name==='n8n'?'/healthz/readiness':'/readyz'),{signal:AbortSignal.timeout(1800),redirect:'error'})
    .then(async response=>{await response.body?.cancel();return response.ok;},()=>false);
  const [writer,url]=ready?await Promise.all([
    localPgOperation('status').then(result=>clusterStatus.parse(result).role==='primary').catch(()=>false),
    consoleUrl(name),
  ]):[false,undefined];
  return {name,ready,writer,consoleUrl:writer?url:undefined,state:ready?'running':active==='active'||active==='activating'?'starting':
    active==='deactivating'?'stopping':active==='failed'?'failed':'stopped'};
}

export async function changeIntegration(name:IntegrationName,action:'start'|'stop') {
  if (action==='start') {
    const postgres=clusterStatus.parse(await localPgOperation('status'));
    if (postgres.role!=='primary') throw new HostFault('Chỉ khởi động trên máy PostgreSQL đang ghi.',409);
  }
  await systemctl(action,'--no-block',unit(name));
  return {accepted:true};
}
