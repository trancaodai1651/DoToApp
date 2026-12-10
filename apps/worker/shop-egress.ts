import { lookup } from 'node:dns/promises';
import { createServer } from 'node:http';
import { BlockList,connect,type AddressInfo } from 'node:net';
import type { ShopEgressRefusal,ShopPlatform } from '../../packages/contracts/shop-browser.js';

export const sellerEntry={
  TIKTOK_SHOP:'https://seller-vn.tiktok.com/account/login',
  SHOPEE:'https://banhang.shopee.vn/',
} as const;
const destinations={
  TIKTOK_SHOP:['tiktok.com','tiktokshop.com','tiktokv.com','tiktokcdn.com','tiktokcdn-us.com','ttwstatic.com',
    'byteoversea.com','ibytedtos.com','byteimg.com','ibyteimg.com','snssdk.com','oecstatic.com'],
  SHOPEE:['shopee.vn','shopee.com','shopee.sg','shopeemobile.com','susercontent.com','shopeesz.com'],
};
const privateIPs=new BlockList();
for (const [address,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],
  ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]] as const) privateIPs.addSubnet(address,bits);

export function sellerDestination(platform:ShopPlatform,authority:string) {
  const match=/^([a-z0-9.-]{1,253}):443$/i.exec(authority);
  const host=match?.[1]?.toLowerCase();
  return host&&destinations[platform].some(domain=>host===domain||host.endsWith('.'+domain))?host:undefined;
}

/** A tunnel DotoApp refused or could not open, by hostname and reason only: CONNECT carries no path, query or page data. */
export type EgressRefusal=ShopEgressRefusal;
const refusalLimit=12;

/** Refusals added since `before`, for one save or one pilot run on a long-lived context. */
export function refusalsSince(after:readonly EgressRefusal[],before:readonly EgressRefusal[]=[]) {
  const seen=new Map(before.map(item=>[item.reason+' '+item.host,item.count]));
  return after.map(item=>({...item,count:item.count-(seen.get(item.reason+' '+item.host)??0)})).filter(item=>item.count>0);
}

// Chromium sees an HTTPS tunnel. Only the browser and Seller Center see the plaintext.
export async function shopEgress(platform:ShopPlatform) {
  const server=createServer((_req,res)=>res.writeHead(405).end());
  const connections=new Set<import('node:net').Socket>();
  // Shopee answering with its verification page and DotoApp blocking a script Shopee needs look alike in the browser.
  const refusals=new Map<string,EgressRefusal>();
  const refuse=(authority:string,reason:EgressRefusal['reason'])=>{
    const match=/^([a-z0-9.-]{1,253}):([0-9]{1,5})$/i.exec(authority);
    const host=match?match[1]!.toLowerCase()+(match[2]==='443'?'':':'+match[2]):'INVALID';
    const key=reason+' '+host;
    const known=refusals.get(key);
    if (known) known.count++;
    else if (refusals.size<refusalLimit) refusals.set(key,{host,reason,count:1});
  };
  server.on('connection',socket=>{
    connections.add(socket);
    socket.once('close',()=>connections.delete(socket));
    socket.on('error',()=>socket.destroy());
  });
  server.on('connect',async (req,client,head)=>{
    const target=sellerDestination(platform,req.url??'');
    if (!target||connections.size>96) {
      refuse(req.url??'',target?'LIMIT':'NOT_ALLOWED');
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    let address:string;
    try {({address}=await lookup(target,{family:4}));}
    catch {refuse(req.url??'','DNS');client.destroy();return;}
    try {
      if (client.destroyed) return;
      if (privateIPs.check(address)) {refuse(req.url??'','PRIVATE');client.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
      const upstream=connect(443,address);
      let established=false;
      upstream.setTimeout(20_000,()=>{
        if (!established) refuse(req.url??'','UPSTREAM');
        upstream.destroy();
      });
      client.once('close',()=>upstream.destroy());
      upstream.once('close',()=>client.destroy());
      upstream.on('error',()=>{
        if (!established) refuse(req.url??'','UPSTREAM');
        client.destroy();
      });
      upstream.once('connect',()=>{
        established=true;
        upstream.setTimeout(0);
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) upstream.write(head);
        client.pipe(upstream).pipe(client);
      });
    } catch {client.destroy();}
  });
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',resolve);
  });
  return {server:'http://127.0.0.1:'+(server.address() as AddressInfo).port,
    refused:():EgressRefusal[]=>[...refusals.values()].map(item=>({...item})),close:()=>{
    for (const socket of connections) socket.destroy();
    server.close();
  }};
}
