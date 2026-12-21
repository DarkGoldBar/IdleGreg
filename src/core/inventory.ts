import type {World} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {ItemId,Stack,ToolId} from '../contracts/model.ts'
import type {Fault,ErrorCode} from '../contracts/commands.ts'
export class Rejection extends Error{constructor(public fault:Fault){super(fault.code)}}
export function fail(code:ErrorCode,subject?:string,need?:number,have?:number):never{throw new Rejection({code,subject,need,have})}
export function positive(n:number){if(!Number.isSafeInteger(n)||n<1)fail('INVALID');return n}
export const held=(w:World,id:ItemId)=> (w.bag.counts[id]??0)+Object.values(w.bag.tools).filter(t=>t?.item===id).length
export function take(w:World,s:Stack){positive(s.count);const old=w.bag.counts[s.item]??0;if(old<s.count)fail('MISSING_INPUT',s.item,s.count,old);if(old===s.count)delete w.bag.counts[s.item];else w.bag.counts[s.item]=old-s.count}
const additions=new WeakMap<World,Set<ItemId>>()
export const addedIds=(w:World)=>additions.get(w)??new Set<ItemId>()
export function add(w:World,c:Catalog,s:Stack){positive(s.count);const def=c.items[s.item];if(!def)fail('NOT_FOUND',s.item);if(def.kind==='tool'){for(let i=0;i<s.count;i++){const id=`t:${w.next.tool++}` as ToolId;w.bag.tools[id]={id,item:s.item,durability:def.maxDurability}}}else{const n=(w.bag.counts[s.item]??0)+s.count;if(!Number.isSafeInteger(n))fail('OVERFLOW',s.item);w.bag.counts[s.item]=n}let ids=additions.get(w);if(!ids){ids=new Set();additions.set(w,ids)}ids.add(s.item)}
export function wear(w:World,id:ToolId,amount:number){const t=w.bag.tools[id];if(!t)fail('TOOL_REQUIRED',id);if(t.durability<amount)fail('TOOL_WORN',t.item);t.durability-=amount;if(t.durability===0)delete w.bag.tools[id]}
