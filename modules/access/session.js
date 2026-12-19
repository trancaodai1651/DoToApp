import {randomBytes,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(scrypt)
const params={N:32768,r:8,p:3,maxmem:67108864}
export const MIN_PASSWORD_LENGTH=6
export const MAX_PASSWORD_LENGTH=256
const HASH_PATTERN=/^[0-9a-f]{48}\.[0-9a-f]{128}$/
export function validPassword(password){
  return typeof password==='string'&&password.length>=MIN_PASSWORD_LENGTH&&password.length<=MAX_PASSWORD_LENGTH&&!/[\x00-\x1f\x7f]/.test(password)
}
export async function hash(password,salt=randomBytes(24).toString('hex')){
  if(!validPassword(password)) throw Error('PASSWORD_LENGTH')
  return salt+'.'+(await derive(password,salt,64,params)).toString('hex')
}
export function same(a,b) {
  if(!a||!b) return false
  const x=Buffer.from(a),y=Buffer.from(b)
  return x.length===y.length && timingSafeEqual(x,y)
}
export class Access {
  constructor(users) {this.users=users.map(u=>({...u}));this.tokens=new Map();this.limits=new Map();this.busy=0}
  applyOverrides(overrides) {
    if(!Array.isArray(overrides)) return
    for(const row of overrides) {
      if(typeof row?.name!=='string'||typeof row?.password_hash!=='string'||!HASH_PATTERN.test(row.password_hash)) continue
      const user=this.users.find(u=>u.name===row.name)
      if(user) user.hash=row.password_hash
    }
  }
  permit(key,limit,now=Date.now()) {
    let item=this.limits.get(key)
    if(!item||item.until<=now) {
      if(this.limits.size>5000) return false
      item={count:0,until:now+60000}
      this.limits.set(key,item)
    }
    return ++item.count<=limit
  }
  prune(now=Date.now()){
    for(const map of [this.tokens,this.limits]) for(const [k,v] of map) if(v.until<=now) map.delete(k)
  }
  async verifyPassword(name,password) {
    if(typeof name!=='string'||name.length>80||!validPassword(password)||this.busy>=3||!this.users.length) return null
    const user=this.users.find(u=>u.name===name)
    this.busy++
    try {
      const actual=await hash(password,(user||this.users[0]).hash.split('.')[0])
      return same(actual,user?.hash)?user:null
    } finally {this.busy--}
  }
  async login(name,password) {
    const user=await this.verifyPassword(name,password)
    if(!user) return null
    const key=randomBytes(32).toString('hex')
    this.tokens.set(key,{user,until:Date.now()+8*3600000})
    return key
  }
  rotatePassword(name,newHash) {
    if(!HASH_PATTERN.test(newHash)) throw Error('INVALID_HASH')
    const user=this.users.find(u=>u.name===name)
    if(!user) return null
    user.hash=newHash
    for(const [k,v] of this.tokens) if(v.user.name===name) this.tokens.delete(k)
    const key=randomBytes(32).toString('hex')
    this.tokens.set(key,{user,until:Date.now()+8*3600000})
    return key
  }
  key(req){return /(?:^|; *)__Host-farm=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]}
  get(req){
    const row=this.tokens.get(this.key(req))
    return row && row.until>Date.now()?row.user:null
  }
}
