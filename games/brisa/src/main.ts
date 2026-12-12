import {isStair} from './decks'
import {createHunter} from './hunter'
import {approach,fitsDoors} from './decks'
import {cell,chart,colors as stationColors,height,names,records,route,stations,valid} from './decks'
import {echo,mute,ping,signals,wake} from './echo'
import {jump} from './finale'
let flight:ReturnType<typeof jump>|undefined
import './style.css'
import * as T from 'three'
import {buildShip} from './ship'
import {createPilot} from './pilot'
import {puzzle} from './puzzles'

const el=(id:string)=>document.getElementById(id)!
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,520)
const renderer=new T.WebGLRenderer({canvas:el('world'),antialias:true})
renderer.shadowMap.enabled=!matchMedia('(pointer:coarse)').matches
renderer.shadowMap.type=T.PCFShadowMap
scene.background=new T.Color('#080e29')
const sun=new T.DirectionalLight(0xb6d6ef,.78)
sun.position.set(8,33,12)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-31,right:31,top:31,bottom:-31,near:.1,far:80})
sun.shadow.mapSize.set(1024,1024)
sun.shadow.normalBias=.025
scene.add(sun,new T.HemisphereLight(0x88aed9,0x725965,.79))
const stars=new T.BufferGeometry()
const points=Array.from({length:12000},(_,i)=>i%3===1?-6-Math.random()*25:Math.random()*110-55)
stars.setAttribute('position',new T.Float32BufferAttribute(points,3))
scene.add(new T.Points(stars,new T.PointsMaterial({color:0xb6daff,size:.068})))
const tick=buildShip(scene), pilot=createPilot(),pos=pilot.root.position
scene.add(pilot.root)
pos.set(0,0,10)
const hunter=createHunter(scene)
function flash(){if(!busy&&!panel.open&&!flight)hunter.flash(pos)}
el('pulse').onclick=flash
const atmosphere=echo(scene,pilot.root)
el('plan').innerHTML=chart()
addEventListener('pointerdown',wake)
addEventListener('keydown',wake)
const found=new Set<number>()
let note=-1,timer=0
function message(){
 if(stage>=4){el('radio').hidden=true;return}
 el('radio').textContent=signals[stage]
 el('radio').hidden=false
 clearTimeout(timer)
 timer=window.setTimeout(()=>el('radio').hidden=true,6200)
}
const resize=()=>{
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2300000/(innerWidth*innerHeight))))
  renderer.setSize(innerWidth,innerHeight,false)
}
resize()
addEventListener('resize',resize)
const labels=['Reactiva el reactor','Restaura el reg','Recupera el senyal','Traça el rumb','Rumb a casa']
const colors=[...stationColors,'#65ffda']
const panel=el('panel') as HTMLDialogElement
const done=new Set<number>()
let stage=0,busy=false,near=false,muted=false
function tone(f:number,d=.16){wake();ping(f,d)}
function soundIcon(){
 el('sound').innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="'+(muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14')+'"/></svg>'
}
soundIcon()
el('sound').onclick=()=>{muted=!muted;mute(muted);soundIcon();tone(440)}
const keys=new Set<string>()
let vx=0,vz=0,pointer=-1
function release(){
 keys.clear();vx=vz=0;pointer=-1
 stick.style.transform=''
}
const stick=el('stick').firstElementChild as HTMLElement
const drag=(e:PointerEvent)=>{
 if(pointer!==e.pointerId)return
 const r=el('stick').getBoundingClientRect()
 const x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2
 const radius=r.width*.31,scale=Math.max(radius,Math.hypot(x,z))
 vx=x/scale;vz=z/scale
 stick.style.transform='translate('+vx*radius+'px,'+vz*radius+'px)'
}
el('stick').onpointerdown=e=>{
 if(pointer!==-1)return
 pointer=e.pointerId;el('stick').setPointerCapture(pointer);drag(e)
}
el('stick').onpointermove=drag
el('stick').onlostpointercapture=release
addEventListener('blur',release)
function refresh(){
 stage=done.size
 hunter.reset(stage,pos)
 document.body.style.setProperty('--accent',colors[stage])
 el('task').innerHTML='<small>'+(stage===4?'4 / 4 · Tot operatiu':'Missió 0'+(stage+1)+' / 04 · '+names[stage])+'</small>'+labels[stage]+'<span>'+stations.map((_,i)=>'<i style="background:'+(i<stage?'#65ffda':i===stage?colors[i]:'#334359')+'"></i>').join('')+'</span>'
 el('dots').innerHTML=stations.map(([x,z],i)=>'<circle cx="'+x+'" cy="'+z+'" r="'+(i===stage?2.3:1.55)+'" fill="'+(done.has(i)?'#65ffda':colors[i])+'" opacity="'+(i>stage?.45:1)+'"/>').join('')
}
function show(title:string,body:string,action:string,extra=false){
 release()
 panel.innerHTML='<small>BRISA / EL SETÈ POLS</small><h1>'+title+'</h1>'+body+'<button id="resume">'+action+'</button>'+(extra?'<button id="restart">Reinicia la partida</button>':'')
 el('resume').onclick=()=>panel.close()
 if(extra)el('restart').onclick=()=>{
  show('Tornar a començar?','<p>Es perdrà el progrés d’aquesta partida.</p>','Cancel·la')
  const b=document.createElement('button');b.textContent='Comença de zero';panel.append(b)
  b.onclick=()=>{done.clear();found.clear();pos.set(0,0,10);refresh();save();message();panel.close()}
 }
 panel.showModal()
}
function log(){
 const map=el('map').innerHTML.replace(/id="[^"]+"/g,'')
 const ending=found.size===4?'03.17 h. El sensor marca sis polsos. Et treus el guant per buscar el teu. A l’altra banda del vidre de la càpsula 07, una mà nua fa el mateix.':'Òrbita terrestre. Sis càpsules obertes. Algú continua picant des de dins de la setena.'
 const intro=stage===4?ending:'Els trams ambre són escales. Segueix la ruta discontínua fins a la consola. Les llums daurades indiquen registres. Prem Espai o Pols quan la criatura sigui a menys de 7 m. Tens quatre segons per passar pel seu costat i perdre-la als revolts.'
 show(stage===4?'El setè pols':'Diari de bord',map+'<p>'+intro+'</p>'+stations.map((_,i)=>'<section style="color:'+colors[i]+'">'+(done.has(i)?'✓ ':['C · ','B · ','A · ','A · '][i])+labels[i]+'</section>').join('')+'<p>Registres recuperats · '+found.size+'/4</p>'+[...found].map(i=>'<details><summary>'+records[i].title+'</summary><p>'+records[i].text+'</p></details>').join(''),'Continua',true)
}
el('map').onclick=el('task').onclick=log
function pause(){show('En pausa','<p>Amb el teclat, mou-te amb WASD o les fletxes. Prem Maj per córrer i E per activar la consola. Al mòbil, arrossega el joystick i toca Interactua.</p>','Reprèn el joc',true)}
el('pause').onclick=pause
function interact(){
 if(busy||panel.open||flight)return
 if(note>=0&&!near){
  found.add(note);save();ping(690,.4,.06,230)
  show(records[note].title,'<p>'+records[note].text+'</p>','Desa al diari');return
 }
 if(!near||stage>=4)return
 busy=true;release();tone(330);el('hud').hidden=true
 function close(){busy=false;el('hud').hidden=false}
 puzzle(stage,()=>{
  close();done.add(stage);refresh();save();message()
  ;[392,494,587,784].forEach((n,i)=>setTimeout(()=>tone(n,.45),120*i))
  if(stage===4){
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)log()
   else {flight=jump(scene,camera,pos);el('hud').hidden=true}
  }
 },close)
}
el('act').onclick=interact
addEventListener('keydown',e=>{
 if(flight||busy||panel.open||e.repeat)return
 keys.add(e.code)
 if(e.code==='Space'){e.preventDefault();flash()}
 if(e.code==='KeyE')interact()
 if(e.code==='KeyM')log()
 if(e.code==='Escape'){e.preventDefault();pause()}
})
addEventListener('keyup',e=>keys.delete(e.code))
const slot='brisa-pulse-v2'
function save(){try{localStorage.setItem(slot,JSON.stringify([stage,pos.x,pos.z,[...found]]))}catch{}}
try{
 const [n,x,z,notes]=JSON.parse(localStorage.getItem(slot)??'[]')
 if(Number.isInteger(n)&&n>=0&&n<=4&&valid(x,z)){
  for(let i=0;i<n;i++)done.add(i)
  pos.set(x,height(x,z),z);for(const i of notes??[])if(records[i])found.add(i)
 }
}catch{}
approach(1,[pos]);refresh();message()
addEventListener('pagehide',save)
document.addEventListener('visibilitychange',()=>{release();save()})
const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
const target=new T.Vector3()
let previousCell:ReturnType<typeof cell>,previousStage=-1
let path:ReturnType<typeof route>=[]
let last=performance.now(),time=0
el('guide').innerHTML='<svg viewBox="0 0 36 36"><path d="M18 3 33 31 18 24 3 31Z"/></svg>'
function frame(now:number){
 requestAnimationFrame(frame)
 const dt=Math.min(.06,(now-last)/1000);last=now
 if(busy||panel.open)return
 time+=dt
 if(flight){
  tick(time,done)
  const arrived=flight(dt)
  renderer.render(scene,camera)
  if(arrived){flight=undefined;el('hud').hidden=false;tone(880,.85);log()}
  return
 }
 const dx=vx+held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
 const dz=vz+held('KeyS','ArrowDown')-held('KeyW','ArrowUp')
 const mag=Math.hypot(dx,dz),speed=(pointer!==-1||held('ShiftLeft','ShiftRight')?5.4:3.75)
 approach(dt,hunter.root.visible?[pos,hunter.root.position]:[pos])
 const canWalk=(x:number,z:number)=>valid(x,z)&&fitsDoors(x,z)
 const step=dt*speed*(isStair(cell(pos.x,pos.z)!.id)?.69:1)/Math.max(1,mag)
 if(canWalk(pos.x+dx*step,pos.z))pos.x+=dx*step
 if(canWalk(pos.x,pos.z+dz*step))pos.z+=dz*step
 if(mag>.05){
  const diff=Math.atan2(dx,dz)-pilot.root.rotation.y
  pilot.root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-18*dt))
 }
 pos.y=height(pos.x,pos.z)
 if(hunter.step(dt,time,stage,pos)){
   const [cx,cz]=[[0,10],[4,30],[-10,-2],[6,-12]][stage]
   pos.set(cx,height(cx,cz),cz)
   hunter.reset(stage,pos);save();near=false;note=-1
   ping(187,.81,.17,28)
   show('T’ha atrapat','<p>Has tornat a l’última consola. Conserves les missions i els registres. Prem Espai o Pols a menys de 7 m i passa pel seu costat mentre estigui atordit.</p>','Torna-hi')
   return
 }
 atmosphere(time,stage)
 pilot.update(time,Math.min(mag,1)*speed/5.4);tick(time,done)
 const {x,z}=pos
 const zoom=T.MathUtils.clamp(.89/camera.aspect,1.12,1.45)
 camera.position.set(x,pos.y+8.9*zoom,z+6.6*zoom)
 camera.lookAt(x,pos.y+.53,z)
 const c=cell(x,z)!
 const name=(isStair(c.id)?'':c.y>0?'A / ':c.y<0?'C / ':'B / ')+names[c.id]
 if(el('room').textContent!==name)el('room').textContent=name
 el('me').setAttribute('cx',String(x));el('me').setAttribute('cy',String(z))
 near=false
 note=records.findIndex(r=>Math.hypot(r.x-x,r.z-z)<2.7)
 if(stage<4){
  const [u,v]=stations[stage]
  near=Math.hypot(x-u,z-v)<3.05
  if(c!==previousCell||previousStage!==stage){
  previousCell=c;previousStage=stage
  path=stage===1&&c.y===-3&&c.z>=18
    ?route(c,[-10,18]).slice(0,-1).concat(route(cell(-10,18)!,stations[stage]))
    :route(c,stations[stage])
  el('route').setAttribute('points',path.map(n=>n.x+','+n.z).join(' '))
  }
  let next=path[1]??c
  for(let i=2;i<path.length&&i<4;i++){
    if(path[i].x!==c.x&&path[i].z!==c.z)break
    next=path[i]
  }
  const final=next.x===u&&next.z===v
  target.set(next.x,next.y+(final?2.9:.48),next.z).project(camera)
  let a=target.x*innerWidth/2,b=-target.y*innerHeight/2
  const factor=Math.max(1,Math.abs(a)/(innerWidth*.39),Math.abs(b)/(innerHeight*.245))
  const arrow=el('guide')
  arrow.style.left=innerWidth/2+a/factor+'px'
  arrow.style.top=innerHeight/2+b/factor+Math.sin(time*4)*3+'px'
  arrow.style.rotate=(factor>1||!final?Math.atan2(a,-b):Math.PI)+'rad'
 }else el('route').setAttribute('points','')
 el('guide').hidden=stage===4||near||(!el('danger').hidden&&hunter.root.position.distanceTo(pos)<4.5)
 el('act').hidden=!near&&note<0
 const action=near?'Interactua':found.has(note)?'Torna a llegir':'Llegeix'
 if(el('act').textContent!==action)el('act').textContent=action
 el('keys').style.visibility=near||note>=0?'hidden':''
 renderer.render(scene,camera)
}
requestAnimationFrame(frame)
