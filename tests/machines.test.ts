import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {device,item,recipe} from '../src/content/catalog.ts'
import {FactoryEngine,machine,newWorld} from '../src/core/engine.ts'
import {fluidAmount} from '../src/core/fluids.ts'
import type {GameCommand} from '../src/contracts/commands.ts'
import type {NodeId} from '../src/contracts/model.ts'
import type {Machine,World} from '../src/contracts/state.ts'

function world(steam=false){const w=newWorld(catalog);if(steam)w.progress.eras.push('era:bronze');return w}
function add(w:World,kind:string){const id=`n:${w.next.node++}` as NodeId;const m=machine(catalog,id,device(kind));w.nodes[id]=m;return m}
const run=(e:FactoryEngine,command:GameCommand)=>{const result=e.execute(command);assert.ok(result.ok,JSON.stringify({command,result}));return result.value}
const step=(e:FactoryEngine,n:number)=>{for(let i=0;i<n;i++)e.step()}
const current=(e:FactoryEngine,m:Machine)=>e.world().nodes[m.id]!
const capacity=(m:Machine,slot:string)=>catalog.devices[m.device]!.slots.find(s=>s.id===slot)!.capacity

test('cobblestone generator fills its output and can be collected',()=>{
 const w=world(),m=add(w,'cobble_gen'),g=catalog.devices[m.device]!.generator!
 const cap=capacity(m,'out.0'),e=new FactoryEngine(catalog,w)
 step(e,Math.ceil((cap+g.output.count)*g.everyMc/(4*g.output.count))+5)
 const count=Math.floor(cap/g.output.count)*g.output.count
 assert.equal(current(e,m).slots['out.0']?.count,count)
 run(e,{type:'collect',node:m.id});assert.equal(e.world().bag.counts[g.output.item],count)
})

test('planter preserves uncollected harvest and resumes growth after collection',()=>{
 const w=world(),m=add(w,'planter'),r=m.runtime
 assert.equal(r.kind,'planter');if(r.kind!=='planter')throw Error()
 const grown=catalog.crops['crop:rubber']!.growthMc;r.elapsedMc=grown
 r.harvest=[{item:item('log'),count:5},{item:item('leaf'),count:3}]
 const e=new FactoryEngine(catalog,w)
 run(e,{type:'collect',node:m.id,item:item('log'),count:3})
 assert.equal(e.world().bag.counts[item('log')],3)
 const remaining=current(e,m).runtime;assert.equal(remaining.kind,'planter');if(remaining.kind!=='planter')throw Error()
 assert.deepEqual(remaining.harvest,[{item:item('log'),count:2},{item:item('leaf'),count:3}]);assert.equal(remaining.elapsedMc,grown)
 const before=structuredClone(e.world());assert.equal(e.execute({type:'collect',node:m.id,item:item('log'),count:3}).ok,false);assert.deepEqual(e.world(),before)
 run(e,{type:'collect',node:m.id,item:item('log'),count:2});run(e,{type:'collect',node:m.id,item:item('leaf'),count:3})
 const done=current(e,m).runtime;assert.equal(done.kind,'planter');if(done.kind!=='planter')throw Error()
 assert.equal(done.harvest,null);assert.equal(done.elapsedMc,0);assert.equal(e.world().bag.counts[item('log')],5)
})

test('hopper planter batches harvest, respects output capacity and preserves other stacks',()=>{
 const w=world(),m=add(w,'hopper_planter')
 m.slots['out.0']={item:item('log'),count:3};m.slots['out.1']={item:item('leaf'),count:4};m.slots['out.2']={item:item('log'),count:4}
 const e=new FactoryEngine(catalog,w)
 run(e,{type:'collect',node:m.id,item:item('log'),count:4})
 assert.equal(e.world().bag.counts[item('log')],4);assert.equal(current(e,m).slots['out.0'],null)
 assert.equal(current(e,m).slots['out.2']?.count,3);assert.equal(current(e,m).slots['out.1']?.count,4)
 const full=current(e,m),r=full.runtime;assert.equal(r.kind,'hopperPlanter');if(r.kind!=='hopperPlanter')throw Error()
 full.slots['seed.0']={item:item('sapling'),count:1};full.slots['soil.0']={item:item('dirt'),count:1}
 r.elapsedMc=catalog.crops['crop:rubber']!.growthMc;r.harvest=[{item:item('log'),count:3},{item:item('resin'),count:1}]
 for(const s of catalog.devices[m.device]!.slots.filter(s=>s.role==='output'))full.slots[s.id]={item:item('stone'),count:s.capacity}
 const locked=structuredClone(r.harvest),seed=e.world().randomState;e.step()
 const blocked=current(e,m).runtime;assert.equal(blocked.kind,'hopperPlanter');if(blocked.kind!=='hopperPlanter')throw Error()
 assert.deepEqual(blocked.harvest,locked);assert.equal(e.world().randomState,seed)
 for(const slot of ['out.0','out.1'])run(e,{type:'withdraw',source:{node:m.id,slot},count:capacity(m,slot)})
 e.step();const resumed=current(e,m);assert.equal(resumed.runtime.kind,'hopperPlanter');if(resumed.runtime.kind!=='hopperPlanter')throw Error()
 assert.equal(resumed.runtime.harvest,null);assert.deepEqual(resumed.slots['out.0'],locked[0])
})

test('sample ore generator retains its sample during collection and returns it on replacement',()=>{
 const w=world(),m=add(w,'sample_ore');m.slots['sample.0']={item:item('raw_tin'),count:1};w.bag.counts[item('raw_copper')]=10
 const e=new FactoryEngine(catalog,w)
 run(e,{type:'collect',node:m.id});run(e,{type:'collect',node:m.id})
 assert.equal(e.world().bag.counts[item('raw_tin')],2);assert.deepEqual(current(e,m).slots['sample.0'],{item:item('raw_tin'),count:1})
 run(e,{type:'swap',target:{node:m.id,slot:'sample.0'},expectedItem:item('raw_tin'),stack:{item:item('raw_copper'),count:1}})
 assert.deepEqual(current(e,m).slots['sample.0'],{item:item('raw_copper'),count:1})
 assert.equal(e.world().bag.counts[item('raw_tin')],3);assert.equal(e.world().bag.counts[item('raw_copper')],9)
})

test('boilers produce steam at their configured rates and contain dry-refill damage',()=>{
 const w=world(true),low=add(w,'steam_boiler'),high=add(w,'high_steam_boiler'),other=add(w,'chest')
 const rate=(m:Machine)=>catalog.devices[m.device]!.steamRate!*4
 for(const m of [low,high]){m.fluids!.water={fluid:'water',amount:rate(m)};m.slots['fuel.0']={item:item('coal'),count:1}}
 const e=new FactoryEngine(catalog,w);e.step()
 for(const m of [low,high]){assert.equal(fluidAmount(current(e,m),'steam'),rate(m));assert.equal(fluidAmount(current(e,m),'water'),0)}
 assert.ok(e.step().events.some(x=>x.type==='boilerWarning'&&x.node===high.id))
 step(e,15);current(e,high).fluids!.water={fluid:'water',amount:rate(high)}
 assert.ok(e.step().events.some(x=>x.type==='exploded'&&x.node===high.id));assert.equal(e.world().nodes[high.id],undefined)
 assert.ok(e.world().nodes[other.id]);assert.ok(e.world().nodes[low.id])
})

test('blast furnaces retain deterministic and chance byproducts until blocked outputs clear',()=>{
 for(const [kind,fuel] of [['primitive_blast_furnace','coal'],['steel_blast_furnace','coke']] as const){
  const w=world(true),m=add(w,kind);w.randomState=1
  const rec=catalog.recipes[recipe(`${kind}_wrought_iron_${fuel}`)]!;assert.equal(rec.kind,'process');if(rec.kind!=='process')throw Error()
  rec.inputs.forEach((n,i)=>m.slots[`in.${i}`]={item:n.match.item!,count:n.count})
  m.slots['out.1']={item:item('tiny_dark_ash'),count:capacity(m,'out.1')}
  const e=new FactoryEngine(catalog,w);step(e,Math.ceil(rec.durationMc/4));const r=current(e,m).runtime
  assert.equal(r.kind,'process');if(r.kind!=='process')throw Error()
  assert.equal(r.batch?.phase,'blocked');assert.equal(current(e,m).slots['out.0'],null)
  const products=structuredClone(r.batch!.products),seed=e.world().randomState
  assert.deepEqual(products[0],rec.outputs[0]);assert.deepEqual(products[1],rec.outputs[1]??{item:rec.chanceOutputs![0].item,count:rec.chanceOutputs![0].count})
  step(e,10);assert.equal(e.world().randomState,seed);assert.deepEqual(current(e,m).runtime,r)
  run(e,{type:'withdraw',source:{node:m.id,slot:'out.1'},count:capacity(m,'out.1')});e.step()
  products.forEach((s,i)=>assert.deepEqual(current(e,m).slots[`out.${i}`],s))
 }
})

test('automatic ore generator retains its sample and outputs recoverable complete ore',()=>{
 const w=world(true),m=add(w,'auto_ore');m.slots['sample.0']={item:item('raw_gold'),count:1}
 const e=new FactoryEngine(catalog,w);step(e,5)
 assert.deepEqual(current(e,m).slots['out.0'],{item:item('ore_gold'),count:1});assert.deepEqual(current(e,m).slots['sample.0'],{item:item('raw_gold'),count:1})
 run(e,{type:'withdraw',source:{node:m.id,slot:'out.0'},count:1});run(e,{type:'craft',recipe:recipe('mine_ore_gold')});assert.equal(e.world().bag.counts[item('raw_gold')],1)
})
