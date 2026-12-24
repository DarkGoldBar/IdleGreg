import type {Catalog} from '../contracts/content.ts'
import type {World} from '../contracts/state.ts'
import type {Queries,Acquisition,MachineView} from '../contracts/queries.ts'
import type {ItemId,QuestId} from '../contracts/model.ts'
import type {Result} from '../contracts/commands.ts'
import {held,Rejection,fail} from './inventory.ts'
import {planCraft,available} from './crafting.ts'
import {validateLink} from './pipes.ts'
import {open,rewardPending} from './quests.ts'
import {plantedCrop} from './planter.ts'
import {matches} from '../content/compiler.ts'
import {matchTagNames} from '../content/tagSearch.ts'
import {item,label} from '../content/labels.ts'
export function result<T>(f:()=>T):Result<T>{try{return{ok:true,value:f()}}catch(e){if(e instanceof Rejection)return{ok:false,error:e.fault};throw e}}
export function queries(c:Catalog,current:()=>World,pinned:()=>readonly ItemId[],tracked:()=>readonly QuestId[],creative=false):Queries{
 const visible=(id:string)=>{const r=c.recipes[id as keyof typeof c.recipes];return r&&available(current(),r,creative)}
 const get=(id:keyof typeof c.recipes)=>{const r=c.recipes[id];if(!r)fail('NOT_FOUND',id);if(!visible(id))fail('LOCKED',id);return r}
 return {
 search(text,offset=0,limit=60){
 const q=text.trim().toLowerCase()
 const tags=q.startsWith('#')?matchTagNames(c,q.slice(1)):null
 const exact=tags?.filter(tag=>tag.rank===0)
 const tagged=tags?new Set((exact?.length?exact:tags).flatMap(tag=>c.tags[tag.id]??[])):null
 return (Object.keys(c.items) as ItemId[]).filter(id=>tagged?tagged.has(id):label(id).toLowerCase().includes(q)||id.toLowerCase().includes(q)).map(id=>({id,held:held(current(),id),pinned:pinned().includes(id),canCraft:(c.producers[id]??[]).some(r=>visible(r)&&c.recipes[r]?.kind==='hand'&&result(()=>planCraft(current(),c,c.recipes[r]!,undefined,creative)).ok)})).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||label(a.id).localeCompare(label(b.id),'zh-CN')).slice(offset,offset+Math.min(200,limit))},
 sources(id){const a:Acquisition[]=(c.producers[id]??[]).filter(visible).map(recipe=>({kind:'recipe',recipe}));for(const d of Object.values(c.devices)){if(!d)continue;if(d.handler==='autoOre'&&current().progress.eras.includes('era:bronze')&&c.ores.some(o=>o.ore===id))a.push({kind:'gather',device:d.id});if(d.generator?.output.item===id||((d.handler==='randomOre'||d.handler==='sampleOre')&&c.ores.some(o=>o.raw===id&&(!o.era||current().progress.eras.includes(o.era)))))a.push({kind:'gather',device:d.id});if(d.handler==='planter'||d.handler==='hopperPlanter')for(const cr of Object.values(c.crops))if(cr?.drops.some(s=>s.item===id))a.push({kind:'gather',device:d.id,crop:cr.id})}if(id==='item:sugar_cane'&&current().progress.eras.includes('era:bronze'))a.push({kind:'market',item:id});return a},
 uses(id){return [...new Set((c.consumers[id]??[]).filter(visible))]},
 processes(device){return (c.byDevice[device]??[]).filter(visible)},
 recipe(id,choices){return result(()=>{const r=get(id);const p=r.kind==='hand'?result(()=>planCraft(current(),c,r,choices,creative)):null;return {definition:structuredClone(r),candidates:r.inputs.map(n=>(Object.keys(c.items) as ItemId[]).filter(i=>matches(n.match,i,c))),issues:p&&!p.ok?[p.error]:[],canCraft:!!p?.ok}})},
 previewCraft(id,choices){return result(()=>planCraft(current(),c,get(id),choices,creative))},
 previewLink(l,replacing){return result(()=>{validateLink(current(),c,l,replacing);return null})},
 quests(){const w=current();return Object.values(c.quests).filter(q=>!!q).map(q=>({id:q!.id,status:w.progress.done.includes(q!.id)?'done':open(w,c,q!.id)?'open':'closed',tracked:tracked().includes(q!.id),rewardPending:rewardPending(w,c,q!.id),rewardClaimed:w.progress.claimed.includes(q!.id),requirements:q!.needs.map((n,i)=>({index:i,held:(Object.keys(c.items) as ItemId[]).reduce((a,id)=>a+(matches(n.match,id,c)?held(w,id):0),0),required:n.count,met:w.progress.met[q!.id]?.includes(i)??false}))}))},
 machine(id){return result(()=>{const m=current().nodes[id];if(!m)fail('NOT_FOUND',id);const r=m.runtime;let status:MachineView['status']='idle',progress:number|null=null,burning=false
 if(r.kind==='cobble')status=m.slots['out.0']?'ready':'working'
 if(r.kind==='planter'||r.kind==='hopperPlanter'){const crop=plantedCrop(c,m);status=r.harvest?r.kind==='planter'?'ready':'blocked':crop?'working':'idle';progress=crop?Math.min(1,r.elapsedMc/crop.growthMc):null}
 if(r.kind==='furnace'){burning=!!r.batch&&r.batch.remainingMc>0&&(r.fuelMc>0||!!m.slots['fuel.0']);status=r.batch?.phase==='blocked'?'blocked':r.batch?burning?'working':'waitingFuel':!m.slots['in.0']?'waitingInput':m.slots['fuel.0']||r.fuelMc?'idle':'waitingFuel';const rec=r.batch?c.recipes[r.batch.recipe]:null;if(rec?.kind==='furnace')progress=1-r.batch!.remainingMc/rec.durationMc}
 if(r.kind==='process'){const rec=r.batch?c.recipes[r.batch.recipe]:null;if(rec?.kind==='process'){progress=1-r.batch!.remainingMc/rec.durationMc;status=r.batch!.phase==='blocked'?'blocked':rec.steamPerMc&&!(m.fluids?.steam?.amount)?'waitingFuel':'working'}else status='waitingInput'}
 if(r.kind==='boiler'){burning=r.fuelMc>0;status=r.dry?'waitingInput':burning?'working':'waitingFuel';progress=r.fuelTotalMc?r.fuelMc/r.fuelTotalMc:null}
 if(r.kind==='pump')status='working'
 if(r.kind==='autoOre'){status=m.slots['sample.0']?'working':'waitingInput';progress=r.elapsedMc/20}
 return {node:id,device:m.device,burning,status,slots:structuredClone(m.slots),progress}})}
 }
}
