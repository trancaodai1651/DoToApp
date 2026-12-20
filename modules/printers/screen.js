import {fresh,isBambu,isFlashforge,normalizeHexColor} from './model.js'

const temp=value=>Number.isFinite(value)&&value>=0&&value<=500?Math.round(value):null
const activeJob=state=>state==='PRINTING'||state==='PAUSED'

function amsLabel(tray){
  if(tray===254)return 'Ngoài'
  if(tray>=128&&tray<=135)return 'HT'+(tray-127)
  if(tray>=0&&tray<16)return 'ABCD'[Math.floor(tray/4)]+(tray%4+1)
  return null
}

function bambuTrays(point){
  const byTray=new Map()
  for(const slot of point.slots??[]){
    if(!Number.isInteger(slot.amsTray))continue
    const label=amsLabel(slot.amsTray)
    if(!label||byTray.has(slot.amsTray))continue
    const color=slot.loaded||slot.amsTray===point.activeTray?normalizeHexColor(slot.color)||null:null
    byTray.set(slot.amsTray,{index:slot.amsTray,label,color})
  }
  return [...byTray.values()].sort((a,b)=>a.index-b.index)
}

function heads(point,flash){
  const entries=new Map()
  for(const [index,value] of (point.nozzle??[]).entries()){
    if(index<4)entries.set(index,{index,label:'T'+index,temperature:temp(value),color:null})
  }
  for(const slot of point.slots??[]){
    const slotNumber=/^[1-4]$/.test(slot.id)?Number(slot.id)-1:null
    const named=/^T([0-3])$/.exec(slot.id)
    // Creator uses physical slot IDs. Array order need not match head order.
    const index=flash?(slotNumber??(named?Number(named[1]):null)):slot.tool
    if(!Number.isInteger(index)||index<0||index>3)continue
    entries.set(index,{index,label:'T'+index,temperature:entries.get(index)?.temperature??null,
      color:slot.loaded?normalizeHexColor(slot.color)||null:null})
  }
  return [...entries.values()].sort((a,b)=>a.index-b.index)
}

export function screenSnapshot(farm,now=Date.now()){
  const printers=[]
  for(const device of farm.devices.values()){
    const sample=farm.samples.get(device.id)
    const p=sample?fresh(sample,now):{state:'UNKNOWN'}
    const available=!['UNKNOWN','OFFLINE'].includes(p.state)
    const state=!available?p.state:p.errors?.length||p.state==='FAILED'?'FAILED':p.state
    const running=available&&activeJob(state)
    const bambu=isBambu(device.model)
    const flash=isFlashforge(device.model)
    const tools=available&&!bambu?heads(p,flash):[]
    const trays=available&&bambu?bambuTrays(p):[]
    const activeTray=running&&trays.some(slot=>slot.index===p.activeTray)?p.activeTray:null
    const activeNozzle=running&&tools.some(tool=>tool.index===p.activeNozzle)?p.activeNozzle:null
    const reportedSlot=flash&&running&&activeNozzle===null&&tools.some(tool=>tool.index===p.reportedSlot-1)?
      p.reportedSlot:null
    printers.push({name:device.name.slice(0,48),state,
      percent:running&&Number.isFinite(p.percent)?Math.min(100,Math.max(0,Math.round(p.percent))):null,
      warning:available&&!!p.warnings?.length,
      remaining:running&&Number.isSafeInteger(p.remaining)&&p.remaining>=0?p.remaining:null,
      bed:available?temp(p.bed):null,
      nozzle:bambu&&available?temp(p.nozzle?.[0]):null,
      tools,trays,activeNozzle,activeTray,reportedSlot,bambu})
  }
  return {at:now,printers}
}
