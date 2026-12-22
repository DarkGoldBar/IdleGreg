import type {Catalog} from '../contracts/content.ts'
import type {Payload} from '../contracts/state.ts'
import {compatible} from './slots.ts'
const int=(n:unknown,lo=0)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=lo
const finite=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)
export function validatePayload(p:Payload,c:Catalog):boolean{try{
 const w=p.world;if(!int(w.tick)||!int(w.randomState,1)||w.randomState>0xffffffff||!int(w.next.node,1)||!int(w.next.edge,1)||!int(w.next.tool,1))return false
 for(const [id,n] of Object.entries(w.bag.counts)){const d=c.items[id as keyof typeof c.items];if(!d||d.kind==='tool'||!int(n,1))return false}
 for(const [id,t] of Object.entries(w.bag.tools)){if(!t||id!==t.id||!/^t:[1-9]\d*$/.test(id)||Number(id.slice(2))>=w.next.tool)return false;const d=c.items[t.item];if(!d||d.kind!=='tool'||!int(t.durability,1)||t.durability>d.maxDurability)return false}
 for(const [id,m] of Object.entries(w.nodes)){if(!m||id!==m.id||!/^n:[1-9]\d*$/.test(id)||Number(id.slice(2))>=w.next.node)return false;const d=c.devices[m.device],pos=p.ui.positions[m.id];if(!d||d.handler!==m.runtime.kind||!pos||!finite(pos.x)||!finite(pos.y)||Object.keys(m.slots).length!==d.slots.length)return false
 for(const s of d.slots){const st=m.slots[s.id];if(st===undefined||st!==null&&(!int(st.count,1)||st.count>s.capacity||!compatible(c,m,s,st.item)))return false}
 if(Object.keys(m.fluids??{}).length!==(d.tanks?.length??0))return false
 for(const t of d.tanks??[]){const f=m.fluids?.[t.id];if(f===undefined||f!==null&&(!t.accepts.includes(f.fluid)||!int(f.amount,1)||f.amount>t.capacity))return false}
 const r=m.runtime
 if(r.kind==='autoOre'&&!int(r.elapsedMc))return false
 if(r.kind==='boiler'&&(!int(r.fuelMc)||!int(r.fuelTotalMc)||r.fuelMc>r.fuelTotalMc||!int(r.dry)))return false
 if(r.kind==='process'&&r.batch){const rec=c.recipes[r.batch.recipe];if(!rec||rec.kind!=='process'||rec.device!==m.device||!int(r.batch.remainingMc)||r.batch.remainingMc>rec.durationMc||r.batch.phase!==(r.batch.remainingMc===0?'blocked':'working')||[...r.batch.locked,...r.batch.products].some(s=>!c.items[s.item]||!int(s.count,1)))return false}
 if(r.kind==='cobble'&&!int(r.elapsedMc))return false
 if(r.kind==='planter'||r.kind==='hopperPlanter'){if(!int(r.elapsedMc)||r.harvest!==null&&(!Array.isArray(r.harvest)||r.harvest.some(s=>!c.items[s.item]||!int(s.count,1))))return false}
 if(r.kind==='randomOre'&&r.nextOre!==undefined&&!c.ores.some(o=>o.raw===r.nextOre))return false
 if(r.kind==='furnace'){if(!int(r.fuelMc)||!int(r.carryMc)||r.fuelTotalMc!==undefined&&(!int(r.fuelTotalMc)||r.fuelTotalMc<r.fuelMc))return false;if(r.batch){const rec=c.recipes[r.batch.recipe];if(!rec||rec.kind!=='furnace'||rec.device!==m.device||!int(r.batch.remainingMc)||r.batch.remainingMc>rec.durationMc||r.batch.phase!==(r.batch.remainingMc===0?'blocked':'working')||[...r.batch.locked,...r.batch.products].some(s=>!c.items[s.item]||!int(s.count,1)))return false}}
 }
 if(Object.keys(p.ui.positions).length!==Object.keys(w.nodes).length)return false
 const seen=new Set<string>();for(const [id,e] of Object.entries(w.edges)){if(!e||e.id!==id||!/^e:[1-9]\d*$/.test(id)||Number(id.slice(2))>=w.next.edge||e.from.node===e.to.node)return false;const a=w.nodes[e.from.node],b=w.nodes[e.to.node];if(!a||!b)return false;const from=c.devices[a.device]?.ports.find(x=>x.id===e.from.port),to=c.devices[b.device]?.ports.find(x=>x.id===e.to.port),mat=c.items[e.material],key=JSON.stringify([e.from,e.to]);if(!from||!to||from.direction!=='out'||to.direction!=='in'||mat?.kind!=='pipe'||mat.medium!==from.medium||mat.medium!==to.medium||seen.has(key))return false;if(from.medium==='fluid'){const x=c.devices[a.device]!.tanks?.find(t=>t.id===from.group),y=c.devices[b.device]!.tanks?.find(t=>t.id===to.group);if(!x?.accepts.some(f=>y?.accepts.includes(f)))return false}seen.add(key)}
 if(!w.rotation.lastEdge||!w.rotation.lastSlot||!w.rotation.lastSender||!Array.isArray(w.progress.done)||!Array.isArray(w.progress.eras)||!w.progress.eras.includes(c.start.era)||w.progress.done.some(q=>!c.quests[q])||w.progress.eras.some(e=>!c.eras[e]))return false
 if(w.progress.unifiedHammer!==undefined&&w.progress.unifiedHammer!==true)return false
 if(!Array.isArray(w.progress.claimed)||new Set(w.progress.claimed).size!==w.progress.claimed.length||w.progress.claimed.some(q=>!w.progress.done.includes(q)||!c.quests[q]?.rewards.length))return false
 for(const [q,met] of Object.entries(w.progress.met)){const def=c.quests[q as keyof typeof c.quests];if(!def||!Array.isArray(met)||met.some(i=>!int(i)||i>=def.needs.length))return false}
 for(const [q,ns] of Object.entries(w.progress.highest??{})){const def=c.quests[q as keyof typeof c.quests];if(!def||!Array.isArray(ns)||ns.length!==def.needs.length||ns.some(n=>!int(n)))return false}
 const clock=p.clock,ui=p.ui;if(!['normal','fast','paused'].includes(clock.speed)||!int(clock.credits)||!finite(clock.fractionMs)||clock.fractionMs<0||clock.fractionMs>=200||!int(clock.offlineRemainderMs)||clock.offlineRemainderMs>=1000||!finite(ui.viewport.x)||!finite(ui.viewport.y)||!finite(ui.viewport.zoom)||ui.viewport.zoom<=0||!['tasks','inventory','recipes','market','settings'].includes(ui.active)||!finite(ui.sidebar.width)||!Array.isArray(ui.pins)||!Array.isArray(ui.tracked)||!ui.prefs)return false
 return true
 }catch{return false}}
