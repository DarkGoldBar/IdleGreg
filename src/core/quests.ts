import type {Catalog} from '../contracts/content.ts'
import type {World} from '../contracts/state.ts'
import type {ItemId,QuestId} from '../contracts/model.ts'
import type {GameEvent} from '../contracts/commands.ts'
import {held,addedIds} from './inventory.ts'
import {matches} from '../content/compile.ts'
export const open=(w:World,c:Catalog,id:QuestId)=>!!c.quests[id]&&!w.progress.done.includes(id)&&c.quests[id]!.after.every(q=>w.progress.done.includes(q))
export function settle(w:World,before:World,c:Catalog,events:GameEvent[]){
 const increased=new Set([...addedIds(w)].filter(i=>held(w,i)>held(before,i)))
 for(const id of increased){const count=(w.bag.counts[id]??0)-(before.bag.counts[id]??0);if(count>0)events.push({type:'bagAdded',cargo:{kind:'stack',stack:{item:id,count}}});for(const t of Object.values(w.bag.tools))if(t?.item===id&&!before.bag.tools[t.id])events.push({type:'bagAdded',cargo:{kind:'tool',tool:{...t}}})}
 if(!increased.size)return
 const index=new Map<ItemId,Set<QuestId>>()
 for(const q of Object.values(c.quests)){if(!q||!open(w,c,q.id))continue;for(const n of q.needs)for(const id of Object.keys(c.items) as ItemId[])if(matches(n.match,id,c)){if(!index.has(id))index.set(id,new Set());index.get(id)!.add(q.id)}}
 const queue=new Set<QuestId>();for(const id of increased)for(const q of index.get(id)??[])queue.add(q)
 while(queue.size){const id=queue.values().next().value!;queue.delete(id);if(!open(w,c,id))continue;const q=c.quests[id]!;const met=new Set(w.progress.met[id]??[])
 q.needs.forEach((n,i)=>{if(Object.keys(c.items).reduce((a,k)=>a+(matches(n.match,k as ItemId,c)?held(w,k as ItemId):0),0)>=n.count)met.add(i)})
 w.progress.met[id]=[...met];if(met.size===q.needs.length){w.progress.done.push(id);events.push({type:'questDone',quest:id});if(q.unlock&&!w.progress.eras.includes(q.unlock)){w.progress.eras.push(q.unlock);events.push({type:'eraOpened',era:q.unlock})}for(const next of c.dependents[id]??[])if(open(w,c,next))queue.add(next)}}
}
