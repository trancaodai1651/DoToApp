// Input comes from an identified slicer profile and a fresh printer report.
// A 3MF resource id alone is never accepted as a firmware id.
export function mapPlate(plate,report){
  if(!plate.job||!plate.digest||!report.job||plate.job!==report.job||plate.digest!==report.digest||
    !plate.id||plate.id!==report.plate||!Array.isArray(plate.objects)||!Array.isArray(report.objects)||
    !plate.objects.length||plate.objects.length!==report.objects.length)throw Error('UNVERIFIED_PLATE')
  const keys=new Set(),ids=new Set()
  return plate.objects.map(o=>{
    const matches=report.objects.filter(x=>x.instance===o.instance)
    if(!o.instance||keys.has(o.instance)||matches.length!==1)throw Error('AMBIGUOUS_INSTANCE')
    const id=matches[0].id
    if(typeof id!=='string'||!id||ids.has(id)||id!==o.firmwareId)throw Error('AMBIGUOUS_ID')
    if(![o.x,o.y,o.w,o.h].every(Number.isFinite)||o.x<0||o.y<0||o.w<=0||o.h<=0||o.x+o.w>1||o.y+o.h>1)throw Error('INVALID_BOUNDS')
    ids.add(id);keys.add(o.instance)
    return {id,x:o.x,y:o.y,w:o.w,h:o.h}
  })
}
