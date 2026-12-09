import { lookup } from 'node:dns/promises';
import { createServer } from 'node:http';
import { BlockList,connect,type AddressInfo } from 'node:net';
import type { ShopPlatform } from '../../packages/contracts/shop-browser.js';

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

// Chromium sees an HTTPS tunnel. Only the browser and Seller Center see the plaintext.
export async function shopEgress(platform:ShopPlatform) {
  const server=createServer((_req,res)=>res.writeHead(405).end());
  const connections=new Set<import('node:net').Socket>();
  server.on('connection',socket=>{
    connections.add(socket);
    socket.once('close',()=>connections.delete(socket));
    socket.on('error',()=>socket.destroy());
  });
  server.on('connect',async (req,client,head)=>{
    const target=sellerDestination(platform,req.url??'');
    if (!target||connections.size>96) {client.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
    try {
      const {address}=await lookup(target,{family:4});
      if (client.destroyed) return;
      if (privateIPs.check(address)) {client.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
      const upstream=connect(443,address);
      upstream.setTimeout(20_000,()=>upstream.destroy());
      client.once('close',()=>upstream.destroy());
      upstream.once('close',()=>client.destroy());
      upstream.on('error',()=>client.destroy());
      upstream.once('connect',()=>{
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
  return {server:'http://127.0.0.1:'+(server.address() as AddressInfo).port,close:()=>{
    for (const socket of connections) socket.destroy();
    server.close();
  }};
}
