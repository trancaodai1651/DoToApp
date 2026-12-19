import {hash} from '../modules/access/session.js'
import {readFileSync} from 'node:fs'
if(process.stdin.isTTY) throw Error('Pipe password from a hidden prompt')
console.log(await hash(readFileSync(0,'utf8').replace(/\r?\n$/,'')))
