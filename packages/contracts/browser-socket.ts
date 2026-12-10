import { homedir } from 'node:os';
import { join } from 'node:path';

export const browserDirectory=join(homedir(),'.config','dotoapp','shop-browser');
export const browserSocket=join(browserDirectory,'worker.sock');
/** Host agent limit for one save request. The worker answers before it so the reason is not reported as an offline worker. */
export const browserSaveTimeout=34_000;
export const browserSaveAnswer=browserSaveTimeout-4_000;
