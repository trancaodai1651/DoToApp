export function importConcurrency() {
  const device=navigator as Navigator&{deviceMemory?:number};
  return Math.max(1,Math.min(device.deviceMemory&&device.deviceMemory<=4?2:4,Math.floor((device.hardwareConcurrency||2)/2)));
}

export async function runBatch<T,R>(items:readonly T[], slots:number, signal:AbortSignal,
  run:(item:T,index:number)=>Promise<R>,
  settled?:(result:PromiseSettledResult<R>,item:T,index:number)=>void) {
  const results: Array<PromiseSettledResult<R>|undefined> = Array(items.length);
  let next=0;
  async function consume() {
    while (!signal.aborted&&next<items.length) {
      const index=next++, item=items[index]!;
      let result:PromiseSettledResult<R>;
      try { result={status:'fulfilled',value:await run(item,index)}; }
      catch (reason) { result={status:'rejected',reason}; }
      results[index]=result;
      settled?.(result,item,index);
    }
  }
  await Promise.all(Array.from({length:Math.min(items.length,Math.max(1,slots))},consume));
  return results;
}
