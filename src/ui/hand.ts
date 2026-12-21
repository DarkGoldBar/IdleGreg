import type {ItemId} from '../contracts/model.ts'
import type {ReadView} from '../contracts/model.ts'
import type {Inventory} from '../contracts/state.ts'
export interface Hand {item:ItemId;count:number}
export function amount(bag:ReadView<Inventory>,id:ItemId){return (bag.counts[id]??0)+Object.values(bag.tools).filter(t=>t?.item===id).length}
/** Left takes one stack (up to 64); right takes the rounded-up half of that stack. */
export function takeQuantity(available:number,half=false):number{
 const stack=Math.max(0,Math.min(64,available));return half?Math.ceil(stack/2):stack
}
export function placeQuantity(held:number,half=false):number{return half?Math.ceil(held/2):held}
export function chooseHand(bag:ReadView<Inventory>,id:ItemId,half=false):Hand|null{
 const count=takeQuantity(amount(bag,id),half);return count?{item:id,count}:null
}
export function clampHand(bag:ReadView<Inventory>,hand:Hand|null):Hand|null{
 if(!hand)return null;const count=Math.min(hand.count,amount(bag,hand.item));return count<=0?null:count===hand.count?hand:{item:hand.item,count}
}
export function useHand(hand:Hand|null,count:number):Hand|null{
 if(!hand||hand.count<=count)return null;return {...hand,count:hand.count-count}
}
export function acquireHand(bag:ReadView<Inventory>,previous:Hand|null,id:ItemId,count:number):Hand|null{
 return clampHand(bag,{item:id,count:Math.min(64,count+(previous?.item===id?previous.count:0))})
}
