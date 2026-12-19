import {actions,capabilities} from '../modules/printers/model.js'
export class Connector {
  constructor(config,emit) {
    this.config=config
    this.emit=emit
    this.current={id:config.id,state:'UNKNOWN',at:0,job:null,nozzle:[],bed:null,errors:[],percent:null,remaining:null}
  }
  update(p) { this.current=p; this.emit(p) }
  offline() { this.update({...this.current,at:Date.now(),state:'OFFLINE',remaining:null,percent:null}) }
  discover(){return [this.config.id]}
  getCapabilities(){return {...capabilities(),getCameraStream:'unverified',getStatus:this.current.at?'supported':'unverified'}}
  getStatus(){return this.current.state}
  getTelemetry(){return structuredClone(this.current)}
  getTemperatures(){return {nozzle:this.current.nozzle,bed:this.current.bed}}
  getCurrentJob(){return this.current.job}
  getPrintProgress(){return this.current.percent}
  getRemainingTime(){return this.current.remaining}
  getErrors(){return this.current.errors}
}
for(const key of [...actions,'getCameraStream','getSnapshot','getPrintHistory','getPrintObjects','getFilamentStatus']) {
  Connector.prototype[key]=function(){throw Error('UNVERIFIED')}
}
