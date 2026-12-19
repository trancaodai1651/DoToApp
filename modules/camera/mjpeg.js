export async function* mjpeg(device,signal) {
  if(!device?.camera||device.model==='A1') throw Error('UNVERIFIED')
  const abort=new AbortController()
  const timeout=()=>abort.abort()
  let timer=setTimeout(timeout,8000)
  try{
    const response=await fetch('http://'+device.host+':8080/?action=stream',{
      redirect:'error',signal:AbortSignal.any([signal,abort.signal])})
    if(!response.ok) throw Error('Camera unavailable')
    let buffer=Buffer.alloc(0)
    for await(const chunk of response.body) {
      buffer=Buffer.concat([buffer,chunk])
      if(buffer.length>2*1024*1024)throw Error('Oversized frame')
      while(true){
        const start=buffer.indexOf(Buffer.from([255,216]))
        if(start===-1){buffer=buffer.subarray(-1);break}
        const end=buffer.indexOf(Buffer.from([255,217]),start+2)
        if(end===-1){buffer=buffer.subarray(start);break}
        clearTimeout(timer)
        timer=setTimeout(timeout,8000)
        yield buffer.subarray(start,end+2)
        buffer=buffer.subarray(end+2)
      }
    }
  }finally{clearTimeout(timer);abort.abort()}
}
