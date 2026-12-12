import {strict as assert} from 'node:assert'
import {cells,doors,route,stations,valid,approach,fitsDoors,isStair,height} from '../src/decks.ts'
const start=[...cells.values()].filter(c=>!c.blocked)
for(const c of start){
 for(const target of stations)assert.ok(route(c,target).length,'Isolated '+JSON.stringify(c))
 if(!isStair(c.id))assert.equal(height(c.x,c.z+.5),c.y)
}
for(const gate of doors){
 const {x,z,rot}=gate
 for(const sign of [-1,1]){
  gate.open=0
  assert(!fitsDoors(x,z))
  for(let i=0;i<60;i++){
   const off=sign*(1.48-i*.05)
   const pos={x:x+off*rot,z:z+off*(1-rot)}
   approach(1/60,[pos])
   assert(valid(pos.x,pos.z)&&fitsDoors(pos.x,pos.z),JSON.stringify({gate,pos}))
  }
  assert(!fitsDoors(x+(1-rot)*.8,z+rot*.8))
  approach(.15,[]);assert(gate.open<1)
  approach(.15,[{x,z}]);assert.equal(gate.open,1)
  approach(.5,[]);assert.equal(gate.open,0)
 }
}
console.log('Verified',start.length,'walkable cells,',doors.length,'doors both ways, obstruction and reversal')
