import {readFileSync} from 'node:fs'
import {isIPv4} from 'node:net'
import {enrollmentMetadata,isBambu,isSnapmaker,models} from '../modules/printers/model.js'
export function loadConfig(edge=false) {
  const c=JSON.parse(readFileSync(process.env.FARM_CONFIG||'/run/secrets/farm.json','utf8'))
  const devices=c.devices
  if(typeof c.key!=='string'||!/^([a-f0-9]{64})$/.test(c.key)||!Array.isArray(devices)||new Set(devices.map(d=>d.id)).size!==devices.length) throw Error('Invalid configuration')
  for(const d of devices){
    if(!/^[a-z0-9_-]{1,48}$/.test(d.id)||!models.includes(d.model)||typeof d.name!=='string') throw Error('Invalid device')
    if(edge&&d.enrollFromDashboard===true)enrollmentMetadata(d)
    if(edge && (!isIPv4(d.host)||! /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(d.host)||
      (!isSnapmaker(d.model)&&!isBambu(d.model)&&(!/^[a-zA-Z0-9_-]{4,64}$/.test(d.serial)||!d.code))||
      (isBambu(d.model)&&!d.code))) throw Error('Invalid LAN registration')
    if(!edge && ['host','serial','code','ca','serverName','cameraUrl'].some(k=>k in d)) throw Error('Printer secrets belong on edge')
  }
  if(edge) {
    if(devices.filter(d=>d.enrollFromDashboard===true).length>100)throw Error('Too many staged devices')
    const url=new URL(c.central)
    if(!/^https?:$/.test(url.protocol)||!url.hostname.endsWith('.ts.net')||url.username||url.password||url.pathname!=='/'||url.search||url.hash) throw Error('Expected MagicDNS origin')
  } else {
    if(!c.users?.length||!c.users.every(u=>typeof u.name==='string'&&/^[0-9a-f]{48}\.[0-9a-f]{128}$/.test(u.hash)&&['Super Admin','Admin','Operator','Viewer','AI Agent'].includes(u.role)&&[u.printers,u.groups,u.commands].every(Array.isArray))) throw Error('Invalid accounts')
    if(new Set(c.users.map(u=>u.name)).size!==c.users.length||new URL(c.origin).origin!==c.origin||!c.origin.startsWith('https://')) throw Error('Invalid origin or duplicate accounts')
  }
  return c
}
