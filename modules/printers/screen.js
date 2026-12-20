import {fresh} from './model.js'

export function screenSnapshot(farm,now=Date.now()){
  const printers=[]
  for(const device of farm.devices.values()){
    const sample=farm.samples.get(device.id)
    const p=sample?fresh(sample,now):{state:'UNKNOWN'}
    const state=['UNKNOWN','OFFLINE'].includes(p.state)?p.state:
      p.errors?.length||p.state==='FAILED'?'FAILED':p.state
    printers.push({name:device.name.slice(0,48),state,
      percent:Number.isFinite(p.percent)&&['PRINTING','PAUSED'].includes(state)?Math.min(100,Math.max(0,Math.round(p.percent))):null,
      warning:!!p.warnings?.length&&!p.stale})
  }
  return {at:now,printers}
}
