import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { readFile } from 'node:fs/promises';
import { join,relative,sep } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

const exec=promisify(execFile);
const places=['/media','/mnt','/srv','/data'];
const disk=z.object({
  name:z.string(),type:z.string(),size:z.number(),fstype:z.string().nullable(),
  mountpoints:z.array(z.string().nullable()),fsavail:z.number().nullable(), 'maj:min':z.string().regex(/^\d+:\d+$/),
});
type Device=z.infer<typeof disk> & {children?:Device[]};
const device:z.ZodType<Device>=disk.extend({children:z.lazy(()=>z.array(device)).optional()});
const fileTree=z.object({blockdevices:z.array(device)});
export type DiskVolume={id:string;mount:string;device:string;system:boolean;home:string};
type Mount={path:string;sourceRoot:string;device:string};
type DiskEntry=Device & {volumes:DiskVolume[];children?:DiskEntry[]};

function inside(base:string,path:string) {
  const tail=relative(base,path);
  return tail===''||(tail!=='..'&&!tail.startsWith('..'+sep));
}

function unescapeMount(value:string) {
  return value.replace(/\\([0-7]{3})/g,(_,code:string)=>String.fromCharCode(Number.parseInt(code,8)));
}

export async function mounts():Promise<Mount[]> {
  const source=await readFile('/proc/self/mountinfo','utf8');
  return source.trim().split('\n').map(line=>{
    const parts=line.split(' ');
    return {device:parts[2]??'',sourceRoot:unescapeMount(parts[3]??''),path:unescapeMount(parts[4]??'')};
  });
}

export async function diskInventory() {
  const [{stdout},mounted]=await Promise.all([
    exec('/usr/bin/lsblk',['-J','-b','-e','7','-o','NAME,TYPE,SIZE,FSTYPE,MOUNTPOINTS,FSAVAIL,MAJ:MIN'],
      {timeout:4000,maxBuffer:262_144}),
    mounts(),
  ]);
  const fileSystem=fileTree.parse(JSON.parse(stdout));
  const systemDevice=mounted.find(entry=>entry.path==='/')?.device;
  const seen=new Set<string>();
  const volumes:DiskVolume[]=[];
  function annotate(row:Device):DiskEntry {
    const direct:DiskVolume[]=[];
    for (const path of new Set(row.mountpoints)) {
      if (!path||seen.has(path)||!row.fstype) continue;
      if (path!=='/'&&!places.some(place=>inside(place,path))) continue;
      if (path!=='/'&&row['maj:min']===systemDevice) continue;
      if (!mounted.some(entry=>entry.path===path&&entry.device===row['maj:min']&&entry.sourceRoot==='/')) continue;
      seen.add(path);
      const system=path==='/';
      const item={id:system?'disk-system':'disk-'+createHash('sha256').update(path).digest('hex').slice(0,16),
        mount:path,device:row['maj:min'],system,home:homedir()};
      volumes.push(item);
      direct.push(item);
    }
    const children=row.children?.map(annotate);
    return {...row,children,volumes:[...direct,...(children??[]).flatMap(child=>child.volumes)]};
  }
  const blockdevices=fileSystem.blockdevices.map(annotate);
  return {blockdevices,volumes};
}

function ordinaryName(name:string) {
  // Dotdirs often contain app state and credentials. Visible secret files and
  // deployment/backup payloads can also carry credentials without a dot prefix.
  return !name.startsWith('.')&&
    !/(^|[_. -])(secret|credentials?|token|password|private[-_ ]?key|id_rsa|id_ed25519)([_. -]|$)/i.test(name)&&
    !/\.(?:key|pem|pfx|p12|kdbx|dump|sql|bundle|log)$/i.test(name);
}

export function diskPathAllowed(volume:Pick<DiskVolume,'mount'|'system'|'home'>,path:string) {
  if (!inside(volume.mount,path)) return false;
  if (path===volume.mount) return true;
  if (volume.system) {
    if (path===dirnameHome(volume.home)) return true;
    if (inside(volume.home,path)) {
      const tail=relative(volume.home,path);
      if (!tail) return true;
      const parts=tail.split(sep);
      if (/^(?:doto-(?:v\d|cloud|onboarding|carousel)|igam3-screen|snap$)/i.test(parts[0]!)) return false;
      return parts.every(ordinaryName);
    }
    if (!places.some(place=>inside(place,path))) return false;
  }
  const parts=relative(volume.mount,path).split(sep);
  if (!volume.system&&/^(?:etc|root|boot|sys|proc|dev|var|usr|run)$/i.test(parts[0]!)) return false;
  return parts.every(ordinaryName);
}

export function diskNavigationBoundary(volume:DiskVolume,path:string) {
  return path===volume.mount||(volume.system&&
    (path===volume.home||path===dirnameHome(volume.home)||places.includes(path)));
}

function dirnameHome(home:string) {
  return join(home,'..');
}

export function diskNestedMount(volume:Pick<DiskVolume,'mount'>,path:string,points:Mount[]) {
  return points.some(point=>point.path!==volume.mount&&inside(volume.mount,point.path)&&inside(point.path,path));
}

export function diskMounted(volume:DiskVolume,points:Mount[]) {
  return points.some(point=>point.path===volume.mount&&point.device===volume.device&&point.sourceRoot==='/');
}
