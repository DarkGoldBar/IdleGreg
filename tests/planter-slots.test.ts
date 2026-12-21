import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {item,device} from '../src/content/catalog.ts'
import {FactoryEngine,machine} from '../src/core/engine.ts'
import {SEED_SLOT,SOIL_SLOT,plantedCrop} from '../src/core/planter.ts'
import {initial} from '../src/app/session.ts'
import {readPayload} from '../src/app/saveMigration.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {GameCommand} from '../src/contracts/commands.ts'

const id='n:2',seeds=['sapling','sugar_cane','kelp'],soils=['dirt','sand','water_bucket']
function setup(kind='planter'){
 const p=initial(catalog)
 p.world.nodes[id]=machine(catalog,id,device(kind));p.world.next.node=3;p.ui.positions[id]={x:300,y:100}
 for(const s of [...seeds,...soils,'cobble'])p.world.bag.counts[item(s)]=3
 const e=new FactoryEngine(catalog,p.world)
 const run=(command:GameCommand)=>{const result=e.execute(command);assert.ok(result.ok,JSON.stringify({command,result}));return result.value}
 const deposit=(slot:string,s:string,count=1)=>run({type:'deposit',target:{node:id,slot},stack:{item:item(s),count}})
 const m=()=>e.world().nodes[id]!
 const runtime=()=>{const r=m().runtime;assert.ok(r.kind==='planter'||r.kind==='hopperPlanter');return r}
 const step=(n:number)=>{for(let i=0;i<n;i++)e.step()}
 return {p,e,m,runtime,run,deposit,step}
}

test('the two planter slots accept only one permitted item, and each correct pairing grows in 60 seconds',()=>{
 for(const [i,seed] of seeds.entries())for(const [j,soil] of soils.entries()){
  const h=setup()
  assert.equal(h.e.execute({type:'deposit',target:{node:id,slot:SEED_SLOT},stack:{item:item(seed),count:2}}).ok,false)
  assert.equal(h.e.execute({type:'deposit',target:{node:id,slot:SEED_SLOT},stack:{item:item('cobble'),count:1}}).ok,false)
  assert.equal(h.e.execute({type:'deposit',target:{node:id,slot:SOIL_SLOT},stack:{item:item('cobble'),count:1}}).ok,false)
  h.deposit(SEED_SLOT,seed);h.step(10);assert.equal(h.runtime().elapsedMc,0)
  h.deposit(SOIL_SLOT,soil)
  assert.equal(!!plantedCrop(catalog,h.m()),i===j)
  h.step(299);assert.equal(h.runtime().harvest,null)
  assert.equal(h.runtime().elapsedMc,i===j?1196:0)
  h.step(1)
  if(i===j)assert.ok(h.runtime().harvest?.length)
  else {assert.equal(h.runtime().harvest,null);assert.equal(h.runtime().elapsedMc,0)}
 }
})

test('swapping a planting input resets growth without losing a mature harvest, and dismantle returns every item',()=>{
 const h=setup();h.deposit(SEED_SLOT,'sugar_cane');h.deposit(SOIL_SLOT,'sand');h.step(20)
 h.run({type:'swap',target:{node:id,slot:SOIL_SLOT},stack:{item:item('water_bucket'),count:1},expectedItem:item('sand')})
 assert.equal(h.e.world().bag.counts[item('sand')],3);assert.equal(h.runtime().elapsedMc,0)
 h.step(300);assert.equal(h.runtime().harvest,null)
 h.run({type:'swap',target:{node:id,slot:SEED_SLOT},stack:{item:item('kelp'),count:1},expectedItem:item('sugar_cane')})
 h.step(300);assert.deepEqual(h.runtime().harvest,[{item:item('kelp'),count:1}])
 h.run({type:'withdraw',source:{node:id,slot:SOIL_SLOT},count:1})
 assert.equal(h.runtime().elapsedMc,0);assert.deepEqual(h.runtime().harvest,[{item:item('kelp'),count:1}])
 h.run({type:'dismantle',node:id})
 assert.equal(h.e.world().bag.counts[item('water_bucket')],3)
 assert.equal(h.e.world().bag.counts[item('sugar_cane')],3)
 assert.equal(h.e.world().bag.counts[item('kelp')],4)
 assert.equal(h.e.world().bag.counts[item('planter')],1)
})

test('hopper planter collection and output slots never consume the planting inputs',()=>{
 const h=setup('hopper_planter');h.deposit(SEED_SLOT,'kelp');h.deposit(SOIL_SLOT,'water_bucket');h.step(300)
 assert.equal(h.m().slots['out.0']?.item,item('kelp'))
 h.run({type:'collect',node:id,item:item('kelp'),count:1})
 assert.equal(h.m().slots[SEED_SLOT]?.count,1);assert.equal(h.m().slots[SOIL_SLOT]?.count,1)
 assert.equal(h.e.execute({type:'collect',node:id,item:item('kelp'),count:1}).ok,false)
 h.step(300);assert.equal(h.m().slots['out.0']?.count,1)
})

test('same-version saves migrate old planted runtime inputs into slots without duplicating them',()=>{
 for(const kind of ['planter','hopper_planter']){
  const h=setup(kind),m=h.p.world.nodes[id]!
  delete m.slots[SEED_SLOT];delete m.slots[SOIL_SLOT]
  Object.assign(m.runtime,{crop:'crop:rubber',soil:item('dirt'),elapsedMc:620,harvest:[{item:item('log'),count:2}]})
  const doc={format:'IdleGreg' as const,schema:1 as const,contentVersion:catalog.version,savedAtMs:1000,data:h.p}
  const restored=readPayload(doc,catalog);assert.ok(restored);assert.ok(validatePayload(restored,catalog))
  const n=restored.world.nodes[id]!
  assert.deepEqual(n.slots[SEED_SLOT],{item:item('sapling'),count:1})
  assert.deepEqual(n.slots[SOIL_SLOT],{item:item('dirt'),count:1})
  assert.equal('crop' in n.runtime,false);assert.equal('soil' in n.runtime,false)
  const e=new FactoryEngine(catalog,restored.world)
  assert.ok(e.execute({type:'dismantle',node:id}).ok)
  assert.equal(e.world().bag.counts[item('sapling')],4);assert.equal(e.world().bag.counts[item('dirt')],4)
  assert.equal(e.world().bag.counts[item('log')],2)
 }
})
