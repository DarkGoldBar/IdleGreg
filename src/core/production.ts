import type {World,Machine} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import {matches} from '../content/compiler.ts'
import {available} from './crafting.ts'
import {harvest} from './random.ts'
import {putBatch,remove} from './slots.ts'
import {plantedCrop} from './planter.ts'
export function produce(w:World,c:Catalog,m:Machine,creative=false){
 const d=c.devices[m.device]!,r=m.runtime
 if(r.kind==='cobble'){const g=d.generator!;if((m.slots['out.0']?.count??0)>=64)return;r.elapsedMc+=4;while(r.elapsedMc>=g.everyMc){if(!putBatch(c,m,'out',[g.output]))break;r.elapsedMc-=g.everyMc}return}
 if(r.kind==='planter'||r.kind==='hopperPlanter'){const crop=plantedCrop(c,m);if(crop&&r.harvest===null){r.elapsedMc=Math.min(crop.growthMc,r.elapsedMc+4);if(r.elapsedMc>=crop.growthMc)r.harvest=harvest(w,c,crop.id)}if(r.kind==='hopperPlanter'&&r.harvest&&putBatch(c,m,'out',r.harvest)){r.harvest=null;r.elapsedMc=0}return}
 if(r.kind!=='furnace')return
 let budget=4
 while(budget>0){
  if(r.batch&&r.batch.remainingMc===0){if(!putBatch(c,m,'out',r.batch.products)){r.batch.phase='blocked';return}r.batch=null}
  if(!r.batch){const input=m.slots['in.0'];if(!input)return;const rec=(c.byDevice[m.device]??[]).map(x=>c.recipes[x]!).find(x=>x.kind==='furnace'&&available(w,x,creative)&&matches(x.inputs[0].match,input.item,c)&&input.count>=x.inputs[0].count);if(!rec||rec.kind!=='furnace')return;if(!r.fuelMc&&!m.slots['fuel.0'])return;r.batch={recipe:rec.id,locked:[remove(m,'in.0',rec.inputs[0].count)],products:rec.outputs.map(x=>({...x})),remainingMc:rec.durationMc,phase:'working'}}
  if(!r.fuelMc){const f=m.slots['fuel.0'];if(!f)return;const value=c.items[f.item]?.fuelMc??0;if(!value)return;remove(m,'fuel.0',1);r.fuelMc=value;r.fuelTotalMc=value}
  const n=Math.min(budget,r.fuelMc,r.batch.remainingMc);budget-=n;r.fuelMc-=n;r.batch.remainingMc-=n
  if(!r.batch.remainingMc){if(!putBatch(c,m,'out',r.batch.products)){r.batch.phase='blocked';return}r.batch=null}
 }
}
