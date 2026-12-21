import type {Catalog} from '../contracts/content.ts'
import type {Payload} from '../contracts/state.ts'
import type {SaveDocument} from '../contracts/session.ts'
import {device,item} from '../content/catalog.ts'
import {validatePayload} from '../core/invariants.ts'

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
   }
  }
  for(const id of legacyItems)delete p.world.bag.counts[id]
  p.ui.pins=[...new Set(p.ui.pins.map(id=>legacyItems.has(id)?item('cobble_gen'):id))]
  return validatePayload(p,c)?p:null
 }catch{return null}
}
