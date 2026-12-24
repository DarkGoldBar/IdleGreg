import type {World,Machine} from '../contracts/state.ts'
import type {Catalog,SlotDef} from '../contracts/content.ts'
import type {Stack,SlotRef,ItemId,ReadView} from '../contracts/model.ts'
import {matches} from '../content/compiler.ts'
import {available} from './crafting.ts'
import {fail,positive} from './inventory.ts'
export function getSlot(w:World,c:Catalog,ref:SlotRef){const m=w.nodes[ref.node];if(!m)fail('NOT_FOUND',ref.node);const d=c.devices[m.device]!,s=d.slots.find(s=>s.id===ref.slot);if(!s)fail('NOT_FOUND',ref.slot);return {m,d,s}}
export function compatible(c:Catalog,m:Machine,s:ReadView<SlotDef>,id:ItemId,automatic=false,w?:World,creative=false){const i=c.items[id];if(!i||i.kind==='tool'||(automatic&&s.role==='output'))return false;if(s.accepts&&!s.accepts.some(x=>matches(x,id,c)))return false
 if(s.role==='fuel')return !!i.fuelMc&&(m.runtime.kind!=='boiler'||id!=='item:lava_bucket')
 if(s.role==='sample')return c.ores.some(o=>o.raw===id&&(!w||!o.era||w.progress.eras.includes(o.era)))
 if((m.runtime.kind==='furnace'||m.runtime.kind==='process')&&s.role==='input')return (c.byDevice[m.device]??[]).some(r=>{const x=c.recipes[r]!;return (!w||available(w,x,creative))&&(s.group==='mold'?x.catalysts??[]:x.inputs).some(n=>matches(n.match,id,c))})
 return true}
export function room(c:Catalog,m:Machine,s:ReadView<SlotDef>,id:ItemId){const st=m.slots[s.id];return compatible(c,m,s,id)&&(!st||st.item===id)?s.capacity-(st?.count??0):0}
export function put(m:Machine,slot:string,s:Stack){positive(s.count);const old=m.slots[slot];if(old&&old.item!==s.item)fail('REJECTED_ITEM',s.item);m.slots[slot]={item:s.item,count:(old?.count??0)+s.count}}
export function remove(m:Machine,slot:string,n:number):Stack{positive(n);const old=m.slots[slot];if(!old||old.count<n)fail('SLOT_EMPTY',slot,n,old?.count??0);const result={item:old.item,count:n};m.slots[slot]=old.count===n?null:{item:old.item,count:old.count-n};return result}
export function putBatch(c:Catalog,m:Machine,group:string,stacks:readonly Stack[]){const clone={...m,slots:structuredClone(m.slots)};const slots=c.devices[m.device]!.slots.filter(s=>s.group===group);for(const st of stacks){let n=st.count;for(const s of [...slots].sort((a,b)=>Number(!!clone.slots[b.id])-Number(!!clone.slots[a.id]))){const q=Math.min(n,room(c,clone,s,st.item));if(q>0){put(clone,s.id,{item:st.item,count:q});n-=q}if(!n)break}if(n)return false}m.slots=clone.slots;return true}
