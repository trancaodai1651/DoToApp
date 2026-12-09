import { z } from 'zod';

export const nodeKey=z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
export const fileName=z.string().min(1).max(220).refine(value=>
  !/[\\/\u0000-\u001f\u007f]/.test(value)&&value!=='.'&&value!=='..'&&!value.startsWith('.dotoapp-'));
export const filePath=z.string().max(1500).refine(value=>
  value===''||value.split('/').every(part=>fileName.safeParse(part).success));
export const location=z.object({root:nodeKey,path:filePath}).strict();
export const fileQuery=location.extend({
  q:z.string().trim().max(150).optional(),
  recursive:z.enum(['0','1']).optional(),
  offset:z.coerce.number().int().min(0).max(25_000).optional(),
});
export const fileMutation=z.discriminatedUnion('operation',[
  location.extend({operation:z.literal('mkdir')}),
  location.extend({operation:z.literal('trash')}),
  location.extend({operation:z.literal('restore'),ticket:z.uuid()}),
  location.extend({operation:z.enum(['move','copy']),destination:location}),
  location.extend({operation:z.enum(['archive','extract']),destination:location}),
  location.extend({operation:z.literal('chmod'),mode:z.string().regex(/^[0-7][0145][0145]$/)}),
]);
export const serviceAction=z.object({id:nodeKey,action:z.enum(['stop','restart'])}).strict();
export const mountAction=z.object({root:nodeKey,action:z.enum(['connect','disconnect'])}).strict();
export const copyRequest=z.object({from:location.extend({node:nodeKey}),to:location.extend({node:nodeKey})}).strict();
export const syncDirection=z.enum(['one-way','two-way']);
export const folderSyncSource=location.extend({
  node:nodeKey,destination:location.optional(),direction:syncDirection.optional(),
}).strict().refine(value=>value.direction!=='two-way'||value.destination!==undefined,'Chọn cả hai thư mục.');
export const folderSyncMode=z.object({direction:syncDirection}).strict();
export const folderSyncAction=z.object({action:z.enum(['run','pause','resume','remove'])}).strict();
export const conflictChoice=z.enum(['left','right','both']);
export const resolveFolderConflict=z.object({choice:conflictChoice}).strict();
export const restoreFolderConflict=z.object({side:z.enum(['left','right']),requestId:z.uuid()}).strict();
export const FOLDER_REPLICA_ROOT='folder-replicas';
export const SYNC_MANIFEST_LIMIT=32*1024*1024;
const syncPath=filePath.refine(path=>Boolean(path));
export const syncFileRef=z.string().min(1).max(256);
export const syncEntry=z.discriminatedUnion('type',[
  z.object({path:syncPath,type:z.literal('directory')}).strict(),
  z.object({path:syncPath,type:z.literal('file'),size:z.number().int().nonnegative(),ref:syncFileRef}).strict(),
]);
export const syncEntries=z.array(syncEntry).max(20_000);
export const syncManifest=z.object({entries:syncEntries,skipped:z.number().int().nonnegative()});
export const syncPlan=z.object({id:z.uuid(),entries:syncEntries}).strict();
export const syncTransfer=z.object({id:z.uuid(),path:syncPath}).strict();
export const syncFolderAnchor=location.extend({ref:syncFileRef});
export const pairedSyncPlan=syncPlan.extend({destination:syncFolderAnchor});
export const pairedSyncTransfer=syncTransfer.extend({ref:syncFileRef});
export const bidirectionalBind=z.object({id:z.uuid(),destination:syncFolderAnchor,dirs:z.array(syncPath).max(20_000)}).strict();
export const bidirectionalTransfer=syncTransfer.extend({expected:syncFileRef.optional()});
export const bidirectionalSnapshot=z.object({
  id:z.uuid(),source:syncFolderAnchor,path:syncPath,ref:syncFileRef,
}).strict();
export const versionPaths=z.array(syncPath).max(200);
export const missingVersionPaths=z.object({folder:syncFolderAnchor,paths:versionPaths}).strict();
export const deletedVersionQuery=z.object({
  q:z.string().trim().max(180).default(''),
  offset:z.coerce.number().int().min(0).max(1_000_000).default(0),
}).strict();
export type SyncFolderAnchor=z.infer<typeof syncFolderAnchor>;
export type SyncEntry=z.infer<typeof syncEntry>;
export type SyncDirection=z.infer<typeof syncDirection>;
export type ConflictChoice=z.infer<typeof conflictChoice>;
export type ResolutionState='queued'|'running'|'retry'|'stale'|'done';
export type RestoreSide=z.infer<typeof restoreFolderConflict>['side'];
export type ConflictRestore={id:string;side:RestoreSide;state:ResolutionState;error:string|null};
export type FolderSyncAction=z.infer<typeof folderSyncAction>['action'];
export type FolderSync={
  id:string;node:string;target:string;targetRoot:string;targetPath:string;root:string;path:string;paired:boolean;
  direction:SyncDirection;state:'pending'|'running'|'ok'|'conflict'|'error'|'paused';conflicts:number;hasConflictHistory:boolean;
  resolutionUpdatedAt:string|null;
  nextRunAt:string;startedAt:string|null;finishedAt:string|null;lastSuccessAt:string|null;
  lastError:string|null;fileCount:number|null;byteCount:string|null;skippedCount:number|null;
};
export type FolderSyncConflict={
  id:string;path:string;kind:'file'|'type'|'restore-backup'|'sync-version';createdAt:string;resolvedAt:string|null;
  leftSaved:boolean;rightSaved:boolean;filename:string;
  canResolve:boolean;resolutionState:ResolutionState|null;resolutionChoice:ConflictChoice|null;
  resolutionError:string|null;copyPath:string;restore:ConflictRestore|null;
};
export type ConflictVersions={replicaRoot:string;leftSize:number|null;rightSize:number|null};
export type DeletedVersionFile={path:string;versions:number;savedAt:string;missing:'left'|'right'|'both'};
export const MAX_FILE_BYTES=64*1024*1024;
export type Location=z.infer<typeof location>;
export type FileMutation=z.infer<typeof fileMutation>;
export type StorageEntry={
  name:string;path:string;type:'file'|'directory';size:number;modifiedAt:string;mode:string;linkedRoot?:string;
};
export type ManagedService={
  id:string;name:string;sub:string;active:string;scope:string;manageable:boolean;description?:string;
};
