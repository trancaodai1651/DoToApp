export class CameraHub {
  constructor(open,controller=()=>new AbortController()){this.controller=controller;this.open=open;this.active=new Map()}
  watch(id,now=Date.now()) {
    let slot=this.active.get(id)
    if(!slot) {
      slot={until:now+10000,controller:this.controller()}
      this.active.set(id,slot)
      void this.run(id,slot)
    }
    slot.until=now+10000
    return slot
  }
  async run(id,slot) {
    const signal=slot.controller.signal
    while(!signal.aborted){
      try{
        for await(const jpeg of this.open(id,signal)){
          if(signal.aborted)break
          slot.jpeg=jpeg
          slot.at=Date.now()
        }
      }catch{slot.jpeg=null}
      if(!signal.aborted)await new Promise(resolve=>setTimeout(resolve,2000))
    }
  }
  prune(now=Date.now()){
    for(const [id,slot] of this.active) if(slot.until<now){
      slot.controller.abort()
      this.active.delete(id)
    }
  }
}
