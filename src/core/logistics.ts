import type {World,Machine,Pipe} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {GameEvent} from '../contracts/commands.ts'
import type {ItemId} from '../contracts/model.ts'
import {compatible,put,remove} from './slots.ts'
const order=(s:string)=>Number(s.split(':').at(-1))
function cycle<T>(arr:T[],key:(v:T)=>string,last?:string){const i=arr.findIndex(v=>key(v)===last);return i<0?arr:[...arr.slice(i+1),...arr.slice(0,i+1)]}
export function transport(w:World,c:Catalog,events:GameEvent[],creative=false){
 const edges=Object.values(w.edges).filter((e):e is Pipe=>!!e&&((mat)=>mat?.kind==='pipe'&&mat.medium==='item')(c.items[e.material])).sort((a,b)=>order(a.id)-order(b.id));if(!edges.length)return
 const remaining:Record<string,number>={},reserved:Record<string,{item:ItemId,count:number}>={},band:Record<string,number>={}
 const groups=new Map<string,Pipe[]>()
 for(const e of edges){const key=e.from.node+'/'+e.from.port;const mat=c.items[e.material];band[e.id]=mat?.kind==='pipe'?mat.unitsPerTick:0;if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(e)}
 const moves:{e:Pipe,source:string,target:string,item:ItemId}[]=[]
 const request=(e:Pipe,dry=false)=>{
  if(!band[e.id])return false;const a=w.nodes[e.from.node]!,b=w.nodes[e.to.node]!,ad=c.devices[a.device]!,bd=c.devices[b.device]!,p=ad.ports.find(p=>p.id===e.from.port)!,q=bd.ports.find(p=>p.id===e.to.port)!
  const key=e.from.node+'/'+p.id;const slots=cycle(ad.slots.filter(s=>s.group===p.group),s=>s.id,w.rotation.lastSlot[key])
  for(const s of slots){const st=a.slots[s.id];if(!st)continue;const k=a.id+'/'+s.id;const left=remaining[k]??st.count;if(!left)continue
   for(const t of bd.slots.filter(s=>s.group===q.group)){const dest=b.id+'/'+t.id,old=b.slots[t.id],res=reserved[dest];if((old&&old.item!==st.item)||(res&&res.item!==st.item)||!compatible(c,b,t,st.item,true,w,creative)||(old?.count??0)+(res?.count??0)>=t.capacity)continue
    if(dry)return true;remaining[k]=left-1;reserved[dest]={item:st.item,count:(res?.count??0)+1};band[e.id]--;moves.push({e,source:s.id,target:t.id,item:st.item});w.rotation.lastEdge[key]=e.id;w.rotation.lastSlot[key]=s.id;w.rotation.lastSender[b.id+'/'+q.group]=e.id;return true
   }
  }return false
 }
 // One successful proposal per output per round. Competing target groups
 // choose the next eligible sender after the saved cursor, then re-plan.
 const keys=[...groups.keys()].sort((a,b)=>order(a.split('/')[0])-order(b.split('/')[0])||a.localeCompare(b))
 const targetKey=(e:Pipe)=>{const m=w.nodes[e.to.node]!,p=c.devices[m.device]!.ports.find(p=>p.id===e.to.port)!;return m.id+'/'+p.group}
 let progress=true
 while(progress){
  progress=false
  const waiting=new Set(keys)
  while(waiting.size){
   const proposals=new Map<string,Pipe[]>()
   for(const k of waiting){const e=cycle(groups.get(k)!,x=>x.id,w.rotation.lastEdge[k]).find(x=>request(x,true));if(!e)continue;const target=targetKey(e);if(!proposals.has(target))proposals.set(target,[]);proposals.get(target)!.push(e)}
   let moved=false
   for(const [target,list] of proposals){const ordered=list.sort((a,b)=>order(a.id)-order(b.id));const last=w.rotation.lastSender[target];const next=ordered.findIndex(e=>order(e.id)>order(last??'e:0'));const first=next<0?0:next
    for(const e of [...ordered.slice(first),...ordered.slice(0,first)]){const k=e.from.node+'/'+e.from.port;if(waiting.has(k)&&request(e)){waiting.delete(k);moved=true;progress=true;break}}
   }
   if(!moved)break
  }
 }
 for(const m of moves)remove(w.nodes[m.e.from.node]!,m.source,1)
 for(const m of moves)put(w.nodes[m.e.to.node]!,m.target,{item:m.item,count:1})
 const merged=new Map<string,Extract<GameEvent,{type:'transferred'}>>()
 for(const m of moves){const key=m.e.id+'/'+m.item;let ev=merged.get(key);if(!ev){ev={type:'transferred',edge:m.e.id,stack:{item:m.item,count:0},tick:w.tick+1};merged.set(key,ev)}ev.stack.count++}
 events.push(...merged.values())
}
