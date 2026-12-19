import {randomBytes,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(scrypt)
const params={N:32768,r:8,p:3,maxmem:67108864}
export async function hash(password,salt=randomBytes(24).toString('hex')){
  if(typeof password!=='string'||password.length<14||password.length>256) throw Error('PASSWORD_LENGTH')
  return salt+'.'+(await derive(password,salt,64,params)).toString('hex')
}
export function same(a,b) {
  if(!a||!b) return false
  const x=Buffer.from(a),y=Buffer.from(b)
  return x.length===y.length && timingSafeEqual(x,y)
}
export class Access {
  constructor(users) {this.users=users;this.tokens=new Map();this.limits=new Map();this.busy=0}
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
  async login(name,password) {
    if(typeof name!=='string'||name.length>80||typeof password!=='string'||password.length<14||password.length>256||this.busy>=3) return null
    const user=this.users.find(u=>u.name===name)
    this.busy++
    try {
      const actual=await hash(password,(user||this.users[0]).hash.split('.')[0])
      if(!same(actual,user?.hash)) return null
      const key=randomBytes(32).toString('hex')
      this.tokens.set(key,{user,until:Date.now()+8*3600000})
      return key
    } finally {this.busy--}
  }
  key(req){return /(?:^|; *)__Host-farm=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]}
  get(req){
    const row=this.tokens.get(this.key(req))
    return row && row.until>Date.now()?row.user:null
  }
}
