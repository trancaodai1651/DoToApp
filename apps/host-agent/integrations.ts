import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { clusterStatus,type IntegrationName,type IntegrationStatus } from '../../packages/contracts/infrastructure.js';
import { localPgOperation } from './postgres-ha.js';
import { HostFault } from './storage.js';

const execute=promisify(execFile);
const ports={n8n:5678,openclaw:18789};
const unit=(name:IntegrationName)=>'doto-integration@'+name+'.service';
const systemctl=(...args:string[])=>execute('/usr/bin/systemctl',['--user',...args],{timeout:5000,maxBuffer:8192});

export async function integrationStatus(name:IntegrationName):Promise<IntegrationStatus> {
  const {stdout}=await systemctl('show',unit(name),'-p','ActiveState','-p','LoadState');
  const fields=new URLSearchParams(stdout.trim().split('\n').join('&'));
  if (fields.get('LoadState')!=='loaded') return {name,ready:false,state:'unavailable'};
  const active=fields.get('ActiveState');
  const ready=active==='active'&&await fetch('http://127.0.0.1:'+ports[name]+
    (name==='n8n'?'/healthz/readiness':'/healthz'),{signal:AbortSignal.timeout(1800),redirect:'error'})
    .then(async response=>{await response.body?.cancel();return response.ok;},()=>false);
  return {name,ready,state:ready?'running':active==='active'||active==='activating'?'starting':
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
