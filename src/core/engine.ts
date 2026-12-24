import type {Catalog} from '../contracts/content.ts'
import type {World,Machine,Runtime} from '../contracts/state.ts'
import type {GameCommand,GameEvent,Result,Changes} from '../contracts/commands.ts'
import type {Engine,StepResult} from '../contracts/engine.ts'
import type {NodeId,DeviceId,ItemId} from '../contracts/model.ts'
import {add,take,positive,fail,Rejection} from './inventory.ts'
import {planCraft,applyCraft} from './crafting.ts'
import {draftWorld,settleDraft} from './transaction.ts'
import {rollOre,harvest} from './random.ts'
import {getSlot,room,put,remove,compatible} from './slots.ts'
import {connect,disconnect} from './pipes.ts'
import {produceAdvanced} from './advanced.ts'
import {transportFluids,fluidAmount,drain} from './fluids.ts'
import {produce} from './production.ts'
import {collectMachine} from './collection.ts'
import {transport} from './logistics.ts'
import {matches} from '../content/compiler.ts'
import {completeQuest,claimQuest,settle} from './quests.ts'
import {SEED_SLOT,SOIL_SLOT,resetPlantingInput} from './planter.ts'
export function machine(c:Catalog,id:NodeId,d:DeviceId):Machine{
 const def=c.devices[d];if(!def)fail('NOT_FOUND',d)
 const h=def.handler;let runtime:Runtime
 if(h==='cobble')runtime={kind:h,elapsedMc:0}
 else if(h==='planter'||h==='hopperPlanter')runtime={kind:h,elapsedMc:0,harvest:null}
 else if(h==='furnace')runtime={kind:h,fuelMc:0,fuelTotalMc:0,batch:null,carryMc:0}
 else if(h==='process')runtime={kind:h,batch:null}
 else if(h==='boiler')runtime={kind:h,fuelMc:0,fuelTotalMc:0,dry:0}
 else if(h==='autoOre')runtime={kind:h,elapsedMc:0}
 else runtime={kind:h}
 return {id,device:d,runtime,slots:Object.fromEntries(def.slots.map(s=>[s.id,null])),...(def.tanks?{fluids:Object.fromEntries(def.tanks.map(t=>[t.id,null]))}:{})}
}
export function newWorld(c:Catalog,seed=1):World{
 const w:World={tick:0,randomState:(seed>>>0)||1,next:{node:c.start.nodes.length+1,edge:1,tool:1},bag:{counts:{},tools:{}},nodes:{},edges:{},rotation:{lastEdge:{},lastSlot:{},lastSender:{}},progress:{done:[],met:{},eras:[c.start.era],claimed:[],unifiedHammer:true}}
 for(const n of c.start.nodes){const m=machine(c,n.id,n.device);w.nodes[n.id]=m;if(n.planted&&(m.runtime.kind==='planter'||m.runtime.kind==='hopperPlanter')){const crop=c.crops[n.planted.crop]!;m.slots[SEED_SLOT]={item:crop.seed,count:1};m.slots[SOIL_SLOT]={item:n.planted.soil,count:1};if(n.planted.mature){m.runtime.elapsedMc=crop.growthMc;m.runtime.harvest=harvest(w,c,n.planted.crop)}}}
 normalizeRuntime(w,c);return w
}
/** M1 saves predate explicit ore previews and fuel totals. Preserve all inventory and work. */
export function normalizeRuntime(w:World,c:Catalog){
 for(const m of Object.values(w.nodes)){if(!m)continue;const r=m.runtime;if(r.kind==='randomOre'&&!r.nextOre)r.nextOre=rollOre(w,c);if(r.kind==='furnace'&&r.fuelTotalMc===undefined)r.fuelTotalMc=r.fuelMc}
}
export const emptyChanges=():Changes=>({items:[],nodes:[],edges:[],quests:[],catalogFilter:false,layout:false,clock:false,reset:false})
function changes(a:World,b:World):Changes{const out=emptyChanges();const diff=(x:object,y:object)=>[...new Set([...Object.keys(x),...Object.keys(y)])].filter(k=>JSON.stringify((x as any)[k])!==JSON.stringify((y as any)[k]))
 out.items=[...new Set([...diff(a.bag.counts,b.bag.counts),...diff(a.bag.tools,b.bag.tools).flatMap(k=>[a.bag.tools[k as any]?.item,b.bag.tools[k as any]?.item].filter(Boolean))])] as ItemId[]
 out.nodes=diff(a.nodes,b.nodes) as Changes['nodes'];out.edges=diff(a.edges,b.edges) as Changes['edges'];out.quests=[...new Set([...diff(a.progress.met,b.progress.met),...b.progress.done.filter(id=>!a.progress.done.includes(id)),...b.progress.claimed.filter(id=>!a.progress.claimed.includes(id))])] as Changes['quests'];out.catalogFilter=a.progress.eras.length!==b.progress.eras.length;return out}
export class FactoryEngine implements Engine{
 constructor(public catalog:Catalog,private state:World,private creative=false){normalizeRuntime(state,catalog)}
 world(){return this.state}
 execute(cmd:GameCommand):Result<StepResult>{
  const before=this.state,w=draftWorld(before),c=this.catalog,events:GameEvent[]=[]
  const get=(id:NodeId)=>{const m=w.nodes[id];if(!m)fail('NOT_FOUND',id);return m}
  try{
   switch(cmd.type){
    case 'completeQuest':completeQuest(w,c,cmd.quest,events);break
    case 'claimQuest':claimQuest(w,c,cmd.quest,events);break
    case 'buy':{if(!w.progress.eras.includes('era:bronze'))fail('LOCKED');if(cmd.item!=='item:sugar_cane')fail('NOT_FOUND');take(w,{item:'item:gold',count:1});add(w,c,{item:cmd.item,count:1});break}
    case 'drain':{const m=get(cmd.node);if(!c.devices[m.device]!.tanks?.some(t=>t.id===cmd.tank))fail('NOT_FOUND');drain(m,cmd.tank,fluidAmount(m,cmd.tank));break}
    case 'craft':case 'convert':{const r=c.recipes[cmd.recipe];if(!r)fail('NOT_FOUND',cmd.recipe);if(cmd.type==='craft'&&r.kind!=='hand'||cmd.type==='convert'&&(r.kind!=='tap'||get(cmd.node).device!==r.device))fail('WRONG_ACTION');const plan=planCraft(w,c,r,cmd.choices,this.creative);if(cmd.type==='convert'&&r.kind==='tap'&&(r.surface==='creosote'||r.surface==='water'&&r.device==='device:primitive_pump')){const m=get(cmd.node);if(fluidAmount(m,r.surface)<1000)fail('NOT_READY');drain(m,r.surface,1000)}applyCraft(w,c,plan);break}
    case 'collect':collectMachine(w,c,get(cmd.node),cmd);break
    case 'deposit':{const {m,s}=getSlot(w,c,cmd.target);if(s.role==='output'||!compatible(c,m,s,cmd.stack.item,false,w,this.creative))fail('REJECTED_ITEM',cmd.stack.item);if(room(c,m,s,cmd.stack.item)<positive(cmd.stack.count))fail('SLOT_FULL');take(w,cmd.stack);put(m,s.id,cmd.stack);resetPlantingInput(m,s.id);if(m.runtime.kind==='autoOre'&&s.role==='sample')m.runtime.elapsedMc=0;break}
    case 'swap':{
     const {m,s}=getSlot(w,c,cmd.target),old=m.slots[s.id]
     if(s.role==='output'||!compatible(c,m,s,cmd.stack.item,false,w,this.creative))fail('REJECTED_ITEM',cmd.stack.item)
     if(!old||old.item!==cmd.expectedItem)fail('STALE')
     if(old.item===cmd.stack.item)fail('WRONG_ACTION')
     if(positive(cmd.stack.count)>s.capacity)fail('SLOT_FULL')
     take(w,cmd.stack);add(w,c,remove(m,s.id,old.count));put(m,s.id,cmd.stack);resetPlantingInput(m,s.id);if(m.runtime.kind==='autoOre'&&s.role==='sample')m.runtime.elapsedMc=0;break
    }
    case 'withdraw':{const {m,s}=getSlot(w,c,cmd.source);add(w,c,remove(m,s.id,cmd.count));resetPlantingInput(m,s.id);if(m.runtime.kind==='autoOre'&&s.role==='sample')m.runtime.elapsedMc=0;break}
    case 'plant':{const m=get(cmd.node),r=m.runtime,cr=c.crops[cmd.crop];if(!cr||!(r.kind==='planter'||r.kind==='hopperPlanter')||m.slots[SEED_SLOT]||m.slots[SOIL_SLOT]||!matches(cr.soil,cmd.soil,c))fail('REJECTED_ITEM');take(w,{item:cr.seed,count:1});take(w,{item:cmd.soil,count:1});put(m,SEED_SLOT,{item:cr.seed,count:1});put(m,SOIL_SLOT,{item:cmd.soil,count:1});r.elapsedMc=0;break}
    case 'uproot':{const m=get(cmd.node),r=m.runtime;if(!(r.kind==='planter'||r.kind==='hopperPlanter')||!m.slots[SEED_SLOT]&&!m.slots[SOIL_SLOT])fail('NOT_READY');if(r.harvest)for(const s of r.harvest)add(w,c,s);for(const id of [SEED_SLOT,SOIL_SLOT])if(m.slots[id])add(w,c,remove(m,id,1));r.elapsedMc=0;r.harvest=null;break}
    case 'place':{const def=c.items[cmd.item];if(!def||def.kind!=='device'||!Number.isFinite(cmd.at.x)||!Number.isFinite(cmd.at.y))fail('INVALID');take(w,{item:cmd.item,count:1});const id=`n:${w.next.node++}` as NodeId;w.nodes[id]=machine(c,id,def.device);normalizeRuntime(w,c);events.push({type:'placed',node:id});break}
    case 'dismantle':{const m=get(cmd.node),r=m.runtime;for(const e of Object.values(w.edges))if(e&&(e.from.node===m.id||e.to.node===m.id))disconnect(w,c,e.id);add(w,c,{item:c.devices[m.device]!.item,count:1});for(const st of Object.values(m.slots))if(st)add(w,c,st);if((r.kind==='furnace'||r.kind==='process')&&r.batch)for(const s of r.batch.remainingMc===0?r.batch.products:r.batch.locked)add(w,c,s);if(r.kind==='planter'||r.kind==='hopperPlanter')for(const s of r.harvest??[])add(w,c,s);delete w.nodes[m.id];for(const map of [w.rotation.lastSlot,w.rotation.lastEdge,w.rotation.lastSender])for(const k of Object.keys(map))if(k.startsWith(m.id+'/'))delete map[k];break}
    case 'connect':case 'reconnect':{const edge=connect(w,c,cmd,cmd.type==='reconnect'?cmd.edge:undefined);events.push({type:'connected',edge});break}
    case 'disconnect':disconnect(w,c,cmd.edge);break
    default:fail('INVALID')
   }
   settleDraft(w,before,c,events);const changed=changes(before,w);this.state=w;return {ok:true,value:{changed,events}}
  }catch(e){if(e instanceof Rejection)return {ok:false,error:e.fault};throw e}
 }
 step():StepResult{const a=this.state,w=structuredClone(a),events:GameEvent[]=[];transport(w,this.catalog,events,this.creative);transportFluids(w,this.catalog,events);for(const m of Object.values(w.nodes).sort((a,b)=>Number(a!.id.slice(2))-Number(b!.id.slice(2))))if(m){produce(w,this.catalog,m,this.creative);produceAdvanced(w,this.catalog,m,events,this.creative)}for(const e of events.filter(e=>e.type==='exploded')){for(const pipe of Object.values(w.edges))if(pipe&&(pipe.from.node===e.node||pipe.to.node===e.node))disconnect(w,this.catalog,pipe.id);delete w.nodes[e.node];for(const map of [w.rotation.lastSlot,w.rotation.lastEdge,w.rotation.lastSender])for(const k of Object.keys(map))if(k.startsWith(e.node+'/'))delete map[k]}if(events.some(e=>e.type==='exploded'))settle(w,a,this.catalog,events);w.tick++;this.state=w;return {changed:changes(a,w),events}}
}
