export const isStair=(id:number)=>id===9||id===10||id===11
export const stations=[[4,32],[-10,-4],[8,-12],[0,-40]]
export const names=['Sala de màquines','Hidroponia','Ràdio','Pont','Criogènia','Menjador','Infermeria','Càrrega','Passadís','Escala de popa','Escala mèdica','Escala de proa','Turbines','Observatori','Galeria auxiliar']
export const colors=['#ff944e','#78e0ad','#ef8291','#93e5ff']
export const records=[
 {x:-4,z:10,title:'Càpsula 07',text:'El vidre és calent. A dins hi ha la teva polsera, encara cordada. Al registre de sortida només hi consta una hora. Demà a les 03.17.'},
 {x:-12,z:20,title:'Caixa negra',text:'03.12 h. Vam tallar el corrent. Els cops a la comporta van continuar. Dos de curts i un de llarg. És el senyal que fèiem servir de petits.'},
 {x:-12,z:8,title:'Informe mèdic',text:'Sis tripulants. Set polsos. El setè imita el meu amb un retard de tres segons. He deixat el sensor al passadís.'},
 {x:6,z:0,title:'Nota sota la tassa',text:'Si sents la meva veu per ràdio, pregunta’m quin dia és. Si et dic que és demà, no em deixis entrar.'}
]
export type Cell={x:number,z:number,y:number,id:number,blocked:boolean}
export const cells=new Map<number,Cell>()
const key=(x:number,z:number)=>Math.round(x/2)+64*Math.round(z/2)
export const cell=(x:number,z:number)=>cells.get(key(x,z))
function room(id:number,l:number,r:number,a:number,b:number,y=0){
 for(let x=l;x<=r;x+=2)for(let z=a;z<=b;z+=2){
  const blocked=stations.some(([u,v])=>x===u&&z===v)||records.some(p=>p.x===x&&p.z===z)
    ||(id===12&&x===4&&(z===16||z===22))||(id===13&&x===0&&z===-22)
    ||(id===4&&x===-4)||(id===7&&x===-6&&z===18)||(id===3&&z===-42)
    ||(id===6&&x===-12)||(id===5&&x===4&&z===2)||(id===1&&x===-12&&z<0)
  cells.set(key(x,z),{x,z,id,y,blocked})
 }
}
room(4,-4,2,8,12)
room(8,0,0,6,6)
room(5,0,8,0,4)
room(8,8,8,6,8)
room(12,2,10,16,22,-3)
room(8,8,8,24,28,-3)
room(14,-6,-6,24,30,-3)
room(14,-4,-2,30,30,-3)
room(0,0,8,30,36,-3)
room(8,-4,0,20,20,-3)
room(7,-12,-6,18,22,-3)
room(6,-12,-8,6,10)
room(8,-10,-10,2,4)
room(1,-12,-6,-6,0)
room(8,-4,-2,0,0)
room(8,2,2,-16,-8,3)
room(2,6,10,-14,-10,3)
room(8,4,4,-12,-12,3)
room(14,8,8,-20,-16,3)
room(14,6,6,-20,-20,3)
room(14,-6,-6,4,8)
room(14,-6,-2,4,4)
room(13,-4,4,-22,-18,3)
room(14,-4,-4,-34,-24,3)
room(8,2,2,-34,-24,3)
room(14,-2,0,-28,-28,3)
room(3,-4,4,-42,-36,3)
for(const [id,x,z,h] of [[9,8,10,0],[10,-10,12,0],[11,2,-6,3]]){
 for(let i=0;i<3;i++)room(id,x,x,z+i*2,z+i*2,h-i-.5)
}
export function height(x:number,z:number){
 const c=cell(x,z)!
 return isStair(c.id)?c.y+(c.z-z)*.5:c.y
}
export const doors=[
 [0,7,0],[8,5,0],[-10,5,0],[-10,1,0],[1,20,1],[-5,20,1],[-5,0,1],
 [2,-17,0],[5,-12,1],[8,29,0],[-1,30,1],[2,-35,0],[-4,-35,0]
].map(([x,z,rot])=>({x,z,rot,open:0}))
export function approach(dt:number,actors:{x:number,z:number}[]){
 for(const gate of doors){
  const wanted=actors.some(p=>{
   const dx=Math.abs(p.x-gate.x),dz=Math.abs(p.z-gate.z)
   return (gate.rot?dz:dx)<1.32&&(gate.rot?dx:dz)<(gate.open>.8?3.15:2.65)
  })
  gate.open=Math.min(1,Math.max(0,gate.open+dt*(wanted?5:-2.7)))
 }
}
export function fitsDoors(x:number,z:number){
 for(const d of doors){
  const a=Math.abs(x-d.x),b=Math.abs(z-d.z)
  const lateral=d.rot?b:a
  if((d.rot?a:b)<.49&&lateral<1.38&&lateral+.38>d.open*1.005)return false
 }
 return true
}
export function valid(x:number,z:number){
 const c=cell(x,z)
 if(!c||c.blocked)return false
 for(const a of [-.38,.38])for(const b of [-.38,.38]){
  const n=cell(x+a,z+b)
  if(!n||n.blocked||Math.abs(n.y-c.y)>1.01)return false
 }
 return true
}
export const directions=[[2,0],[-2,0],[0,2],[0,-2]]
// The same floor plan drives navigation, collision, geometry and the chart.
export function route(start:Cell,goal:number[]){
 const queue=[start],prev=new Map<Cell,Cell>()
 prev.set(start,start)
 for(const c of queue){
  if(c.x===goal[0]&&c.z===goal[1]){
   const path=[c]
   while(path[0]!==start)path.unshift(prev.get(path[0])!)
   return path
  }
  for(const [a,b] of directions){
   const n=cell(c.x+a,c.z+b)
   if(!n||prev.has(n)||Math.abs(c.y-n.y)>1.01)continue
   if(n.blocked&&(n.x!==goal[0]||n.z!==goal[1]))continue
   queue.push(n);prev.set(n,c)
  }
 }
 return []
}
export function chart(){
 return [...cells.values()].map(({x,y,z,id,blocked})=>'<rect x="'+(x-1)+'" y="'+(z-1)+'" width="2.04" height="2.04" fill="'+(isStair(id)?'#ffd18d':blocked?'#293240':y>0?'#668596':y<0?'#82504c':'#495967')+'"/>').join('')
}
