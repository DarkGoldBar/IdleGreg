import {computed,ref} from 'vue'
import type {ItemId,ReadView} from '../contracts/model.ts'
import type {Inventory} from '../contracts/state.ts'
import type {Hand} from './hand.ts'

function availableCounts(bag:ReadView<Inventory>,hand:Hand|null){
 const counts=new Map<ItemId,number>()
 for(const [id,count] of Object.entries(bag.counts))if(count)counts.set(id as ItemId,count)
 for(const tool of Object.values(bag.tools))if(tool)counts.set(tool.item,(counts.get(tool.item)??0)+1)
 if(hand)counts.set(hand.item,Math.max(0,(counts.get(hand.item)??0)-hand.count))
 return counts
}

/** Notify only when unreserved stock increases, not when an item is acquired into the hand. */
export function useInventoryNotices(){
 const timestamps=ref<Partial<Record<ItemId,number>>>({})
 const latest=computed(()=>Object.values(timestamps.value).reduce<number|undefined>((max,at)=>at===undefined?max:Math.max(max??at,at),undefined))
 const timers=new Map<ItemId,ReturnType<typeof setTimeout>>()
 let previous:Map<ItemId,number>|null=null
 function mark(id:ItemId){
  const at=Date.now()
  timestamps.value[id]=at
  const timer=timers.get(id);if(timer!==undefined)clearTimeout(timer)
  timers.set(id,setTimeout(()=>{delete timestamps.value[id];timers.delete(id)},2000))
 }
 function sync(bag:ReadView<Inventory>,hand:Hand|null){
  const next=availableCounts(bag,hand)
  if(previous)for(const [id,count] of next)if(count>(previous.get(id)??0))mark(id)
  previous=next
 }
 function reset(bag?:ReadView<Inventory>,hand:Hand|null=null){
  for(const timer of timers.values())clearTimeout(timer)
  timers.clear();timestamps.value={};previous=bag?availableCounts(bag,hand):null
 }
 return {timestamps,latest,sync,reset}
}
