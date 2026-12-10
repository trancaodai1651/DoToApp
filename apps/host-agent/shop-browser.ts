import { request,type IncomingMessage } from 'node:http';
import { browserSaveTimeout,browserSocket } from '../../packages/contracts/browser-socket.js';
import { HostFault } from './storage.js';

export function browserWorker(payload?:unknown) {
  const body=payload===undefined?undefined:Buffer.from(JSON.stringify(payload));
  const saving=payload!==null&&typeof payload==='object'&&'action' in payload&&payload.action==='save';
  return new Promise<IncomingMessage>((resolve,reject)=>{
    const client=request({socketPath:browserSocket,path:body?'/action':'/ready',method:body?'POST':'GET',
      timeout:saving?browserSaveTimeout:body?18_000:2000,headers:body?{'content-type':'application/json','content-length':body.length}:{}}, resolve);
    client.on('timeout',()=>client.destroy());
    client.on('error',()=>reject(new HostFault('Worker trình duyệt đang ngoại tuyến.',503)));
    client.end(body);
  });
}
