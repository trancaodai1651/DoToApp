export class Detection {
  constructor(settings={}) {
    this.config={enabled:false,threshold:0.9,consecutive:3,interval:5000,cooldown:60000,autoPause:false,...settings}
    const c=this.config
    if(!Number.isFinite(c.threshold)||c.threshold<=0||c.threshold>1||![c.interval,c.consecutive,c.cooldown].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('INVALID_POLICY')
    this.history=new Map()
  }
  inspect(p,finding,now){
    const cfg=this.config
    if(!cfg.enabled)return null
    const key=p.id
    const prev=this.history.get(key)
    if(!p.job||p.state!=='PRINTING'||p.at>now||now-p.at>15000||finding.type==='CAMERA_LOST'||!Number.isFinite(finding.confidence)||finding.confidence<cfg.threshold||finding.confidence>1){
      if(prev)prev.count=0
      return null
    }
    const same=prev&&prev.job===p.job&&prev.type===finding.type
    if(same&&now-prev.at<cfg.interval)return null
    const count=same&&now-prev.at<=cfg.interval*2?prev.count+1:1
    const alert=same?prev.alert:undefined
    const row={count,at:now,job:p.job,type:finding.type,alert}
    this.history.set(key,row)
    if(count<cfg.consecutive||(alert!=null&&now-alert<cfg.cooldown))return null
    row.alert=now
    row.count=0
    const propose=cfg.autoPause===true && cfg.verified===true && p.capabilities?.pausePrint==='supported' && finding.type==='SPAGHETTI'
    return {id:p.id,job:p.job,source:'vision',type:finding.type,action:propose?'REQUEST_PAUSE':'NOTIFY'}
  }
}
export class Monitor {
  constructor(stallMs=900000){this.stallMs=stallMs;this.previous=new Map()}
  inspect(p){
    const flags=[]
    if(p.errors.length||p.state==='FAILED')flags.push('FIRMWARE_ERROR')
    const previous=this.previous.get(p.id)
    if(p.state!=='PRINTING'||!p.job||p.percent==null)this.previous.delete(p.id)
    else if(!previous||previous.job!==p.job||previous.percent!==p.percent||previous.layer!==p.layer)this.previous.set(p.id,p)
    else if(p.at-previous.at>=this.stallMs)flags.push('POSSIBLE_STALL')
    return flags
  }
}
