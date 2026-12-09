import { homedir } from 'node:os';
import { join } from 'node:path';

export const browserDirectory=join(homedir(),'.config','dotoapp','shop-browser');
export const browserSocket=join(browserDirectory,'worker.sock');
