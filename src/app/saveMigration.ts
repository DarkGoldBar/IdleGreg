import type {Catalog} from '../contracts/content.ts'
import type {Payload} from '../contracts/state.ts'
import type {SaveDocument} from '../contracts/session.ts'
import {device,item} from '../content/catalog.ts'
import {validatePayload} from '../core/invariants.ts'
import {advanceTracked} from '../core/quests.ts'
import {SEED_SLOT,SOIL_SLOT} from '../core/planter.ts'
import type {CropId,ItemId} from '../contracts/model.ts'

const legacyItems=new Set([item('water_tap'),item('lava_tap')])
const legacyDevices=new Map([[device('water_tap'),'waterTap'],[device('lava_tap'),'lavaTap']])

/** The two old taps are now built into the original cobblestone generator. */
export function readPayload(doc:SaveDocument|null,c:Catalog):Payload|null{
 if(!doc||doc.format!=='IdleGreg'||doc.schema!==1||doc.contentVersion!==c.version)return null
 try{
  const p=structuredClone(doc.data)
  for(const m of Object.values(p.world.nodes)){
   if(!m)continue
   const legacyKind=legacyDevices.get(m.device)
   if(legacyKind){
    if(m.runtime.kind!==legacyKind||Object.keys(m.slots).length)return null
    delete p.world.nodes[m.id];delete p.ui.positions[m.id]
   }else if(m.runtime.kind==='chest'){
    for(const [slot,st] of Object.entries(m.slots))if(st&&legacyItems.has(st.item))m.slots[slot]=null
   }else if(m.runtime.kind==='planter'||m.runtime.kind==='hopperPlanter'){
    // Existing M1.2.1 saves stored the two planted inputs directly on runtime.
    const r=m.runtime as typeof m.runtime & {crop?:CropId|null;soil?:ItemId|null}
    if(m.slots[SEED_SLOT]===undefined&&m.slots[SOIL_SLOT]===undefined){
     if((r.crop===undefined||r.soil===undefined)||!!r.crop!==!!r.soil||r.crop&&!c.crops[r.crop])return null
     m.slots[SEED_SLOT]=r.crop?{item:c.crops[r.crop]!.seed,count:1}:null
     m.slots[SOIL_SLOT]=r.soil?{item:r.soil,count:1}:null
     delete r.crop;delete r.soil
    }
   }
  }
  for(const id of legacyItems)delete p.world.bag.counts[id]
  p.ui.pins=[...new Set(p.ui.pins.map(id=>legacyItems.has(id)?item('cobble_gen'):id))]
  // M1.1 had no claim history or automatic main-task tracking.
  if(p.world.progress.claimed===undefined){
   p.world.progress.claimed=[]
   p.ui.tracked=advanceTracked(c,p.world,p.ui.tracked)
  }
  return validatePayload(p,c)?p:null
 }catch{return null}
}
