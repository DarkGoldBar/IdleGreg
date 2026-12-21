import type {Catalog} from '../contracts/content.ts'
import type {World} from '../contracts/state.ts'
import type {ItemId,QuestId} from '../contracts/model.ts'
import type {GameEvent} from '../contracts/commands.ts'
import {held,addedIds,add,fail} from './inventory.ts'
import {matches} from '../content/compile.ts'
export const open=(w:World,c:Catalog,id:QuestId)=>!!c.quests[id]&&!w.progress.done.includes(id)&&w.progress.eras.includes(c.quests[id]!.chapter)&&c.quests[id]!.after.every(q=>w.progress.done.includes(q))
export const rewardPending=(w:World,c:Catalog,id:QuestId)=>!!c.quests[id]?.rewards.length&&w.progress.done.includes(id)&&!w.progress.claimed.includes(id)

function finish(w:World,c:Catalog,id:QuestId,events:GameEvent[]){
 const q=c.quests[id]!
 w.progress.done.push(id);events.push({type:'questDone',quest:id})
 if(q.unlock&&!w.progress.eras.includes(q.unlock)){w.progress.eras.push(q.unlock);events.push({type:'eraOpened',era:q.unlock})}
}

export function completeQuest(w:World,c:Catalog,id:QuestId,events:GameEvent[]){
 const q=c.quests[id];if(!q)fail('NOT_FOUND',id)
 if(q.needs.length)fail('WRONG_ACTION',id)
 if(w.progress.done.includes(id))fail('NOT_READY',id)
 if(!open(w,c,id))fail('LOCKED',id)
 finish(w,c,id,events)
}

export function claimQuest(w:World,c:Catalog,id:QuestId,events:GameEvent[]){
 const q=c.quests[id];if(!q)fail('NOT_FOUND',id)
 if(!rewardPending(w,c,id))fail('NOT_READY',id)
 for(const s of q.rewards)add(w,c,s)
 w.progress.claimed.push(id);events.push({type:'questRewardClaimed',quest:id})
}

// Only automatic tracking waits for rewards; task completion and unlocks remain unchanged.
function readyToTrack(w:World,c:Catalog,id:QuestId):boolean{
 const ancestorsSettled=(q:QuestId):boolean=>c.quests[q]!.after.every(a=>w.progress.done.includes(a)&&!rewardPending(w,c,a)&&ancestorsSettled(a))
 return (open(w,c,id)||rewardPending(w,c,id))&&ancestorsSettled(id)
}

/** Keep unclaimed rewards pinned and respect manual unpins until a different main task becomes trackable. */
export function advanceTracked(c:Catalog,w:World,tracked:readonly QuestId[],before?:World):QuestId[]{
 const next=[...new Set(tracked.filter(id=>!!c.quests[id]&&(!w.progress.done.includes(id)||rewardPending(w,c,id))))]
 for(const q of Object.values(c.quests))if(q?.line==='main'&&readyToTrack(w,c,q.id)&&(!before||!readyToTrack(before,c,q.id))&&!next.includes(q.id))next.push(q.id)
 return next
}

export function settle(w:World,before:World,c:Catalog,events:GameEvent[]){
 const increased=new Set([...addedIds(w)].filter(i=>held(w,i)>held(before,i)))
 for(const id of increased){const count=(w.bag.counts[id]??0)-(before.bag.counts[id]??0);if(count>0)events.push({type:'bagAdded',cargo:{kind:'stack',stack:{item:id,count}}});for(const t of Object.values(w.bag.tools))if(t?.item===id&&!before.bag.tools[t.id])events.push({type:'bagAdded',cargo:{kind:'tool',tool:{...t}}})}
 const queue=new Set<QuestId>()
 const enqueueSuccessors=(id:QuestId)=>{for(const next of c.dependents[id]??[])if(open(w,c,next))queue.add(next)}
 const enqueueEra=(era:string)=>{for(const q of Object.values(c.quests))if(q?.chapter===era&&open(w,c,q.id))queue.add(q.id)}
 for(const e of events){if(e.type==='questDone')enqueueSuccessors(e.quest);else if(e.type==='eraOpened')enqueueEra(e.era)}
 if(!increased.size&&!queue.size)return
 const index=new Map<ItemId,Set<QuestId>>()
 for(const q of Object.values(c.quests)){if(!q||!open(w,c,q.id))continue;for(const n of q.needs)for(const id of Object.keys(c.items) as ItemId[])if(matches(n.match,id,c)){if(!index.has(id))index.set(id,new Set());index.get(id)!.add(q.id)}}
 for(const id of increased)for(const q of index.get(id)??[])queue.add(q)
 while(queue.size){const id=queue.values().next().value!;queue.delete(id);if(!open(w,c,id))continue;const q=c.quests[id]!;if(!q.needs.length)continue;const met=new Set(w.progress.met[id]??[])
 q.needs.forEach((n,i)=>{if(Object.keys(c.items).reduce((a,k)=>a+(matches(n.match,k as ItemId,c)?held(w,k as ItemId):0),0)>=n.count)met.add(i)})
 w.progress.met[id]=[...met];if(met.size===q.needs.length){const eras=w.progress.eras.length;finish(w,c,id,events);enqueueSuccessors(id);if(q.unlock&&w.progress.eras.length!==eras)enqueueEra(q.unlock)}}
}
