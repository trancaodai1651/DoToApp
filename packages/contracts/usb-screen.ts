import { z } from 'zod';

const text=z.string().trim().max(80).regex(/^[^\p{Cc}\p{Cf}]*$/u);
export const screenSettings=z.object({
  enabled:z.boolean(), layout:z.enum(['metrics','clock','message']), theme:z.enum(['ember','aurora','mono']),
  title:text, message:text, brightness:z.number().int().min(5).max(100), flipped:z.boolean(),
}).strict();
export type ScreenSettings=z.infer<typeof screenSettings>;
export const screenDefaults:ScreenSettings={enabled:true,layout:'metrics',theme:'ember',title:'IGAM3 M1',message:'',
  brightness:65,flipped:false};
export const screenStatus=z.object({
  state:z.enum(['DISPLAYING','OFF','DISCONNECTED','ERROR']), at:z.iso.datetime({offset:true}), applied:screenSettings.nullable(),
}).strict();
export type ScreenSnapshot={settings:ScreenSettings;status:z.infer<typeof screenStatus>|null;preview:string|null};
