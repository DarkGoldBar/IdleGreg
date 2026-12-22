import type {Catalog,Fluid} from '../contracts/content.ts'
import type {Machine,World,Pipe} from '../contracts/state.ts'
import type {GameEvent} from '../contracts/commands.ts'
export const fluidAmount=(m:Machine,id:string)=>m.fluids?.[id]?.amount??0
export function fluidRoom(c:Catalog,m:Machine,id:string,f:Fluid){const t=c.devices[m.device]?.tanks?.find(x=>x.id===id),old=m.fluids?.[id];return t?.accepts.includes(f)&&(!old||old.fluid===f)?t.capacity-(old?.amount??0):0}
export function fill(m:Machine,id:string,f:Fluid,n:number){if(n>0)(m.fluids??={})[id]={fluid:f,amount:fluidAmount(m,id)+n}}
export function drain(m:Machine,id:string,n:number){const old=m.fluids?.[id];if(old&&n>0)m.fluids![id]=old.amount>n?{...old,amount:old.amount-n}:null}
export function transportFluids(w:World,c:Catalog,events:GameEvent[]){
 const edges=Object.values(w.edges).filter((e):e is Pipe=>!!e&&((mat)=>mat?.kind==='pipe'&&mat.medium==='fluid')(c.items[e.material])).sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)))
 const remaining=new Map<string,number>(),reserved=new Map<string,{fluid:Fluid,amount:number}>(),band=new Map<string,number>(),moves=new Map<string,{e:Pipe,source:string,target:string,fluid:Fluid,amount:number}>()
 for(const e of edges){const mat=c.items[e.material]!;if(mat.kind==='pipe')band.set(e.id,mat.unitsPerTick)}
 // Round robin each available mB, with snapshot reservations (no same-tick pass-through).
 let moved=true
 const groups=new Map<string,Pipe[]>()
 for(const e of edges){const key=e.from.node+'/'+e.from.port;const g=groups.get(key)??[];g.push(e);groups.set(key,g)}
 while(moved){moved=false
  for(const [key,list] of groups){const last=list.findIndex(e=>e.id===w.rotation.lastEdge[key])
   for(let j=1;j<=list.length;j++){const e=list[(last+j)%list.length];if(!band.get(e.id))continue
    const a=w.nodes[e.from.node]!,b=w.nodes[e.to.node]!,p=c.devices[a.device]!.ports.find(p=>p.id===e.from.port)!,q=c.devices[b.device]!.ports.find(p=>p.id===e.to.port)!,f=a.fluids?.[p.group]
    if(!f)continue;const src=a.id+'/'+p.group,dst=b.id+'/'+q.group,left=remaining.get(src)??f.amount,res=reserved.get(dst)
    if(!left||res&&res.fluid!==f.fluid||fluidRoom(c,b,q.group,f.fluid)<=(res?.amount??0))continue
    // With one path, transfer in a single chunk.
    const n=list.length===1?Math.min(left,band.get(e.id)!,fluidRoom(c,b,q.group,f.fluid)-(res?.amount??0)):1
    remaining.set(src,left-n);reserved.set(dst,{fluid:f.fluid,amount:(res?.amount??0)+n});band.set(e.id,band.get(e.id)!-n);w.rotation.lastEdge[key]=e.id
    const m=moves.get(e.id);if(m)m.amount+=n;else moves.set(e.id,{e,source:p.group,target:q.group,fluid:f.fluid,amount:n});moved=true;break
   }
  }
 }
 for(const m of moves.values())drain(w.nodes[m.e.from.node]!,m.source,m.amount)
 for(const m of moves.values()){fill(w.nodes[m.e.to.node]!,m.target,m.fluid,m.amount);events.push({type:'fluidTransferred',edge:m.e.id,tick:w.tick+1})}
}
