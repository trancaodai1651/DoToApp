import {allowed} from '../printers/model.js'
export function registerPrintSkills(registry,farm,production) {
  const list=user=>farm.list(user)
  const target=(user,id)=>{
    const p=list(user).find(x=>x.id===id)
    if(!p)throw Error('DENIED')
    return p
  }
  const commands=['pause','resume','cancel','skip_objects']
  const skills={
    'printer.get_status':(user,{id}={})=>id?target(user,id):list(user),
    'printer.get_camera':(user,{id})=>{if(!target(user,id).camera)throw Error('DENIED');return '/camera/'+id},
    'printer.get_remaining_time':(user,{id})=>target(user,id).remaining??null,
    'printer.get_errors':(user,{id})=>target(user,id).errors??[],
    'printer.get_history':(user,{id})=>farm.repo.latest(target(user,id).id,100),
    'slicer.create_job':()=>{throw Error('NO_VERIFIED_SLICER')}
  }
  for(const k of commands)skills['printer.'+k]=async(user,{id})=>{
    const p=target(user,id)
    const operation=k==='skip_objects'?'skipObjects':k+'Print'
    const result=allowed(user,p,operation)?'UNVERIFIED':'DENIED'
    await farm.repo.audit(user.name,id,p.job,operation,p.state,p.state,result,'AI')
    throw Error(result)
  }
  for(const [name,field] of Object.entries({'production.get_summary':'products','inventory.get_filament':'spools','maintenance.get_schedule':'tasks'})){
    skills[name]=async user=>{
      if(!user.production||user.role!=='Super Admin')throw Error('DENIED')
      return (await production.summary())[field]
    }
  }
  for(const [name,fn] of Object.entries(skills))registry.register(name,fn)
}
