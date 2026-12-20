import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('Both role configurations mount the JSON consumed by loadConfig',()=>{
  const config=read('packages/config.js')
  for(const role of ['01','02']){
    const compose=read('infrastructure/docker/compose.server'+role+'.yml')
    const target=compose.match(/- source: farm\s+target: (\S+)/)?.[1]
    assert.equal(config.includes("'/run/secrets/"+target+"'"),true)
    assert.equal(compose.includes('FARM_REVISION: ${FARM_REVISION:-unknown}'),true)
  }
})
test('Docker build carries an immutable revision and ships no simulator',()=>{
  const docker=read('infrastructure/docker/Dockerfile')
  assert.equal(docker.includes('org.opencontainers.image.revision=$FARM_REVISION'),true)
  assert.equal(/COPY (tests|\. )/.test(docker),false)
  assert.equal(docker.includes('USER node'),true)
})
test('Public Nginx proxy blocks all private edge routes including probe and command endpoints',()=>{
  const conf=read('infrastructure/docker/farm.conf')
  for(const route of ['ingest','frame','printer-inventory','managed-printers','probe-tasks','probe-result','command-tasks','command-result','print-file']){
    assert.equal(conf.includes(route),true,'Missing blocked route '+route)
  }
})
