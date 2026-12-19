import {Simulator} from './simulator.js'
import {createInterface} from 'node:readline/promises'
const io=createInterface({input:process.stdin,output:process.stdout})
const s=new Simulator(Date.now())
const commands=['pausePrint','resumePrint','skipObjects','cancelPrint']
const actor={role:'Operator',name:'lab',printers:['lab'],commands}
console.log('SIMULATOR ONLY')
try{
 while(true){
   console.log(s.p)
   const [action,...objects]=(await io.question('pausePrint / resumePrint / skipObjects <id> / cancelPrint / reconnect / exit > ')).trim().split(/\s+/)
   if(action==='exit') break
   if(action==='reconnect'){s.reconnect(Date.now());continue}
   if(!commands.includes(action))continue
   const c={id:s.p.id,job:s.p.job,epoch:s.p.epoch,key:crypto.randomUUID(),expires:Date.now()+15000,action,objects}
   c.confirmed=(await io.question('Confirm '+c.id+' '+c.job+' '+action+' '+objects.join(',')+' [yes] '))==='yes'
   try{console.log(s.execute(actor,c,Date.now()))}catch(e){console.log(e.message)}
 }
}finally{io.close()}
