import * as T from 'three'

// Follow the entire deck as the ship slips into the return corridor.
export function jump(scene:T.Scene,camera:T.PerspectiveCamera,from:T.Vector3){
 const start=camera.position.clone()
 const aim=from.clone()
 aim.y+=.45
 const dust=new T.BufferGeometry()
 const lines=new Float32Array(420*6)
 const streaks=new T.LineSegments(dust,new T.LineBasicMaterial({color:0x9eefff,transparent:true}))
 const coords=new T.BufferAttribute(lines,3)
 dust.setAttribute('position',coords)
 streaks.frustumCulled=false
 scene.add(streaks)
 const light=new T.PointLight(0x56eeff,0,45)
 light.position.set(0,5,0)
 scene.add(light)
 const end=new T.Vector3(0,135/Math.min(1,camera.aspect),60)
 const focus=new T.Vector3()
 const particles=Array.from({length:420},()=>[Math.random()*90-45,-2-Math.random()*12,Math.random()*100])
 let elapsed=0
 return (dt:number)=>{
  elapsed+=dt
  const p=T.MathUtils.smoothstep(elapsed,0,3)
  camera.position.lerpVectors(start,end,p)
  camera.position.x+=Math.sin(Math.PI*p)*9
  camera.lookAt(focus.copy(aim).multiplyScalar(1-p))
  const thrust=T.MathUtils.smoothstep(elapsed,1.8,4)
  particles.forEach(([x,y,d],i)=>{
    const z=(d+elapsed*4+thrust*85)%100-50
    coords.setXYZ(i*2,x,y,z)
    coords.setXYZ(i*2+1,x,y,z+thrust*10+.08)
  })
  coords.needsUpdate=true
  light.intensity=thrust*450
  streaks.material.opacity=.8*p
  if(elapsed<4.2)return false
  scene.remove(streaks,light)
  dust.dispose();streaks.material.dispose()
  return true
 }
}
