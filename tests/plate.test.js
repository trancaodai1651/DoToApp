import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mapPlate} from '../modules/printers/objects.js'
test('TC11/35 explicit plate identity, geometry and reversed report order',()=>{
 const a={instance:'a',firmwareId:'77',x:0,y:0,w:0.2,h:0.3}
 const b={...a,x:0.6,instance:'b',firmwareId:'42'}
 const plate={id:'p',digest:'fixture',job:'lab',objects:[a,b]}
 const report={job:'lab',digest:'fixture',plate:'p',objects:[{instance:'b',id:'42'},{instance:'a',id:'77'}]}
 assert.equal(mapPlate(plate,report)[0].id,'77')
 for(const change of [{job:'other'},{digest:'different'},{plate:'other'},{objects:[a,a]}])assert.throws(()=>mapPlate(plate,{...report,...change}))
 assert.throws(()=>mapPlate({...plate,objects:[a,{...b,w:0.8}]},report))
})
