import type {World,Machine} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {GameCommand} from '../contracts/commands.ts'
import type {ItemId,Stack} from '../contracts/model.ts'
import {add,fail,positive} from './inventory.ts'
import {remove} from './slots.ts'
import {rollOre} from './random.ts'

/** Counted collection removes exactly the requested item; legacy unqualified collection remains supported. */
export function collectMachine(w:World,c:Catalog,m:Machine,cmd:Extract<GameCommand,{type:'collect'}>){
 const r=m.runtime
 const target=cmd.item
 const count=cmd.count
 if((target===undefined)!==(count===undefined))fail('INVALID')
 if(count!==undefined)positive(count)
 const wanted=(stocks:readonly Stack[])=>{
  const available=stocks.reduce((n,s)=>n+(!target||s.item===target?s.count:0),0)
  if(!available)fail('NOT_READY')
  if(count!==undefined&&count>available)fail('SLOT_EMPTY',target,count,available)
  return count??available
 }
 if(r.kind==='cobble'){
  const s=m.slots['out.0'];if(!s)fail('NOT_READY')
  add(w,c,remove(m,'out.0',wanted([s])));return
 }
 if(r.kind==='planter'){
  const harvest=r.harvest;if(!harvest)fail('NOT_READY')
  if(!target){for(const s of harvest)add(w,c,s);r.harvest=null;r.elapsedMc=0;return}
  let left=wanted(harvest)
  const remaining:Stack[]=[]
  for(const s of harvest){
   const n=s.item===target?Math.min(left,s.count):0
   if(n){add(w,c,{item:s.item,count:n});left-=n}
   if(s.count>n)remaining.push({item:s.item,count:s.count-n})
  }
  r.harvest=remaining.length?remaining:null
  if(!r.harvest)r.elapsedMc=0
  return
 }
 if(r.kind==='hopperPlanter'){
  const stocks=c.devices[m.device]!.slots.filter(s=>s.role==='output'&&m.slots[s.id]).map(s=>[s.id,m.slots[s.id]!] as [string,Stack])
  let left=wanted(stocks.map(([,s])=>s))
  for(const [id,s] of stocks){
   if(target&&s.item!==target)continue
   const n=Math.min(left,s.count)
   if(n){add(w,c,remove(m,id,n));left-=n}
  }
  return
 }
 if(r.kind==='sampleOre'||r.kind==='randomOre'){
  const id:ItemId|undefined=r.kind==='randomOre'?r.nextOre??rollOre(w,c):m.slots['sample.0']?.item
  if(!id)fail('NOT_READY')
  wanted([{item:id,count:1}])
  add(w,c,{item:id,count:1})
  if(r.kind==='randomOre')r.nextOre=rollOre(w,c)
  return
 }
 fail('WRONG_ACTION')
}
