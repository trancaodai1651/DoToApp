import { mkdir,readFile,rename,writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { z } from 'zod';
import { clusterNode,clusterStatus,switchProgress,reconcileRejoin,rejoinLimitMs,standbyRejoined,type ClusterOverview,type ClusterStatus,type SwitchProgress } from '../../packages/contracts/infrastructure.js';
import { HostOps } from '../api/host-ops.js';
import { HostFault } from './storage.js';

export const pgOperation=z.enum(['status','fingerprint','quiesce','fence','promote','resume','rejoin']);
const fingerprintSchema=z.object({sha256:z.string().regex(/^[a-f0-9]{64}$/)});
const config=join(homedir(),'.config','dotoapp','host-agent','targets.json');
const folder=join(homedir(),'.local','share','dotoapp','pg-ha');
const progress=join(folder,'job.json');
type Node=z.infer<typeof clusterNode>;
type Operation=z.infer<typeof pgOperation>;

export function localPgOperation(action:Operation) {
  return new Promise<unknown>((resolve,reject)=>{
    const connection=createConnection({path:'/run/doto-pg-control.sock',allowHalfOpen:true});
    let body='';
    const unavailable=()=>new HostFault('Bộ điều khiển PostgreSQL trên máy chưa phản hồi.',503);
    connection.setTimeout(action==='rejoin'?220_000:38_000,()=>connection.destroy(unavailable()));
    connection.on('error',()=>reject(unavailable()));
    connection.once('connect',()=>connection.end(action));
    connection.setEncoding('utf8').on('data',(part:string)=>{
      body+=part;
      if (body.length>8192) connection.destroy(unavailable());
    });
    connection.once('close',()=>{
      try {resolve(JSON.parse(body));}
      catch {reject(unavailable());}
    });
  });
}

async function currentJob() {
  try {return switchProgress.parse(JSON.parse(await readFile(progress,'utf8')));}
  catch (error) {if ((error as NodeJS.ErrnoException).code==='ENOENT') return null;throw error;}
}

const nodes=['master','backup'] as const;
function status(ops:HostOps,id:Node):Promise<ClusterStatus> {
  return ops.json(id,'/pg/status',undefined,{timeout:4000}).then(body=>clusterStatus.parse(body))
    .catch(()=>({role:'unknown'} satisfies ClusterStatus));
}

const roles=standbyRejoined;

export async function clusterOverview():Promise<ClusterOverview> {
  const ops=new HostOps(config);
  const [master,backup,saved]=await Promise.all([status(ops,'master'),status(ops,'backup'),currentJob()]);
  const job=reconcileRejoin(saved,{master,backup},Date.now());
  const busy=running||(job&&job.phase!=='complete'&&job.phase!=='failed');
  return {nodes:{master,backup},job,canSwitch:!busy&&(roles(master,backup)||roles(backup,master))};
}

function lsn(value:string) {
  const [high,low]=value.split('/');
  return (BigInt('0x'+high)<<32n)+BigInt('0x'+low);
}

let running=false;
export async function startPgSwitch(target:Node) {
  if (running) throw new HostFault('Đang chuyển quyền ghi.',409);
  const state=await clusterOverview();
  if (running) throw new HostFault('Đang chuyển quyền ghi.',409);
  const from=nodes.find(node=>node!==target)!;
  if (!state.canSwitch||!roles(state.nodes[from],state.nodes[target])) {
    throw new HostFault('Cần máy ghi và standby cùng cụm, đang sao chép WAL. Kiểm tra tiến trình trước khi thử lại.',409);
  }
  running=true;
  try {
    await mkdir(folder,{recursive:true,mode:0o700});
    const job:SwitchProgress={from,target,phase:'verifying',at:new Date().toISOString(),message:'Đang xác minh hai máy.'};
    await save(job);
    void perform(job).finally(()=>{running=false;});
    return job;
  } catch (error) {running=false;throw error;}
}

async function save(job:SwitchProgress) {
  const tmp=join(folder,'job.tmp');
  await writeFile(tmp,JSON.stringify(job),{mode:0o600});
  await rename(tmp,progress);
}

async function perform(job:SwitchProgress) {
  const {from,target}=job;
  const ops=new HostOps(config);
  const call=(node:Node,operation:Operation)=>ops.json(node,'/pg/operation',{operation},{timeout:operation==='rejoin'?224_000:40_000});
  const fingerprint=(node:Node)=>call(node,'fingerprint').then(value=>fingerprintSchema.parse(value).sha256);
  const mark=async (phase:SwitchProgress['phase'],message:string,sha256?:string)=>{
    const value={...job,phase,message,at:new Date().toISOString(),...(sha256?{fingerprint:sha256}:{})};
    await save(value);
    return value;
  };
  let mayHavePaused=false;
  let fenceAttempted=false;
  let stage:SwitchProgress['phase']='verifying';
  let hash:string|undefined;
  try {
    const original=await status(ops,from), standby=await status(ops,target);
    if (!roles(original,standby)) throw new Error();
    stage='draining';
    await mark(stage,'Đang tạm dừng kết nối ghi.');
    mayHavePaused=true;
    const fixed=clusterStatus.parse(await call(from,'quiesce'));
    if (fixed.role!=='primary'||fixed.cluster!==original.cluster||!fixed.flushLsn) throw new Error();
    stage='matching';
    await mark(stage,'Đang chờ WAL và so khớp dữ liệu.');
    const finalLsn=lsn(fixed.flushLsn);
    let replayed:ClusterStatus|undefined;
    for (let attempt=0;attempt<30;attempt++) {
      replayed=await status(ops,target);
      if (replayed.role==='standby'&&replayed.cluster===original.cluster&&replayed.streaming&&
          replayed.replayLsn&&lsn(replayed.replayLsn)>=finalLsn) break;
      replayed=undefined;
      await pause(400);
    }
    if (!replayed) throw new Error();
    hash=await fingerprint(from);
    if (await fingerprint(target)!==hash) throw new Error();
    stage='fencing';
    await mark(stage,'Đang dừng và khóa khởi động máy ghi cũ.',hash);
    fenceAttempted=true;
    const fenced=clusterStatus.parse(await call(from,'fence'));
    if (fenced.role!=='stopped'||fenced.cluster!==original.cluster) throw new Error();
    const stopped=await status(ops,from);
    if (stopped.role!=='stopped'||stopped.cluster!==original.cluster) throw new Error();
    stage='promoting';
    await mark(stage,'Đang chuyển quyền ghi sang máy đích.',hash);
    const promoted=clusterStatus.parse(await call(target,'promote'));
    if (promoted.role!=='primary'||promoted.cluster!==original.cluster||
        await fingerprint(target)!==hash) throw new Error();
    await call(target,'resume');
    stage='rejoining';
    const rejoining=await mark(stage,'Máy mới đang ghi. Đang dựng lại standby và chờ WAL.',hash);
    // Loss of the HTTP reply does not terminate the socket-activated systemd operation.
    const task=call(from,'rejoin').catch(()=>undefined);
    const deadline=Date.parse(rejoining.at)+rejoinLimitMs;
    do {
      await Promise.race([task.then(()=>pause(400)),pause(2000)]);
      const [writer,standby]=await Promise.all([status(ops,target),status(ops,from)]);
      const state=reconcileRejoin(rejoining,{[target]:writer,[from]:standby} as ClusterOverview['nodes'],Date.now());
      if (state?.phase==='complete'||state?.phase==='failed') { await save(state); return; }
      await pause(1000);
    } while (Date.now()<deadline);
    // If a node is unreachable, keep the durable state open for the next status read.
    return;
  } catch {
    let restored=false;
    if (mayHavePaused&&!fenceAttempted&&roles(await status(ops,from),await status(ops,target))) {
      restored=await call(from,'resume').then(()=>true,()=>false);
    }
    await mark('failed',restored?'Đã mở lại máy ghi cũ. Kiểm tra sao chép hoặc dữ liệu trước khi thử lại.':
      stage==='rejoining'?'Máy mới đã mở ghi. Máy cũ cần kiểm tra trước khi đưa lại vào cụm.':
      fenceAttempted?'Đã tới bước khóa máy ghi. Cần kiểm tra trạng thái cả hai máy trước khi khôi phục.':
      'Không thể xác minh điều kiện chuyển quyền ghi.',hash).catch(()=>undefined);
  }
}
