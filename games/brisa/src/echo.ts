import * as T from 'three'
import {cell} from './decks'
let audio:AudioContext|undefined, volume:GainNode,muted=false
export function wake(){
 if(!window.AudioContext||muted)return
 if(audio){if(audio.state==='suspended')void audio.resume();return}
 audio=new AudioContext()
 volume=audio.createGain();volume.connect(audio.destination)
 for(const hz of [48,49.25,96,144.5]){
   const hum=audio.createOscillator(),gain=audio.createGain()
   hum.frequency.value=hz;gain.gain.value=.017
   hum.connect(gain).connect(volume);hum.start()
 }
}
export function mute(value:boolean){
 muted=value
 if(audio)volume.gain.setTargetAtTime(muted?0:1,audio.currentTime,.03)
}
export function ping(hz:number,d=.2,v=.08,end=hz,delay=0){
 if(!audio||muted)return
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+delay
 osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+d)
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(v,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+d)
 osc.connect(gain).connect(volume);osc.start(t);osc.stop(t+d)
}
export const signals=[
 'Càpsula 07 oberta. Sis persones en hibernació. Set signes vitals.',
 'S’ha restablert el corrent. Algú ha obert la comporta de càrrega des de dins.',
 'El micròfon de ràdio s’ha activat. S’hi sent la teva respiració.',
 '«Soc jo. Obre’m. Avui és demà.»'
]
export function echo(scene:T.Scene,pilot:T.Group){
 const light=new T.SpotLight(0xfff0d7,38,10,.58,.68,1.3)
 const safety=new T.PointLight(0xa6eaff,7,5,1.55)
 const alarm=new T.PointLight(0xff281a,15,7,1.5)
 scene.add(light,light.target,safety,alarm)
 const figure=new T.Group()
 const mat=new T.MeshBasicMaterial({color:0x030308})
 for(const [x,y,r,h] of [[0,2.1,.21,.08],[0,1.37,.255,.72],[-.14,.55,.084,.95],[.14,.55,.084,.95],[-.35,1.2,.06,1.25],[.35,1.2,.06,1.25]]){
  const piece=new T.Mesh(new T.CapsuleGeometry(r,h),mat);piece.position.set(x,y,0);figure.add(piece)
 }
 scene.add(figure)
 const dust=new T.BufferGeometry()
 dust.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:1452},(_,i)=>i%3===1?Math.random()*9-4:Math.random()*42-21),3))
 const flecks=new T.Points(dust,new T.PointsMaterial({color:0xcedeef,size:.021,transparent:true,opacity:.6}))
 scene.add(flecks)
 let step=0,last=new T.Vector3(),scare=-10,seen=-1
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 return (t:number,stage:number)=>{
  const {x,y,z}=pilot.position,a=pilot.rotation.y
  const dx=Math.sin(a),dz=Math.cos(a)
  const c=cell(x,z)!
  const dist=last.distanceTo(pilot.position)
  step+=Math.min(.4,dist);last.copy(pilot.position)
  if(step>.95){
   step=0;ping(c.id>=9?320:164,.115,.072,48);ping(750,.07,.012,110,.03)
  }
  if(stage===0)seen=-1
  if(stage!==seen&&((stage===1&&c.id===7)||(stage===2&&c.id===5)||(stage===3&&z< -14))){
   seen=stage;scare=t
   for(const delay of [0,.24,.85])ping(189,delay?.4:.18,.14,39,delay)
  }
  const elapsed=t-scare
  figure.visible=elapsed<1.6
  if(figure.visible){
   const f=reduced?0:elapsed*3-2
   if(seen===1)figure.position.set(-10+f,-3,18)
   if(seen===2)figure.position.set(4+f,0,4)
   if(seen===3)figure.position.set(f,3,-19)
  }
  const pulse=reduced?1:1+.18*Math.sin(t*2.7)
  const dim=!reduced&&elapsed<1.7?.35+.65*Math.abs(Math.cos(elapsed*3)):1
  light.position.set(x+.37*dx,y+1.43,z+.37*dz)
  light.target.position.set(x+dx*3.1,y-.2,z+dz*3.1)
  light.intensity=dim*37
  safety.position.set(x,y+2,z+.5)
  safety.intensity=dim*(stage?10:7)
  alarm.position.set(c.x+1,c.y+2,c.z-2)
  alarm.intensity=pulse*(stage?5:12)
  flecks.position.y=Math.sin(t*.25)*.5
 }
}
