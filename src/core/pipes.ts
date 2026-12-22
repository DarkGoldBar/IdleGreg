import type {World} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {Link} from '../contracts/commands.ts'
import type {EdgeId} from '../contracts/model.ts'
import {fail,take,add} from './inventory.ts'
export function validateLink(w:World,c:Catalog,l:Link,replacing?:EdgeId){
 const from=w.nodes[l.from.node],to=w.nodes[l.to.node];if(!from||!to)fail('NOT_FOUND')
 const a=c.devices[from.device]!.ports.find(p=>p.id===l.from.port),b=c.devices[to.device]!.ports.find(p=>p.id===l.to.port)
 if(!a||!b)fail('BAD_PORT');if(a.direction!=='out'||b.direction!=='in'||from.id===to.id)fail('BAD_DIRECTION')
 const mat=c.items[l.material];if(!mat||mat.kind!=='pipe'||mat.medium!==a.medium||a.medium!==b.medium)fail('MEDIUM_MISMATCH')
 if(a.medium==='fluid'){const x=c.devices[from.device]!.tanks?.find(t=>t.id===a.group),y=c.devices[to.device]!.tanks?.find(t=>t.id===b.group);if(!x?.accepts.some(f=>y?.accepts.includes(f)))fail('MEDIUM_MISMATCH')}
 if(Object.values(w.edges).some(e=>e&&e.id!==replacing&&e.from.node===from.id&&e.from.port===a.id&&e.to.node===to.id&&e.to.port===b.id))fail('DUPLICATE_EDGE')
 if(w.edges[replacing!]?.material!==l.material&&(w.bag.counts[l.material]??0)<1)fail('PIPE_REQUIRED',l.material,1,w.bag.counts[l.material]??0)
}
export function disconnect(w:World,c:Catalog,id:EdgeId){const e=w.edges[id];if(!e)fail('NOT_FOUND',id);add(w,c,{item:e.material,count:1});delete w.edges[id];for(const map of [w.rotation.lastEdge,w.rotation.lastSender])for(const k of Object.keys(map))if(map[k]===id)delete map[k]}
export function connect(w:World,c:Catalog,l:Link,replacing?:EdgeId){const old=replacing?w.edges[replacing]:undefined;if(replacing&&!old)fail('NOT_FOUND',replacing);validateLink(w,c,l,replacing);if(old?.material!==l.material){if(old)add(w,c,{item:old.material,count:1});take(w,{item:l.material,count:1})}const id=replacing??(`e:${w.next.edge++}` as EdgeId);w.edges[id]={id,from:{...l.from},to:{...l.to},material:l.material};return id}
