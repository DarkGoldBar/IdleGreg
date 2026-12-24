import type {Catalog,RecipeDef} from '../contracts/content.ts'
import type {Machine,World} from '../contracts/state.ts'
import type {GameEvent} from '../contracts/commands.ts'
import type {ReadView,Stack} from '../contracts/model.ts'
import {available} from './crafting.ts'
import {matches} from '../content/compiler.ts'
import {nextInt} from './random.ts'
import {fill,drain,fluidAmount,fluidRoom} from './fluids.ts'
import {remove,put,room,putBatch} from './slots.ts'
type Proc=ReadView<Extract<RecipeDef,{kind:'process'}>>
const catalysts=(c:Catalog,m:Machine,r:Proc)=>(r.catalysts??[]).every(n=>c.devices[m.device]!.slots.filter(s=>s.group==='mold').reduce((a,s)=>{const st=m.slots[s.id];return a+(st&&matches(n.match,st.item,c)?st.count:0)},0)>=n.count)
function allocate(c:Catalog,m:Machine,r:Proc){
 const slots=c.devices[m.device]!.slots.filter(s=>s.group==='in'),take:Record<string,number>={}
 for(const n of [...r.inputs].sort((a,b)=>Number(!!b.match.item)-Number(!!a.match.item))){let left=n.count
  for(const s of slots){const st=m.slots[s.id];if(!st||!matches(n.match,st.item,c))continue;const q=Math.min(left,st.count-(take[s.id]??0));if(q){take[s.id]=(take[s.id]??0)+q;left-=q}if(!left)break}
  if(left)return null
 }
 return take
}
export function produceAdvanced(w:World,c:Catalog,m:Machine,events:GameEvent[],creative=false){
 const r=m.runtime,d=c.devices[m.device]!
 if(r.kind==='pump'){fill(m,'water','water',Math.min(120,fluidRoom(c,m,'water','water')));return}
 if(r.kind==='autoOre'){const o=c.ores.find(o=>o.raw===m.slots['sample.0']?.item&&(!o.era||w.progress.eras.includes(o.era)));if(!o){r.elapsedMc=0;return}r.elapsedMc=Math.min(20,r.elapsedMc+4);if(r.elapsedMc===20&&putBatch(c,m,'out',[{item:o.ore,count:1}]))r.elapsedMc=0;return}
 if(r.kind==='boiler'){
  if(!r.fuelMc){if(r.dry)r.dry=0;const f=m.slots['fuel.0'];const value=f?c.items[f.item]?.fuelMc??0:0;if(!value){r.dry=0;return}remove(m,'fuel.0',1);r.fuelMc=r.fuelTotalMc=value}
  const n=Math.min(4,r.fuelMc),amount=n*d.steamRate!
  r.fuelMc-=n
  if(fluidAmount(m,'water')<amount){r.dry++;if(r.dry===1)events.push({type:'boilerWarning',node:m.id});return}
  if(r.dry>=15){events.push({type:'exploded',node:m.id});return}
  r.dry=0;drain(m,'water',amount);fill(m,'steam','steam',Math.min(amount,fluidRoom(c,m,'steam','steam')));return
 }
 if(r.kind!=='process')return
 let budget=4
 while(budget>0||r.batch?.remainingMc===0){
  if(r.batch&&r.batch.remainingMc===0){
   const rec=c.recipes[r.batch.recipe] as Proc
   if(rec.fluidOutput&&fluidRoom(c,m,rec.fluidOutput.fluid,rec.fluidOutput.fluid)<rec.fluidOutput.amount){r.batch.phase='blocked';return}
   const outs=d.slots.filter(s=>s.role==='output')
   if(outs.length>1){if(r.batch.products.some((st,i)=>!outs[i]||room(c,m,outs[i],st.item)<st.count)){r.batch.phase='blocked';return}r.batch.products.forEach((st,i)=>put(m,outs[i].id,st))}
   else if(!putBatch(c,m,'out',r.batch.products)){r.batch.phase='blocked';return}
   if(rec.fluidOutput)fill(m,rec.fluidOutput.fluid,rec.fluidOutput.fluid,rec.fluidOutput.amount)
   r.batch=null
  }
  if(!budget)return
  if(!r.batch){let inputs:Record<string,number>|null=null
   const rec=(c.byDevice[m.device]??[]).map(id=>c.recipes[id]!).find((rec):rec is Proc=>rec.kind==='process'&&available(w,rec,creative)&&catalysts(c,m,rec)&&(!rec.steamPerMc||fluidAmount(m,'steam')>=rec.steamPerMc)&&!!(inputs=allocate(c,m,rec)))
   if(!rec||!inputs)return
   const products:Stack[]=rec.outputs.map(x=>({...x}));for(const st of rec.chanceOutputs??[])if(nextInt(w,10000)<st.chanceBps)products.push({item:st.item,count:st.count})
   r.batch={recipe:rec.id,locked:Object.entries(inputs as Record<string,number>).map(([s,n])=>remove(m,s,n)),products,remainingMc:rec.durationMc,phase:'working'}
  }
  const rec=c.recipes[r.batch.recipe] as Proc
  if(!catalysts(c,m,rec))return
  const n=Math.min(budget,r.batch.remainingMc,rec.steamPerMc?Math.floor(fluidAmount(m,'steam')/rec.steamPerMc):budget)
  if(!n)return
  if(rec.steamPerMc)drain(m,'steam',n*rec.steamPerMc)
  r.batch.remainingMc-=n;budget-=n
  if(!r.batch.remainingMc)r.batch.phase='blocked'
 }
}
