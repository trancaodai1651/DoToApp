export function quantity(v,max=1000000) {
  if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('INVALID_QUANTITY')
  return v
}
export function sku(s){
  if(typeof s!=='string'||! /^[a-zA-Z0-9_.-]{1,80}$/.test(s))throw Error('INVALID_SKU')
  return s
}
export function cost(batch,spool) {
  const {good,failed,skipped,grams}=batch
  for(const n of [good,failed,skipped,grams])quantity(n)
  if(!grams||grams>Number(spool.remaining_g)||!good&&!failed&&!skipped||!(Number(spool.initial_g)>0))throw Error('INVALID_BATCH')
  const material=Math.round(grams*Number(spool.price)/Number(spool.initial_g))
  const extras=['electricity','depreciation','labor','parts','packaging','rejects']
  const total=extras.reduce((v,k)=>v+quantity(batch[k]??0,1000000000),material)
  return {material,total,unit:good?Math.round(total/good):null,replace:failed+skipped,remaining:Number(spool.remaining_g)-grams}
}
