import { z } from 'zod';

const text=z.string().trim().max(80).regex(/^[^\p{Cc}\p{Cf}]*$/u);
export const emberThemes=['studio','ember','aurora','clock','cores','latte','mono','neon','terminal'] as const;
const duration=z.number().int().min(5).max(3600);
export const screenApps=['claude','codex','antigravity','music'] as const;
export type ScreenApp=typeof screenApps[number];
const seconds=z.number().finite().min(0).max(4_102_444_800);
const measure=z.number().finite().min(0).max(10**13).nullish();
const percent=z.number().finite().min(0).max(100).nullish();
const appSummary=z.object({
  at:seconds,model:z.string().max(38).optional(),tokens:measure,cost:measure,context:percent,usage:percent,
  reset:seconds.nullish(),estimated:z.boolean().optional(),partial:z.boolean().optional(),activity:z.boolean().optional(),
  title:z.string().max(70).optional(),artist:z.string().max(70).optional(),album:z.string().max(70).optional(),
  position:measure,duration:measure,
  error:z.literal('rate_limit').nullish(),
});
export const screenAppFeed=z.object({at:seconds,sources:z.partialRecord(z.enum(screenApps),appSummary)}).strict();
const appConfig=z.object({
  sources:z.array(z.enum(screenApps)).max(4).refine(items=>new Set(items).size===items.length),
  auto:z.boolean(),
  themeSeconds:duration,
  appSeconds:duration,
}).strict();
export const screenAppDefaults={sources:[] as ScreenApp[],auto:false,themeSeconds:15,appSeconds:10};
const sceneBase={id:z.uuid(),seconds:duration.optional()};
const box={x:z.number().int().min(-480).max(480),y:z.number().int().min(-320).max(320)};
const size={width:z.number().int().min(20).max(480),height:z.number().int().min(20).max(320)};
export const screenOverlay=z.object({id:z.uuid(),kind:z.enum(['text','clock']),text,...box,...size,
  color:z.string().regex(/^#[a-fA-F0-9]{6}$/)}).strict();
export type ScreenOverlay=z.infer<typeof screenOverlay>;
export const screenScene=z.discriminatedUnion('kind',[
  z.object({...sceneBase,kind:z.literal('theme'),theme:z.enum(emberThemes),
    positions:z.record(z.string().regex(/^\d{1,2}$/),z.object({...box,scale:z.number().min(.2).max(2).optional()}).strict())
      .refine(items=>Object.keys(items).length<=70)}).strict(),
  z.object({...sceneBase,kind:z.literal('media'),asset:z.uuid(),...box,...size,
    overlays:z.array(screenOverlay).max(8).refine(items=>new Set(items.map(item=>item.id)).size===items.length).optional(),
    fit:z.enum(['contain','cover'])}).strict(),
]);
export type ScreenScene=z.infer<typeof screenScene>;
export const screenAsset=z.object({id:z.uuid(),name:z.string().max(160),format:z.enum(['PNG','JPEG','GIF','WEBP']),
  frames:z.number().int().positive(),thumb:z.string().max(38000)}).strict();
export type ScreenAsset=z.infer<typeof screenAsset>;
export const screenAssetBytes=1_400_000;
export const screenUpload=z.object({name:z.string().trim().min(1).max(160),
  data:z.base64().max(Math.ceil(screenAssetBytes/3)*4)}).strict();
export const screenSettings=z.object({
  enabled:z.boolean(), layout:z.enum(['metrics','clock','message']), theme:z.enum(['ember','aurora','mono']),
  title:text, message:text, brightness:z.number().int().min(5).max(100), flipped:z.boolean(),
  playlist:z.array(screenScene).max(20).refine(list=>new Set(list.map(scene=>scene.id)).size===list.length).optional(),
  rotate:z.boolean().optional(),
  defaultScene:z.uuid().optional(),
  defaultSeconds:duration.optional(),
  apps:appConfig.optional(),
}).strict();
export const screenTrial=z.object({settings:screenSettings.nullable(),app:z.enum(screenApps).optional()}).strict();
export const clientDisplayTtlMs=20_000;
const readingPercent=z.number().finite().min(0).max(100).nullable();
const gibibytes=z.number().finite().positive().max(1_000_000).nullable();
const rate=z.number().finite().min(0).max(10**12).nullable().optional();
const celsius=z.number().finite().min(-50).max(150).nullable().optional();
const vram=z.number().finite().min(0).max(10_000).nullable().optional();
export const clientDisplaySample=z.object({
  mode:z.literal('desktop'),os:z.enum(['Windows','macOS','Linux','Android','iOS','Khác']),
  cores:z.number().int().min(1).max(4096).nullable(),
  width:z.number().int().min(1).max(32768),height:z.number().int().min(1).max(32768),
  cpu:readingPercent,ram:readingPercent,ramTotal:gibibytes,disk:readingPercent,
  cpuLoads:z.array(z.number().finite().min(0).max(100)).max(256).optional(),
  cpuName:text.optional(),
  diskFree:z.number().finite().min(0).max(1_000_000).nullable().optional(),
  uptime:z.number().int().min(0).max(10**9).optional(),
  netDown:rate,netUp:rate,
  cpuClock:z.number().int().min(1).max(100_000).nullable().optional(),
  cpuTemp:celsius,gpuTemp:celsius,
  gpuName:text.optional(),
  gpuLoad:readingPercent.optional(),
  gpuVramUsed:vram,gpuVramTotal:vram,
  gpuPower:z.number().finite().min(0).max(5000).nullable().optional(),
}).strict();
export const clientDisplayStored=z.object({id:z.uuid(),expires:z.number().int().positive(),sample:clientDisplaySample}).strict();
export const clientDisplayRequest=z.discriminatedUnion('action',[
  z.object({action:z.enum(['start','sample']),id:z.uuid(),sample:clientDisplaySample}).strict(),
  z.object({action:z.literal('stop'),id:z.uuid()}).strict(),
]);
export type ClientDisplaySample=z.infer<typeof clientDisplaySample>;
export type ClientDisplayRequest=z.infer<typeof clientDisplayRequest>;
export const screenRender=z.object({
  settings:screenSettings.pick({enabled:true,layout:true,theme:true,title:true,message:true,brightness:true,flipped:true}),
  scene:screenScene.optional(),
}).strict();
export type ScreenRender=z.infer<typeof screenRender>;
export type ScreenSettings=z.infer<typeof screenSettings>;
export const screenDefaults:ScreenSettings={enabled:true,layout:'metrics',theme:'ember',title:'IGAM3 M1',message:'',
  brightness:65,flipped:true,defaultSeconds:60};
export const screenStatus=z.object({
  state:z.enum(['DISPLAYING','OFF','DISCONNECTED','ERROR']), at:z.iso.datetime({offset:true}), applied:screenSettings.nullable(),
  scene:z.uuid().nullable().optional(),
  trialUntil:z.number().nullable().optional(),
  app:z.enum(screenApps).nullable().optional(),
  deviceActive:z.boolean().optional(),
  deviceTheme:z.enum(emberThemes).nullish(),
  appSources:z.partialRecord(z.enum(screenApps),z.enum(['available','idle','limited','missing'])).optional(),
  appReadings:z.partialRecord(z.enum(screenApps),z.object({at:seconds,origin:z.enum(['local','peer'])})).optional(),
}).strict();
export type ScreenSnapshot={settings:ScreenSettings;status:z.infer<typeof screenStatus>|null;preview:string|null};
