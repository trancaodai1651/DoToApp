export function send(res,status,data,type='application/json') {
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; img-src 'self' blob: data:"})
  res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
}
export async function body(req,limit=4096,binary=false) {
  let length=0
  const chunks=[]
  for await(const chunk of req) {
    length+=chunk.length
    if(length>limit)throw Error('LARGE')
    chunks.push(chunk)
  }
  const b=Buffer.concat(chunks)
  return binary?b:JSON.parse(b.toString('utf8'))
}
export function safe(handler){
  return (req,res)=>{handler(req,res).catch(()=>{
    if(!res.headersSent)send(res,400,{error:'REQUEST_FAILED'})
    else res.destroy()
  })}
}
