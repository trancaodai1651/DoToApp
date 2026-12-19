export function revision(value) {
  return typeof value==='string' && /^[0-9a-f]{40}$/.test(value) && !/^0+$/.test(value) ? value : null
}

export class GatewayHealth {
  constructor(central) {
    this.central=revision(central)
    this.last=null
  }
  accept(headers,now=Date.now()) {
    const pending=Number(headers['x-farm-pending'])
    this.last={
      at:now,
      edge:revision(headers['x-farm-revision']),
      pending:Number.isSafeInteger(pending)&&pending>=0?pending:null
    }
  }
  report(printers,now=Date.now()) {
    const age=this.last?now-this.last.at:null
    const connected=age!==null && age>=0 && age<20000
    const edge=this.last?.edge??null
    const aligned=Boolean(connected&&this.central&&this.central===edge)
    const reporting=printers.filter(p=>p.at!=null&&now-p.at<=45000&&p.at<=now+5000&&!['OFFLINE','UNKNOWN'].includes(p.state)).length
    return {central:this.central,edge,connected,aligned,received:this.last?.at??null,
      pending:this.last?.pending??null,registered:printers.length,reporting}
  }
}
