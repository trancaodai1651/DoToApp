import { z } from 'zod';

export const mediaProviders=['youtube','spotify','soundcloud'] as const;
export type MediaProvider=typeof mediaProviders[number];
export const mediaViewport={width:880,height:495};
const device=z.string().regex(/^[a-zA-Z0-9_.:-]{1,140}$/);
export const mediaAction=z.discriminatedUnion('action',[
  z.object({action:z.literal('open'),link:z.string().url().max(500),view:z.literal('soundcloudPage').optional()}).strict(),
  z.object({action:z.enum(['play','pause','stop','retry','soundcloudRejectOptional',
    'spotifyStart','spotifyRestart','spotifyPlay','spotifyPause','spotifyNext','spotifyPrevious'])}).strict(),
  z.object({action:z.literal('click'),generation:z.uuid(),x:z.number().int().min(0).max(mediaViewport.width-1),
    y:z.number().int().min(0).max(mediaViewport.height-1)}).strict(),
  z.object({action:z.literal('output'),sink:device,port:device.optional()}).strict(),
  z.object({action:z.literal('volume'),sink:device,percent:z.number().int().min(0).max(100)}).strict(),
]);
export type MediaAction=z.infer<typeof mediaAction>;

export function mediaLink(input:string):{provider:MediaProvider;url:string;publicUrl:string}|null {
  try {
    const value=new URL(input);
    if (value.protocol!=='https:'||value.username||value.password||value.port) return null;
    const host=value.hostname;
    if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host)) {
      const id=host==='youtu.be'?value.pathname.slice(1):value.pathname==='/watch'?value.searchParams.get('v'):
        value.pathname.match(/^\/(?:shorts|live)\/([^/]+)\/?$/)?.[1];
      if (!id||!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
      const url='https://www.youtube.com/watch?v='+id;
      return {provider:'youtube',url,publicUrl:url};
    }
    if (host==='open.spotify.com') {
      const path=value.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode)\/([A-Za-z0-9]{22})\/?$/);
      if (!path) return null;
      const entry=path[1]+'/'+path[2];
      return {provider:'spotify',url:'https://open.spotify.com/embed/'+entry,publicUrl:'https://open.spotify.com/'+entry};
    }
    if (['soundcloud.com','www.soundcloud.com'].includes(host)&&
      /^\/[a-zA-Z0-9_-]+\/(?:sets\/)?[a-zA-Z0-9_-]+\/?$/.test(value.pathname)) {
      const publicUrl='https://soundcloud.com'+value.pathname.replace(/\/$/,'');
      return {provider:'soundcloud',url:'https://w.soundcloud.com/player/?url='+encodeURIComponent(publicUrl)+'&auto_play=false',
        publicUrl};
    }
  } catch {}
  return null;
}

export type AudioOutput={id:string;label:string;kind:'usb'|'analog'|'bluetooth'|'hdmi'|'other';
  ports:{id:string;label:string;unavailable:boolean}[];port:string|null;volume:number;default:boolean};
export type MediaIssue='youtubePlayback'|'youtubeSignIn'|'soundcloudRecommendations'|'soundcloudConsent'|'soundcloudSignIn';
export type MediaSnapshot={audioReady:boolean;outputs:AudioOutput[];spotifyConnect:boolean;browserReady:boolean;
  spotifyService?:boolean;
  spotifyPlaying?:boolean;
  player:null|{provider:MediaProvider;url:string;generation:string;frame?:string;playing:boolean|null;
    issue?:MediaIssue;view?:'soundcloudPage';youtubePosition?:number}};
