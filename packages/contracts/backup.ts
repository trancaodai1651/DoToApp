import { z } from 'zod';

const timestamp=z.number().finite().positive();
const sha256=z.string().regex(/^[a-f0-9]{64}$/);
export const backupName=z.string().regex(/^(?:(?:[0-9A-F]{24}(?:\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)\.gz|base-\d{8}T\d{6}Z\.tar\.gz)$/);
const archiveRecord=z.object({name:backupName,at:timestamp,sha256:sha256.nullable(),bytes:z.number().int().positive().nullable()});
const unit=z.object({ActiveState:z.string(),Result:z.string(),ExecMainStatus:z.string()});
const timer=z.object({ActiveState:z.string(),UnitFileState:z.string()});
export const backupSource=z.object({at:timestamp,truncated:z.boolean(),wal:z.array(archiveRecord).max(3800),bases:z.array(archiveRecord).max(12),
  baseUnit:unit,walUnit:unit,baseTimer:timer,walTimer:timer});
export const backupReceipt=z.object({name:backupName,at:timestamp,sha256,bytes:z.number().int().positive()});
export const backupReceipts=z.array(backupReceipt).max(4200);
export type BackupSource=z.infer<typeof backupSource>;
export type BackupReceipt=z.infer<typeof backupReceipt>;
export type BackupAlert={id:string;level:'warning'|'error';message:string};
export type BackupOverview={
  at:number;source:string;mirror:string;
  base:{name:string;at:number;receivedAt:number|null;bytes:number|null}|null;
  wal:{expected:number;received:number;pending:number;missing:number;mismatch:number;latest:string|null;lastReceivedAt:number|null;
    issues:{name:string;state:'pending'|'missing'|'mismatch';at:number}[]}|null;
  alerts:BackupAlert[];
};
