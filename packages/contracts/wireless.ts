import { z } from 'zod';

const address=z.string().regex(/^(?:[A-F0-9]{2}:){5}[A-F0-9]{2}$/);
const ssid=z.string().min(1).max(32).regex(/^[^\p{Cc}\p{Cf}]+$/u).refine(value=>new TextEncoder().encode(value).length<=32);
export const wirelessNode=z.enum(['master','backup']);
export const wirelessAction=z.discriminatedUnion('action',[
  z.object({action:z.enum(['bluetoothPower','wifiPower']),enabled:z.boolean()}).strict(),
  z.object({action:z.enum(['bluetoothScan','wifiScan','wifiDisconnect'])}).strict(),
  z.object({action:z.enum(['pair','connect','disconnect','forget']),address}).strict(),
  z.object({action:z.literal('pairReply'),id:z.uuid(),accept:z.boolean(),pin:z.string().regex(/^[0-9]{1,16}$/).optional()}).strict(),
  z.object({action:z.literal('wifiJoin'),ssid,password:z.string().regex(/^(?:[ -~]{8,63}|[a-fA-F0-9]{64})$/).optional()}).strict(),
]);
export type WirelessAction=z.infer<typeof wirelessAction>;
export type Pairing={id:string;state:'pairing'|'confirm'|'pin'|'display'|'paired'|'failed';code?:string;message?:string};
export type WirelessSnapshot={
  bluetooth:{hardware:boolean;ready:boolean;enabled:boolean;devices:{address:string;name:string;paired:boolean;connected:boolean;icon:string}[];pairing?:Pairing};
  wifi:{hardware:boolean;ready:boolean;enabled:boolean;status?:string;ssid?:string;wired?:boolean;
    networks:{ssid:string;security:'open'|'wpa2'|'unsupported';signal:number}[]};
};
