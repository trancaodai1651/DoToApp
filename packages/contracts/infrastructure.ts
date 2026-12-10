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
