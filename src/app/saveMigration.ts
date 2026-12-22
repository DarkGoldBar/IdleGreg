import type {Catalog} from '../contracts/content.ts'
import type {Payload} from '../contracts/state.ts'
import type {SaveDocument} from '../contracts/session.ts'
import {device,item,quest,tag} from '../content/catalog.ts'
import {validatePayload} from '../core/invariants.ts'
import {advanceTracked,open,recheckQuests} from '../core/quests.ts'
import {SEED_SLOT,SOIL_SLOT} from '../core/planter.ts'
import type {CropId,ItemId} from '../contracts/model.ts'

const legacyItems=new Set([item('water_tap'),item('lava_tap')])
const hammerAliases:Partial<Record<ItemId,ItemId>>={
 [item('smith_hammer')]:item('iron_hammer'),
 [item('bronze_smith_hammer')]:item('bronze_hammer'),
 [item('wrought_iron_smith_hammer')]:item('wrought_iron_hammer'),
 [item('steel_smith_hammer')]:item('steel_hammer')
}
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
  // v2.0 initially split bronze and steam and had two hammers per metal.
  // Rewrite only those old IDs; never remove tools or reset production.
  const progress=p.world.progress,hammer=quest('bronze_hammer'),coke=quest('coke_oven')
  if(c.tags[tag('hammers')]&&c.quests[hammer]&&(!progress.unifiedHammer||progress.eras.includes('era:steam')||Object.values(p.world.bag.tools).some(t=>t&&hammerAliases[t.item]))){
   progress.eras=[...new Set(progress.eras.map(e=>e==='era:steam'?'era:bronze':e))]
   for(const tool of Object.values(p.world.bag.tools))if(tool&&hammerAliases[tool.item])tool.item=hammerAliases[tool.item]!
   p.ui.pins=[...new Set(p.ui.pins.map(id=>hammerAliases[id]??id))]
   for(const [key,value] of Object.entries(p.ui.panes))if(key.startsWith('tasks:chapters:era:steam')){
    const next=key.replace('tasks:chapters:era:steam','tasks:chapters:era:bronze')
    if(!p.ui.panes[next])p.ui.panes[next]=value
    delete p.ui.panes[key]
   }
   const before=structuredClone(p.world)
   // A previously completed coke oven already passed the material-processing
   // stage; do not retroactively block that save if its last hammer broke.
   if(progress.done.includes(coke)&&!progress.done.includes(hammer)){
    progress.done.push(hammer);progress.met[hammer]=[0]
   }
   if(progress.eras.includes('era:bronze')&&open(p.world,c,hammer)){
    // The new first task takes the place of the former first main task.
    if(p.ui.tracked.includes(coke))p.ui.tracked=p.ui.tracked.filter(q=>q!==coke)
    if(!p.ui.tracked.includes(hammer))p.ui.tracked.push(hammer)
   }
   // Record possession and recheck the lowered tin-dust requirement.
   recheckQuests(p.world,c,[])
   p.ui.tracked=advanceTracked(c,p.world,p.ui.tracked,before)
   progress.unifiedHammer=true
  }
  // The new coke-oven prerequisites must not send an established factory
  // backwards. Replace an old pinned, now-locked coke task with its preparation.
  const clay=quest('clay'),cokeBricks=quest('coke_bricks')
  if(c.quests[clay]&&c.quests[cokeBricks]&&c.quests[coke]?.after.includes(cokeBricks)&&progress.eras.includes('era:bronze')){
   if(progress.done.includes(coke)){
    const missing=[clay,cokeBricks].filter(id=>!progress.done.includes(id))
    if(missing.length){
     const before=structuredClone(p.world)
     for(const id of missing){progress.done.push(id);progress.met[id]=c.quests[id]!.needs.map((_,i)=>i)}
     p.ui.tracked=advanceTracked(c,p.world,p.ui.tracked,before)
    }
   }else if(!progress.highest?.[cokeBricks]||p.ui.tracked.includes(coke)&&!open(p.world,c,coke)){
    const before=structuredClone(p.world),wasPinned=p.ui.tracked.includes(coke)
    // Old saves did not record the new requirements. Existing blocks prove
    // the player already made the bricks and clay used to produce them.
    const blocks=p.world.bag.counts[item('coke_bricks')]??0
    if(blocks){
     const highest=progress.highest??={}
     highest[clay]=[Math.max(highest[clay]?.[0]??0,1)]
     const prior=highest[cokeBricks]??[];highest[cokeBricks]=[Math.max(prior[0]??0,4),Math.max(prior[1]??0,blocks)]
    }
    recheckQuests(p.world,c,[])
    if(wasPinned&&!progress.done.includes(coke)&&!open(p.world,c,coke)){
     p.ui.tracked=p.ui.tracked.filter(id=>id!==coke)
     const next=[hammer,clay,cokeBricks].find(id=>open(p.world,c,id))
     if(next&&!p.ui.tracked.includes(next))p.ui.tracked.push(next)
    }
    p.ui.tracked=advanceTracked(c,p.world,p.ui.tracked,before)
   }
  }
  return validatePayload(p,c)?p:null
 }catch{return null}
}
