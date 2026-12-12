import {chromium} from 'playwright'
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const p=await b.newPage({viewport:{width:1200,height:760}})
p.on('pageerror',console.error)
p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
try {
 p.setDefaultTimeout(45000)
 await p.goto(process.env.GAME_URL||'http://localhost:5173')
 await p.locator('#task small').waitFor()
 await p.setViewportSize({width:390,height:700})
 await p.mouse.move(88,612);await p.mouse.down();await p.mouse.move(88,539)
 await p.waitForFunction(()=>Number(document.querySelector('#me').getAttribute('cy'))<4.2)
 await p.mouse.up()
 const move=async(x,z)=>{
  await p.evaluate(([x,z])=>new Promise((resolve,reject)=>{
   const start=performance.now()
   let held=''
   const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}))
   key('keydown','ShiftLeft')
   function frame(){
    if(performance.now()-start>55000||document.querySelector('#panel[open]'))return reject(new Error('Stopped at '+document.querySelector('#me').outerHTML))
    const alert=document.querySelector('#danger')
    if(!alert.hidden&&/segueix · [1-6] m/.test(alert.textContent)){
     key('keydown','Space');key('keyup','Space')
    }
    const me=document.querySelector('#me')
    const dx=x-Number(me.getAttribute('cx')),dz=z-Number(me.getAttribute('cy'))
    const next=Math.abs(dx)>.22?(dx>0?'KeyD':'KeyA'):Math.abs(dz)>.22?(dz>0?'KeyS':'KeyW'):''
    if(held!==next){
     key('keyup',held)
     if(next)key('keydown',next)
     held=next
    }
    if(!next){key('keyup','ShiftLeft');resolve()}
    else requestAnimationFrame(frame)
   }
   frame()
  }),[x,z])
 }
 const paths=[
  [[0,4],[8,4],[8,30],[4,30]],
  [[-6,30],[-6,20],[-10,20],[-10,-2]],
  [[-10,0],[2,0],[2,-12],[6,-12]],
  [[2,-12],[2,-38],[0,-38]]
 ]
 for(const [index,steps] of [[0,2,3,3,3,4,6,7],[1,1,1,5,2,2,2,2],[],[8,4,5,9,10,11,7,3]].entries()){
  for(const [x,z] of paths[index]){
   await move(x,z)
   console.log('Reached',x,z)
  }
  if(!index)await p.click('#act')
  else await p.keyboard.press('e')
  await p.waitForSelector('.bz-console')
  await p.evaluate(steps=>{
   const buttons=document.querySelectorAll('.bz-work button')
   for(const i of steps)buttons[i].click()
   document.querySelectorAll('.bz-work input').forEach((input,i)=>{
    input.value=String(5-i);input.dispatchEvent(new Event('input'))
   })
  },steps)
  await p.waitForSelector('.bz-console',{state:'detached'})
  console.log('Mission',index+1,'passed')
  if(!index){
    await p.reload();await p.waitForSelector('#task small')
    await p.setViewportSize({width:640,height:400})
  }
 }
 await p.waitForSelector('#panel[open]')
} finally {await b.close()}
