export function validateJob(job,profile) {
  if(!/^[a-zA-Z0-9_-]{1,96}\.(?:3mf|step|stl)$/i.test(job.file)||!Number.isSafeInteger(job.bytes)||job.bytes<=0||job.bytes>268435456)throw Error('INVALID_UPLOAD')
  if(!profile.approved||!['model','nozzle','material'].every(k=>job[k]===profile[k])||![0.4,0.6].includes(job.nozzle))throw Error('INCOMPATIBLE_PROFILE')
  if(!Number.isInteger(job.copies)||job.copies<1||job.copies>500)throw Error('INVALID_COUNT')
  return true
}
export function selectWorker(workers,job,now) {
  return workers.filter(w=>w.verified===true&&w.sandbox===true&&w.slotsUsed===0&&Number.isFinite(w.freeMiB)&&
    w.freeMiB>=3072+Math.ceil(job.bytes/1048576)*8&&w.beat<=now+1000&&now-w.beat<15000&&w.engines.includes(job.engine))
    .sort((a,b)=>b.freeMiB-a.freeMiB)[0]?.id??null
}
