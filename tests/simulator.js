import {check,capabilities} from '../modules/printers/model.js'
export class Simulator {
  constructor(at) {
    this.p={id:'lab',at,job:'run-1',epoch:1,state:'PRINTING',objects:['obj-17','obj-8','obj-32'],skipped:[],
      mappingVerified:true,mappingJob:'run-1',capabilities:capabilities(true)}
    this.used=new Set()
    this.log=[]
  }
  reconnect(now){this.p.epoch++;this.p.at=now}
  execute(user,c,now,ack=true) {
    const p=this.p
    if(this.used.has(c.key)) throw Error('DUPLICATE')
    check(user,p,c,now)
    this.used.add(c.key)
    const before=p.state
    if(ack) {
      if(c.action==='skipObjects') p.skipped.push(...c.objects)
      else p.state=({pausePrint:'PAUSED',resumePrint:'PRINTING',cancelPrint:'CANCELLED'})[c.action]
    }
    const result=ack?'CONFIRMED':c.action==='pausePrint'?'PAUSE_UNCONFIRMED':'UNCONFIRMED'
    this.log.push({actor:user.name,at:now,printer:p.id,job:p.job,action:c.action,before,after:p.state,result,source:user.role,objects:c.objects})
    return result
  }
}
