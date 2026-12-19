import mqtt from 'mqtt'
import {readFileSync} from 'node:fs'
import {Connector} from './base.js'
import {normalize} from '../modules/printers/model.js'
export class Bambu extends Connector {
  async connect() {
    const c=this.config
    const tls=c.ca
      ? {ca:typeof c.ca==='string'&&c.ca.includes('-----BEGIN CERTIFICATE-----')?Buffer.from(c.ca,'utf8'):readFileSync(c.ca),...(c.serverName?{servername:c.serverName}:{}),rejectUnauthorized:true}
      : {rejectUnauthorized:false}
    const client=this.client=mqtt.connect({
      protocol:'mqtts',host:c.host,port:8883,username:'bblp',password:c.code,
      ...tls,
      clean:true,reconnectPeriod:10000,connectTimeout:7000,resubscribe:false
    })
    let last={}, activeTopic=c.serial?'device/'+c.serial+'/report':'device/+/report'
    client.on('connect',()=>{
      if(!c.serial){
        const cn=client.stream?.getPeerCertificate?.()?.subject?.CN
        if(typeof cn==='string'&&/^[a-zA-Z0-9_-]{4,64}$/.test(cn))activeTopic='device/'+cn+'/report'
      }
      client.subscribe(activeTopic,err=>{if(err)this.offline()})
    })
    client.on('message',(name,bytes,packet)=>{
      const match=activeTopic==='device/+/report'?/^device\/[a-zA-Z0-9_-]{4,64}\/report$/.test(name):name===activeTopic
      if(!match||packet.retain||bytes.length>262144)return
      let data
      try{data=JSON.parse(bytes.toString()).print}catch{return}
      if(!data||typeof data!=='object')return
      if(data.subtask_name && data.subtask_name!==last.subtask_name)last={}
      last={...last,...data}
      this.update(normalize(c,last,Date.now()))
    })
    client.on('error',()=>this.offline())
    client.on('close',()=>{last={};this.offline()})
  }
  async disconnect(){await this.client.endAsync(true)}
}
export class Flashforge extends Connector {
  async connect() {
    const c=this.config
    this.active=true
    const poll=async()=>{
      let point
      try{
        const response=await fetch('http://'+c.host+':8898/detail',{
          method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({serialNumber:c.serial,checkCode:c.code}),signal:AbortSignal.timeout(4500)
        })
        if(!response.ok)throw Error('Device offline')
        const reply=await response.json()
        if(reply.code!==0||!reply.detail||typeof reply.detail!=='object'||(reply.detail.serialNumber&&reply.detail.serialNumber!==c.serial))throw Error('Invalid device response')
        point=normalize(c,reply.detail,Date.now())
      }catch{point=null}
      if(!this.active)return
      if(point)this.update(point)
      else this.offline()
      this.timer=setTimeout(poll,point?5000:15000)
    }
    void poll()
  }
  async disconnect(){this.active=false;clearTimeout(this.timer)}
}
