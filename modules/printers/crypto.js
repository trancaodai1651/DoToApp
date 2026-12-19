import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto'
const KEY_PATTERN=/^[a-f0-9]{64}$/
function derive(hexKey) {
  if(typeof hexKey!=='string'||!KEY_PATTERN.test(hexKey))throw Error('INVALID_CRYPTO_KEY')
  return Buffer.from(hkdfSync('sha256',Buffer.from(hexKey,'hex'),Buffer.from('doto-printer-lan-v1'),Buffer.from('aes-256-gcm'),32))
}
export function encryptLanConfig(hexKey,config) {
  const key=derive(hexKey)
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify(config),'utf8'),cipher.final()])
  const tag=cipher.getAuthTag()
  return 'v1.'+iv.toString('hex')+'.'+tag.toString('hex')+'.'+ciphertext.toString('hex')
}
export function decryptLanConfig(hexKey,blob) {
  if(!blob||typeof blob!=='string')return null
  const parts=blob.split('.')
  if(parts.length!==4||parts[0]!=='v1')throw Error('INVALID_CIPHERTEXT')
  const key=derive(hexKey)
  const iv=Buffer.from(parts[1],'hex')
  const tag=Buffer.from(parts[2],'hex')
  const ciphertext=Buffer.from(parts[3],'hex')
  if(iv.length!==12||tag.length!==16)throw Error('INVALID_CIPHERTEXT')
  const decipher=createDecipheriv('aes-256-gcm',key,iv)
  decipher.setAuthTag(tag)
  return JSON.parse(Buffer.concat([decipher.update(ciphertext),decipher.final()]).toString('utf8'))
}
