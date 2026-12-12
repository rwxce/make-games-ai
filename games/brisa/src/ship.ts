import {isStair} from './decks'
import {cell,cells,doors,colors,directions,records,stations} from './decks'
import * as T from 'three'

// All fittings are authored in metres. Batch repeated geometry by compartment
// so off-camera cabins disappear with one bounding-sphere test per shape.
export function buildShip(scene: T.Scene) {
  const ink = '#17243a', shadow = '#0c182b', alloy = '#425776', rim = '#7993b4'
  const pearl = '#cadae9', ice = '#e0ffff', glass = '#184459'
  const shell = new T.MeshStandardMaterial({roughness:.72, metalness:.15})
  const lit = new T.MeshBasicMaterial()
  const cube = new T.BoxGeometry()
  const drum = new T.CylinderGeometry(1,1,1,24)
  const orb = new T.SphereGeometry(1,14,9)
  const hoop = new T.TorusGeometry(1,.03,6,40).rotateX(-Math.PI/2)
  const plate = new T.CylinderGeometry(1,1,1,8).rotateY(Math.PI/8)
  const batches = new Map<T.BufferGeometry, [T.Matrix4,string][]>()
  let base=0
  const frame = new T.Matrix4()
  const pose = (x=0,z=0,a=0,h=base) => frame.makeRotationY(a).setPosition(x,h,z)
  function put(shape:T.BufferGeometry,c:string,x:number,y:number,z:number,w:number,h:number,d:number,a=0,b=0,r=0) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(b,a,r,'YXZ'))
    m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z).premultiply(frame)
    if (!batches.has(shape)) batches.set(shape,[])
    batches.get(shape)!.push([m,c])
  }
  function flush() {
    for(const [geo,items] of batches) for (const glow of [false,true]) {
      const group = items.filter(([,c])=>c.startsWith('+')===glow)
      if(!group.length) continue
      const mesh = new T.InstancedMesh(geo,glow?lit:shell,group.length)
      group.forEach(([m,c],i)=>{
        mesh.setMatrixAt(i,m)
        mesh.setColorAt(i,new T.Color(glow?c.slice(1):c))
      })
      mesh.castShadow = mesh.receiveShadow = !glow
      scene.add(mesh)
    }
    batches.clear()
  }
  const box=(c:string,x:number,y:number,z:number,w:number,h:number,d:number,a=0,b=0,r=0)=>put(cube,c,x,y,z,w,h,d,a,b,r)
  const disk=(c:string,x:number,y:number,z:number,s:number,h:number,g:T.BufferGeometry=drum)=>put(g,c,x,y,z,s,h,s)
  const ring=(c:string,y:number,s:number)=>put(hoop,c,0,y,0,s,.24,s)
  const signs = [-1,1]
  function mark(text:string,x:number,y:number,z:number,w:number,color:string,vertical=false){
    const c=document.createElement('canvas')
    c.width=512;c.height=100
    const ctx=c.getContext('2d')!
    ctx.fillStyle=color;ctx.font='bold 70px monospace';ctx.textAlign='center'
    ctx.fillText(text,256,76,495)
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
    const sign=new T.Mesh(new T.PlaneGeometry(w,w/5),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    sign.position.set(x,y,z)
    if(!vertical)sign.rotation.x=-Math.PI/2
    scene.add(sign)
  }
  const red='#ff483c',cold='#8dd4d8'
  const gates:{g:T.Group,gate:typeof doors[number],side:number}[]=[]
  const halos:T.Sprite[]=[]
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!,grad=ctx.createRadialGradient(32,32,0,32,32,32)
  grad.addColorStop(0,'white');grad.addColorStop(.28,'#ffffff50');grad.addColorStop(1,'#ffffff00')
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64)
  const sprite=new T.CanvasTexture(canvas)
  function halo(x:number,y:number,z:number,color:string,size:number){
    const h=new T.Sprite(new T.SpriteMaterial({map:sprite,color,blending:T.AdditiveBlending,depthWrite:false,opacity:.58}))
    h.position.set(x,y,z);h.scale.set(size,size*.7,1);scene.add(h);halos.push(h)
  }
  // Hull plates, bow, outriggers and paired engine bells.
  for(let i=-25;i<=22;i++){
    const width=Math.min(14,1.3+(i+25)*.85,10+(22-i)*.54)
    pose(0,i*2)
    box('#101621',0,-4.75,0,width*2,1.3,1.99)
    for(const s of signs){
      box('#253140',s*(width-.55),-4.1,0,1.1,.35,1.96)
      box(ink,s*(width-.5),-3.89,0,.7,.08,1.44)
      if(i%3===0)box('+'+red,s*width,-3.78,0,.13,.06,.64)
    }
  }
  for(const s of signs){
    pose(9*s,37)
    box(ink,0,-3.5,0,4,2,15)
    for(let i=0;i<8;i++)box(alloy,0,-2.5,i*1.6-6,3.8,.4,1.43)
    put(drum,alloy,0,-3.55,7.8,1.9,3,1.9,0,Math.PI/2)
    for(let i=0;i<5;i++)put(drum,i%2?'+#b34c37':ink,0,-3.55,7+i*.52,2,.19,2,0,Math.PI/2)
    halo(9*s,-3.55,47,red,6)
    pose(11*s,28)
    box(ink,0,-4.8,0,3,.72,13,.24*s)
    for(let i=0;i<6;i++)box(alloy,0,-4.4,i*1.3-3,3,.25,.24,.24*s)
  }
  flush()
  // Radiator fins, keel and a recessed array between the two bow passages.
  for(const s of signs){
    pose(0,0)
    box(alloy,s*1.05,-3.88,-43,.32,.5,14)
    box('+'+cold,s*1.05,-3.62,-45,.1,.03,8)
    for(let i=0;i<16;i++){
      pose(s*11,14-i*1.55)
      box(ink,0,-3.94,0,4,.46,1.3,.12*s)
      for(let j=0;j<5;j++)box(alloy,0,-3.65,j*.21-.45,3.8,.13,.09,.12*s)
    }
    pose(s*3,40)
    put(drum,alloy,0,-3.44,0,2.25,10,2.25,0,Math.PI/2)
    for(let k=0;k<6;k++)put(drum,k%2?ink:'+#60d7ff',0,-3.44,3+k*.8,2.32,.42,2.32,0,Math.PI/2)
    halo(s*3,-3.5,48,cold,8)
  }
  for(const z of [-32,-24]){
    pose(-1,z)
    disk(ink,0,1,0,1.85,2)
    for(let j=0;j<4;j++)ring('+#428493',2+j*.15,1.75-j*.28)
    disk(glass,0,2.12,0,1.1,.24)
    for(let j=0;j<8;j++)box(alloy,0,2.25,0,.12,.12,2,j*.39)
  }
  flush()
  // Insulated conduits flank the exposed stairwells.
  for(const [x,z,y] of [[8,12,-1.5],[-10,14,-1.5],[2,-4,1.5]]){
    pose(x,z,0,y)
    for(const s of signs){
      for(let j=0;j<3;j++){
        const r=j===1?.15:.095
        put(drum,j===1?'#94483a':rim,(1.27+.32*j)*s,-.44,0,r,6.78,r,0,-1.107)
        for(let k=-2;k<=2;k++)put(drum,ink,(1.27+.32*j)*s,-.44-k*.55,k*1.1,r+.035,.12,r+.035,0,-1.107)
      }
      for(let k=-1;k<=1;k++){
        box(ink,1.5*s,-.6-k,2*k,1.18,.6,.23)
        box('+#ff5534',1.8*s,-.264-k,2*k,.42,.04,.085)
      }
    }
  }
  // Instrument panels alongside the berths.
  for(const z of [8,10,12]){
    pose(2.55,z)
    box(ink,0,1.12,0,.42,2.24,1.75)
    for(const s of signs){
      box('#727b7a',-.235,1.08,s*.398,.06,1.98,.73)
      box(ink,-.284,1.48,s*.398,.065,.37,.52)
      for(let i=0;i<3;i++)box(alloy,-.31,1.39+i*.09,s*.398,.055,.044,.47)
      box(red,-.31,.84,s*.398,.08,.28,.05)
    }
    box('+'+cold,-.16,2.26,0,.15,.035,.87)
  }
  for(const [x,z,y] of [[-12,8,0],[-4,10,0],[6,0,0],[-12,20,-3]]){
    pose(x,z,0,y)
    box(ink,.55,1.52,0,.55,.69,.077,0,-.28)
    box('+#f3cb7e',.55,1.52,.05,.43,.57,.04,0,-.28)
    for(let i=0;i<5;i++)box(ink,.53,1.4+i*.076,.11-i*.021,.28,.026,.025)
  }
  // Damp prints lead away from the closed medical berth.
  for(let i=0;i<18;i++){
    pose(-10+.29*Math.sin(i*.65)+.16*(i%2?1:-1),10.4-i*.43,.21*Math.cos(i*.65))
    box('#192730',0,.042,0,.138,.008,.215)
    box('#192730',0,.042,.18,.13,.008,.082)
  }
  for(const [x,z,y] of [[-10,6,0],[4,0,0],[-8,18,-3],[8,-14,3]]){
    pose(x,z,0,y)
    box(ink,0,1.36,-.69,1.53,.85,.155)
    box(glass,0,1.36,-.59,1.39,.68,.054)
    for(let i=0;i<32;i++){
      const p=i%13
      const k=p===5?.21:p===6?-.15:.021*Math.sin(i*1.65)
      box('+#86ded0',i*.039-.61,1.36+k,-.55,.041,.035+Math.abs(k),.02)
    }
  }
  flush()
  const gateGeo=new T.BoxGeometry(1,1.95,.16)
  const doorMat=new T.MeshStandardMaterial({color:'#53606b'})
  let count=0
  for(const {x,z,y,id,blocked} of cells.values()){
    const color=id===4?cold:isStair(id)?'#ffb251':colors[id]??red
    pose(x,z,0,y)
    if(isStair(id)){
      for(let j=0;j<5;j++){
        box(ink,0,.3-j*.2,-.8+j*.4,2,.26,.4)
        box(alloy,0,.44-j*.2,-.8+j*.4,1.95,.028,.38)
        box('+#ffb357',0,.46-j*.2,-.64+j*.4,1.55,.02,.036)
      }
      for(const s of signs){
        box(alloy,.89*s,.14,0,.1,1.2,2.24,0,.464)
        box('+#ffc178',.89*s,.77,0,.08,.05,2.24,0,.464)
      }
      continue
    }
    box('#101720',0,-.55,0,2,1.04,2)
    box('#455363',0,-.04,0,1.964,.08,1.964)
    box('#374453',0,.007,0,1.78,.015,1.78)
    for(const s of signs){
      for(const t of signs)box('#151f27',s*.81,.017,t*.81,.075,.016,.075)
      box(ink,.71*s,.018,0,.032,.012,1.28)
    }
    if(id===8||id===0||id===7||id===14||id===12){
      for(let i=0;i<12;i++)box('#14212b',0,.02,i*.13-.72,1.07,.01,.067)
      for(const s of signs)box(alloy,.28*s,.028,0,.055,.014,1.6)
    }
    if(id===12&&blocked){
      disk(ink,0,.62,0,.92,1.24)
      disk(alloy,0,1.27,0,.88,.12)
      disk(shadow,0,1.34,0,.75,.05)
      for(let j=0;j<10;j++){
        pose(x,z,j*Math.PI/5,y)
        box(rim,.12,1.38,.41,.19,.052,.53,.27)
        box('+#ec5531',0,.56,.91,.08,.75,.038)
      }
      disk(ink,0,1.42,0,.22,.21)
      ring('+#ffb879',1.38,.75)
    }else if(id===13&&blocked){
      disk(alloy,0,.46,0,.88,.92)
      disk(ink,0,.95,0,.81,.11)
      put(orb,'+#529acc',0,1.62,0,.48,.48,.48)
      for(let j=0;j<3;j++)put(hoop,'+#9fe6ff',0,1.62,0,.67+j*.12,.17,.67+j*.12,.7*j,.36+j*.12)
    }else if(id===4&&x===-4||id===6&&x===-12){
      box(ink,0,.43,0,1.9,.86,1.44)
      box(pearl,0,.86,0,1.8,.22,1.41)
      box(glass,0,1,0,1.55,.21,1.14)
      put(orb,'#51858c',0,1.08,0,.77,.32,.54)
      for(const s of signs)box(alloy,s*.72,1.11,0,.19,.35,1.21)
      box('+'+cold,0,.76,.73,1.33,.048,.03)
      if(z!==10)box(ink,0,1.29,0,.11,.29,1.14)
    }else if(id===1&&x===-12){
      disk(alloy,0,.26,0,.78,.52)
      disk(glass,0,1.13,0,.67,1.5)
      for(let j=0;j<4;j++)ring('+#74a898',.6+.4*j,.68)
      disk(rim,0,1.96,0,.76,.18)
    }else if(id===5&&blocked){
      box(ink,0,.4,0,.55,.8,.55)
      box(pearl,0,.85,0,1.7,.1,1.36)
      disk(red,.32,1,0,.12,.23)
      box('#bdb89a',-.25,.92,.16,.38,.015,.53,.2)
      for(const s of signs)box(alloy,0,.31,.8*s,.9,.62,.34)
    }else if(id===7&&blocked){
      for(let j=0;j<2;j++){
        box('#927052',0,.49+j,0,1.62,.96,1.49)
        for(const s of signs)box(ink,s*.56,.49+j,0,.13,1,1.52)
      }
    }
    for(const [a,b] of directions){
      const other=cell(x+a,z+b)
      if(other)continue
      const angle=Math.atan2(-a,-b)
      pose(x+a*.5,z+b*.5,angle,y)
      const high=b<0?2.54:b>0?.48:1.35
      box(ink,0,high*.5-.4,0,2.06,high+.8,.21)
      box('#536372',0,high*.48,.105,1.81,high*.79,.085)
      box(alloy,0,high,.035,2,.1,.33)
      for(const s of signs)box('#263443',s*.87,high*.5,.14,.18,high,.16)
      box('+'+color,0,.13,.18,1.33,.03,.025)
      if(b<0){
        box(ink,0,1.39,.17,1.58,1.07,.08)
        box(glass,0,1.4,.225,1.39,.82,.055)
        box('+'+color,0,2.19,.25,1.31,.064,.11)
        if((x+z)%4===0)halo(x,y+2.17,z-.65,color,2.9)
        for(let i=0;i<5;i++)box('+'+(i===2?red:color),-.6+i*.14,.71,.24,.078,.046,.035)
        if(id===0||id===7||id===8){
          for(let j=0;j<3;j++)put(drum,j===1?'#a23f32':alloy,0,1.17+j*.24,.31,.095,2,.095,0,0,Math.PI/2)
        }else if(id!==3){
          for(let j=0;j<4;j++)box('#213847',0,1.14+j*.16,.28,1.14,.083,.05)
        }
      }
    }
    if(++count%20===0)flush()
  }
  flush()
  for(const gate of doors){
    const {x,z,rot}=gate
    const y=cell(x,z)!.y
    pose(x,z,rot*Math.PI/2,y)
    for(const s of signs){
      const jambHeight=rot&&s<0?.44:1.96
      box(alloy,s*1.07,jambHeight/2,0,.14,jambHeight,.29)
      box('+'+red,s*1.07,jambHeight,0,.14,.13,.33)
      const g=new T.Group()
      const door=new T.Mesh(gateGeo,doorMat)
      g.add(door)
      const stripe=new T.Mesh(new T.BoxGeometry(.86,.06,.18),new T.MeshBasicMaterial({color:red}))
      g.add(stripe)
      // All trim and chevrons retract with the shutter, including both faces.
      for(const up of signs){
        const slash=new T.Mesh(new T.BoxGeometry(.28,.044,.19),new T.MeshBasicMaterial({color:'#f9ce87'}))
        slash.position.set(.13*s,.37+up*.08,0)
        slash.rotation.z=-s*up*.65;g.add(slash)
      }
      g.rotation.y=rot*Math.PI/2;g.position.set(x,y+1,z)
      scene.add(g);gates.push({g,gate,side:s})
    }
  }
  flush()
  for(const [x,z,label] of [[0,12,'CRYO  /  07'],[6,4,'↓  ENG'],[-8,10,'↓  CARGO'],[2,0,'↑  RADIO'],[-8,-6,'BIO  /  02'],[0,-36,'BRIDGE'],[6,16,'TURBINE'],[4,30,'REACTOR'],[0,-20,'OBS  /  A']] as const){
    mark(label,x,cell(x,z)!.y+.044,z,3.3,'#c8d1c9')
  }
  for(const note of records)halo(note.x,cell(note.x,note.z)!.y+1.6,note.z,'#fff2ad',1.4)
  // Distinct silhouettes: ion coil, terrarium, dish and navigation globe.
  const movers:T.Group[]=[]
  const status:T.MeshBasicMaterial[]=[]
  const glowCanvas=document.createElement('canvas')
  glowCanvas.width=glowCanvas.height=128
  const g=glowCanvas.getContext('2d')!
  const gradient=g.createRadialGradient(64,64,0,64,64,64)
  gradient.addColorStop(0,'#ffffffff')
  gradient.addColorStop(1,'#ffffff00')
  g.fillStyle=gradient
  g.fillRect(0,0,128,128)
  const falloff=new T.CanvasTexture(glowCanvas)
  colors.forEach((c,i)=>{
    const [x,z]=stations[i]
    base=cell(x,z)!.y
    pose(x,z)
    const emitter=new T.MeshBasicMaterial({color:c})
    const mover=new T.Group()
    mover.position.set(x,base+1.52,z)
    movers.push(mover)
    status.push(emitter)
    scene.add(mover)
    const pool=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial({map:falloff,color:c,transparent:true,opacity:.36,blending:T.AdditiveBlending,depthWrite:false}))
    pool.position.set(x,base+.04,z)
    pool.rotation.x=-Math.PI/2
    scene.add(pool)
    disk(ink,0,.026,0,1.73,.02)
    ring('+'+c,.054,1.57)
    disk(shadow,0,.16,0,1.18,.32,plate)
    disk(rim,0,.33,0,1.07,.15,plate)
    disk(ink,0,.47,0,.95,.18)
    disk('+'+c,0,.58,0,.94,.045)
    disk(pearl,0,.69,0,1.04,.17)
    disk(ink,0,.79,0,.85,.07)
    for(let j=0;j<12;j++) {
      pose(x,z,j*Math.PI/6)
      box(c,0,.063,-1.34,.19,.015,.11)
      box(alloy,0,.49,-.93,.11,.21,.08)
    }
    pose(x,z)
    const signal=new T.Mesh(hoop,emitter)
    signal.position.set(x,base+.825,z)
    signal.scale.setScalar(.79)
    scene.add(signal)
    if(i===0) {
      disk('+'+c,0,1.52,0,.47,1.41)
      disk(pearl,0,2.24,0,.88,.18)
      disk(ink,0,2.37,0,.71,.12)
      disk('+'+c,0,2.45,0,.43,.04)
      for(let j=0;j<6;j++) {
        pose(x,z,j*Math.PI/3)
        box(alloy,0,1.5,-.72,.15,1.42,.16)
        box(pearl,0,1.5,-.81,.07,1.04,.03)
        const coil=new T.Mesh(hoop,new T.MeshBasicMaterial({color:ice}))
        coil.position.y=(j-2.5)*.19
        coil.scale.set(.6,1,.6)
        mover.add(coil)
      }
    } else if(i===1) {
      disk('#534540',0,.85,0,.73,.11)
      for(let j=0;j<13;j++) {
        pose(x,z,j*2.4)
        const s=j/13
        put(orb,['#b7fd57','#36cc84','#46ebbf'][j%3],0,1.16+.42*s,-.39+.29*s,.18,.55,.095,0,-1.15+s)
      }
      put(orb,'+#ffe189',0,1.97,0,.16,.17,.16)
      const dome=new T.Mesh(new T.CapsuleGeometry(.8,.72,8,24),new T.MeshPhongMaterial({color:c,transparent:true,opacity:.17,depthWrite:false}))
      dome.position.set(x,base+1.25,z)
      scene.add(dome)
      for(let j=0;j<5;j++) {
        const node=new T.Mesh(orb,emitter)
        node.scale.setScalar(.045)
        node.position.set(Math.sin(j*1.25)*.66,Math.cos(j*2)*.24,Math.cos(j*1.25)*.66)
        mover.add(node)
      }
    } else if(i===2) {
      disk(rim,0,1.14,0,.21,.67)
      const dish=new T.Group()
      dish.rotation.x=.58
      mover.add(dish)
      const bowl=new T.Mesh(new T.SphereGeometry(.93,32,12,0,Math.PI*2,Math.PI*.56,Math.PI*.44),new T.MeshStandardMaterial({color:pearl,side:T.DoubleSide}))
      bowl.scale.y=.57
      bowl.position.y=.35
      dish.add(bowl)
      const lip=new T.Mesh(hoop,emitter)
      lip.position.y=.25
      lip.scale.setScalar(.92)
      dish.add(lip)
      const rod=new T.Mesh(drum,new T.MeshStandardMaterial({color:alloy}))
      rod.scale.set(.06,.73,.06)
      rod.position.y=.22
      dish.add(rod)
      const tip=new T.Mesh(orb,emitter)
      tip.position.y=.62
      tip.scale.setScalar(.13)
      dish.add(tip)
    } else {
      const globe=new T.Mesh(new T.IcosahedronGeometry(.66,1),new T.MeshBasicMaterial({color:c,wireframe:true}))
      mover.add(globe)
      const core=new T.Mesh(new T.IcosahedronGeometry(.61,1),new T.MeshStandardMaterial({color:'#197bae',flatShading:true}))
      mover.add(core)
      const orbit=new T.Mesh(hoop,emitter)
      orbit.rotation.z=.51
      mover.add(orbit)
      for(const s of signs) {
        box(ink,3*s,.64,-2.36,2.65,1.22,.84)
        box(rim,3*s,1.21,-2.36,2.76,.14,.94)
        box(glass,3*s,1.6,-2.69,2.27,.85,.09,0,-.25)
        for(let j=0;j<6;j++) box('+'+c,3*s+j*.29-.73,1.29,-2.14,.18,.035,.15)
      }
    }
    flush()
  })
  return (t:number,done:Set<number>)=>{
    for(const {g,gate,side} of gates){
      const {x,z,open}=gate
      g.visible=open<.999
      g.scale.x=Math.max(.001,1-open)
      const offset=side*.5*(1+open)
      g.position.x=x+offset*Math.cos(g.rotation.y);g.position.z=z-offset*Math.sin(g.rotation.y)
    }
    halos.forEach((h,i)=>h.material.opacity=.52+.09*Math.sin(t*5+i))

    movers.forEach((m,i)=>{
      const active=done.has(i)
      status[i].color.set(active?'#7bffc2':colors[i])
      m.rotation.y=i===2?Math.sin(t*.69)*.78:t*(active?1.26:.62)
      if(i!==2) m.position.y=cell(...stations[i] as [number,number])!.y+1.53+Math.sin(t*2+i)*.095
      if(i===3) m.position.y+=.21
    })
  }
}
