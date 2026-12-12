import * as T from 'three'
import {cell,route,valid,height,fitsDoors} from './decks'
import {ping} from './echo'

// A seeded tissue grain and hairline fractures wrap the deformed surfaces.
function patina(pale:boolean){
 const c=document.createElement('canvas');c.width=c.height=256
 const g=c.getContext('2d')!
 let seed=8147
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 g.fillStyle=pale?'#d7ccb2':'#4c2631';g.fillRect(0,0,256,256)
 for(let i=0;i<12000;i++){
  const light=rand()>.51
  g.fillStyle=light?'#fedba726':'#12070e38'
  g.fillRect(rand()*256,rand()*256,rand()*2,rand()*5)
 }
 for(let i=0;i<(pale?24:105);i++){
  let x=rand()*256,y=rand()*256
  g.beginPath();g.moveTo(x,y)
  for(let n=0;n<11;n++){x+=(rand()-.5)*12;y+=rand()*6;g.lineTo(x,y)}
  g.strokeStyle=pale?'#2a110b94':'#b6504380';g.lineWidth=.25+rand();g.stroke()
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:pale?.016:.06,roughness:pale?.51:.76})
}
function effigy(){
 const root=new T.Group(),body=new T.Group(),skull=new T.Group()
 root.add(body);body.add(skull)
 const shell=patina(true),skin=patina(false)
 const pit=new T.MeshStandardMaterial({color:0x100913}),wire=new T.MeshStandardMaterial({color:0x442833,metalness:.45})
 const ember=new T.MeshBasicMaterial({color:'#ff3c18'}),white=new T.MeshBasicMaterial({color:'#ffedbe'})
 const sphere=new T.SphereGeometry(1,16,12),tooth=new T.ConeGeometry(1,1,7)
 function piece(parent:T.Group,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number,geo:T.BufferGeometry=sphere){
  const n=new T.Mesh(geo,m);n.scale.set(a,b,c);n.position.set(x,y,z);parent.add(n);return n
 }
 function tendon(parent:T.Group,m:T.Material,r:number,...path:number[][]){
  const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x,y,z)))
  const n=new T.Mesh(new T.TubeGeometry(curve,12,r,6,false),m);parent.add(n);return n
 }
 piece(body,skin,0,1.35,0,.32,.6,.26).rotation.x=.33
 piece(body,skin,0,1.81,.15,.54,.35,.32)
 piece(body,pit,0,1.57,.32,.19,.38,.1)
 piece(body,ember,0,1.61,.417,.027,.19,.019)
 piece(body,skin,0,2,.22,.21,.42,.23)
 const limbs:T.Group[]=[],legs:T.Group[]=[],tendrils:T.Mesh[]=[]
 for(const s of [-1,1]){
  for(let j=0;j<5;j++){
   const h=1.85-j*.133,r=.45-j*.038
   tendon(body,shell,.035, [0,h,-.14],[s*r,h+.08,.07],[s*r*.77,h,.32],[s*.085,h-.115,.408-j*.015])
  }
  const leg=new T.Group();leg.position.set(s*.175,1.05,0);body.add(leg);legs.push(leg)
  tendon(leg,skin,.109,[0,0,0],[s*.19,-.45,.23],[s*.09,-.81,-.14],[s*.11,-.99,.16])
  piece(leg,shell,s*.19,-.45,.23,.102,.127,.1)
  piece(leg,pit,s*.11,-1,.18,.11,.075,.22)
  const arm=new T.Group();arm.position.set(.49*s,1.87,.08);body.add(arm);limbs.push(arm)
  piece(arm,shell,0,0,0,.155,.17,.19)
  tendon(arm,skin,.107,[0,0,0],[.26*s,-.69,-.16],[.24*s,-.94,.04],[.18*s,-1.23,.38])
  tendon(arm,shell,.041,[s*.09,-.06,.08],[s*.33,-.68,-.08],[s*.23,-1.19,.4])
  piece(arm,skin,s*.18,-1.26,.39,.148,.19,.115)
  for(let j=-2;j<=2;j++){
   const x=s*(.18+j*.058)
   tendon(arm,shell,.019,[x,-1.33,.4],[x+j*.035,-1.52,.46],[x+j*.043,-1.63+.04*Math.abs(j),.64])
  }
  for(let j=0;j<4;j++){
   const a=s*(.37+j*.09)
   tendrils.push(tendon(body,j===1?skin:wire,.024+j*.004,[s*.1,1.8,-.08],[a,2.1,-.28],[a*1.17,2.41-j*.18,-.38],[a*1.42,2.18-j*.29,-.6],[a*1.23,1.75-j*.31,-.77]))
  }
 }
 skull.position.set(0,2.21,.44)
 piece(skull,skin,0,.015,-.045,.355,.412,.336)
 piece(skull,pit,0,-.116,.245,.238,.337,.138)
 for(const s of [-1,1]){
  const mask=piece(skull,shell,s*.158,.075,.17,.195,.345,.202)
  mask.rotation.z=-s*.18
  piece(skull,pit,s*.144,.098,.346,.113,.087,.047).rotation.z=s*.31
  piece(skull,ember,s*.141,.098,.388,.043,.039,.022)
  piece(skull,white,s*.141,.098,.41,.014,.026,.008)
  tendon(skull,shell,.043,[s*.255,-.01,.26],[s*.237,-.27,.28],[s*.088,-.435,.32])
  for(let j=0;j<5;j++){
   const f=j*.041
   piece(skull,shell,s*(.025+f),-.125+f*.23,.392-f*.19,.021,.118+j*.011,.024,tooth).rotation.z=Math.PI+s*.21
   piece(skull,shell,s*(.025+f),-.365+f*.36,.364,.02,.128,.021,tooth)
  }
 }
 const glow=new T.PointLight(0xff351f,3.8,3.7)
 glow.position.set(0,2.4,1.52);body.add(glow)
 function animate(t:number,running:boolean,dazed:boolean){
  const walk=running?Math.sin(t*8):0
  body.position.y=.045*Math.abs(walk)
  body.rotation.x=dazed?-.33:.13
  skull.rotation.set(-.65+Math.sin(t*3)*.07,Math.sin(t*1.3)*.19,.23+.17*Math.sin(t*2.7))
  limbs.forEach((v,i)=>{v.rotation.x=-.26+(i?1:-1)*walk*.56;legs[i].rotation.x=(i?-1:1)*walk*.67})
  tendrils.forEach((v,i)=>v.rotation.x=.11*Math.sin(t*3+i))
  glow.color.set(dazed?0x62eeff:0xff351f)
 }
 return {root,animate}
}
export function createHunter(scene:T.Scene){
 const {root,animate}=effigy()
 scene.add(root);root.visible=false
 const p=root.position
 const button=document.getElementById('pulse')!,warning=document.getElementById('danger')!,dot=document.getElementById('hunter')!
 const wave=new T.Mesh(new T.RingGeometry(.92,1,64),new T.MeshBasicMaterial({color:'#95faff',side:T.DoubleSide,transparent:true,depthWrite:false}))
 scene.add(wave);wave.visible=false;wave.rotation.x=-Math.PI/2
 let searchTime=0,patrolIndex=0
 const patrols=[[],[[8,20],[-10,20],[-10,6]],[[0,4],[-8,0],[2,-10]],[[8,-20],[-4,-28],[2,-38]]]
 let current=-1,stun=0,cool=0,tracking=0,grace=0,beat=0
 const last=new T.Vector3()
 const starts=[[0,0],[-6,30],[0,0],[2,-20]]
 function reset(stage:number,player:T.Vector3){
  current=stage;searchTime=0;patrolIndex=0;grace=2;cool=stun=0;tracking=10
  root.visible=stage>0&&stage<4
  button.hidden=!root.visible;wave.visible=false;warning.hidden=true
  dot.setAttribute('visibility','hidden')
  if(!root.visible)return
  const [x,z]=starts[stage]
  p.set(x,height(x,z),z)
  if(p.distanceTo(player)<4)p.set(8,stage===1?-3:3,stage===1?22:-14)
  last.copy(player)
 }
 function flash(player:T.Vector3){
  if(!root.visible||cool>0)return
  cool=10;wave.position.copy(player);wave.position.y+=.11
  ping(1260,.6,.1,95)
  if(p.distanceTo(player)<7.5){stun=4;tracking=0}
 }
 function step(dt:number,t:number,stage:number,player:T.Vector3){
  if(stage!==current)reset(stage,player)
  if(!root.visible)return false
  cool=Math.max(0,cool-dt);stun=Math.max(0,stun-dt);grace=Math.max(0,grace-dt)
  const distance=p.distanceTo(player)
  wave.visible=cool>9.37
  if(wave.visible){wave.scale.setScalar((10-cool)*12);wave.material.opacity=(cool-9.37)*1.3}
  const msg=cool>0?'Pols · '+Math.ceil(cool)+' s':'Pols ✦'
  if(button.textContent!==msg)button.textContent=msg
  button.classList.toggle('charging',cool>0)
  let sees=distance<11
  for(let k=.22;k<distance&&sees;k+=.22){
   const f=k/distance
   const x=p.x+(player.x-p.x)*f,z=p.z+(player.z-p.z)*f
   sees=valid(x,z)&&fitsDoors(x,z)
  }
  if(sees&&stun<=0){tracking=4;last.copy(player)}
  else tracking=Math.max(0,tracking-dt)
  if(!sees&&p.distanceTo(last)<.42){
   searchTime+=dt
   if(searchTime>1.8){
    const patrol=patrols[stage]
    const [x,z]=patrol[patrolIndex++%patrol.length]
    last.set(x,height(x,z),z);searchTime=0
   }
  }else searchTime=0
  const chasing=tracking>0
  const here=cell(p.x,p.z)!
  const dest=cell(last.x,last.z)!
  const path=route(here,[dest.x,dest.z])
  const next=path[1]??dest
  // Center on a corridor before turning. A direct diagonal can clip door jambs.
  let tx=next.x,tz=next.z
  if(here===dest){tx=last.x;tz=last.z}
  else if(next.x!==here.x&&Math.abs(p.z-here.z)>.08)tx=here.x
  else if(next.z!==here.z&&Math.abs(p.x-here.x)>.08)tz=here.z
  const a=tx-p.x,b=tz-p.z,d=Math.hypot(a,b)
  const moving=stun<=0&&grace<=0&&d>.03
  if(moving){
   const amount=Math.min(1,dt*(chasing?2.45:1.16)/d)
   const x=p.x+a*amount,z=p.z+b*amount
   if(valid(x,z)&&fitsDoors(x,z))p.set(x,height(x,z),z)
  }
  const facing=sees?Math.atan2(player.x-p.x,player.z-p.z):Math.atan2(a,b)
  const diff=facing-root.rotation.y
  root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*11)
  animate(t,moving,stun>0)
  const close=distance<8&&path.length<=7
  dot.setAttribute('visibility',close?'visible':'hidden')
  dot.setAttribute('cx',String(p.x));dot.setAttribute('cy',String(p.z))
  warning.hidden=!close&&stun<=0
  warning.textContent=stun>0?'Atordit · '+Math.ceil(stun)+' s':chasing?'Et segueix · '+Math.ceil(distance)+' m':'Et busca'
  if(close&&stun<=0&&t>beat){
    ping(82,.23,.13,31);ping(69,.19,.08,34,.19);beat=t+.4+distance*.09
  }
  return sees&&distance<.89&&grace<=0&&stun<=0
 }
 return {step,flash,reset,root}
}
