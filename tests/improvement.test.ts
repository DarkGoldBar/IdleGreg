import test from 'node:test'
import assert from 'node:assert/strict'
import recipeConfig from '../src/content/config/recipes.json' with {type:'json'}
import questConfig from '../src/content/config/quests.json' with {type:'json'}
import colors from '../src/content/config/device-colors.json' with {type:'json'}
import {deployedCatalog as catalog} from './factory-fixture.ts'
import {device,item,label,recipe} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld,machine,normalizeRuntime} from '../src/core/engine.ts'
import {validatePayload} from '../src/core/invariants.ts'
import {initial} from '../src/app/session.ts'
import {chooseHand,clampHand,useHand,acquireHand,takeQuantity,placeQuantity} from '../src/ui/hand.ts'
import {appearance} from '../src/assets/icons.ts'

test('JSON recipes and quest descriptions preserve stable IDs and names',()=>{
 assert.equal(Object.keys(catalog.recipes).length,recipeConfig.length)
 assert.equal(Object.keys(catalog.quests).length,questConfig.length)
 for(const q of questConfig)assert.equal(label(q.id),q.title)
 assert.equal(label(item('chest')),'箱子')
 assert.equal(label(item('planter')),'盆栽')
 assert.equal(label(device('planter')),'盆栽')
 assert.equal(label(item('cobble_gen')),'原始刷石机')
 assert.equal(label(device('cobble_gen')),'原始刷石机')
 assert.equal(colors.devices['device:cobble_gen'][0],'非自动节点')
 assert.ok(!Object.hasOwn(colors.devices,'device:furnace'))
})
test('left takes up to 64 and right takes or places the rounded-up half',()=>{
 const bag={counts:{[item('cobble')]:80,[item('raw_iron')]:5},tools:{}}
 const full=chooseHand(bag,item('cobble'))
 assert.deepEqual(full,{item:item('cobble'),count:64})
 assert.equal(chooseHand(bag,item('cobble'),true)?.count,32)
 assert.equal(chooseHand(bag,item('raw_iron'))?.count,5)
 assert.equal(chooseHand(bag,item('raw_iron'),true)?.count,3)
 assert.equal(takeQuantity(1,true),1)
 assert.equal(takeQuantity(63,true),32)
 assert.equal(takeQuantity(129),64)
 assert.equal(takeQuantity(0,true),0)
 assert.equal(placeQuantity(5,true),3)
 assert.equal(placeQuantity(5),5)
 assert.equal(useHand(full,placeQuantity(64,true))?.count,32)
 assert.equal(useHand({item:item('raw_iron'),count:5},3)?.count,2)
 assert.equal(clampHand({counts:{},tools:{}},full),null)
 assert.equal(acquireHand(bag,{item:item('cobble'),count:5},item('cobble'),50)?.count,55)
 assert.equal(bag.counts[item('cobble')],80)
})
test('reserved ore preview is deterministic across other RNG work and save restore',()=>{
 const w=newWorld(catalog,42),r=w.nodes['n:3']!.runtime
 assert.equal(r.kind,'randomOre');if(r.kind!=='randomOre')throw Error()
 const shown=r.nextOre!
 assert.ok(catalog.ores.some(o=>o.raw===shown))
 const e=new FactoryEngine(catalog,w)
 assert.ok(e.execute({type:'collect',node:'n:2'}).ok)
 for(let i=0;i<600;i++)e.step()
 const saved=structuredClone(e.world()),again=new FactoryEngine(catalog,saved)
 assert.equal(again.world().nodes['n:3']!.runtime.nextOre,shown)
 const result=again.execute({type:'collect',node:'n:3'})
 assert.ok(result.ok)
 assert.equal(again.world().bag.counts[shown],1)
 assert.ok(result.value.events.some(e=>e.type==='bagAdded'&&e.cargo.kind==='stack'&&e.cargo.stack.item===shown))
})
test('furnace records original fuel duration and remaining fuel, saves safely',()=>{
 const p=initial(catalog), w=p.world
 const f=machine(catalog,'n:7',device('furnace'));w.nodes[f.id]=f;w.next.node=8;p.ui.positions[f.id]={x:0,y:0}
 f.slots['in.0']={item:item('cobble'),count:1};f.slots['fuel.0']={item:item('log'),count:1}
 const engine=new FactoryEngine(catalog,w);engine.step()
 const r=engine.world().nodes[f.id]!.runtime
 assert.equal(r.kind,'furnace');if(r.kind!=='furnace')throw Error()
 assert.equal(r.fuelTotalMc,300);assert.equal(r.fuelMc,296);assert.equal(r.batch?.remainingMc,196)
 const latest={...p,world:engine.world()};assert.ok(validatePayload(latest,catalog))
 const legacy=structuredClone(latest)
 delete legacy.world.nodes['n:7']!.runtime.fuelTotalMc;delete legacy.world.nodes['n:3']!.runtime.nextOre
 assert.ok(validatePayload(legacy,catalog));normalizeRuntime(legacy.world,catalog)
 assert.ok(validatePayload(legacy,catalog));assert.equal(legacy.world.nodes['n:7']!.runtime.fuelTotalMc,296)
 assert.equal(legacy.world.nodes['n:7']!.runtime.batch.remainingMc,196)
 assert.ok(legacy.world.nodes['n:3']!.runtime.nextOre)
})
test('tap transforms one selected stack item per action; hopper collect all output',()=>{
 const w=newWorld(catalog,3)
 w.progress.eras.push('era:bronze');w.bag.counts[item('dust')]=4;w.bag.counts[item('bucket')]=2
 const h=machine(catalog,'n:7',device('hopper_planter'));w.nodes[h.id]=h;w.next.node=8
 h.slots['out.0']={item:item('log'),count:2};h.slots['out.1']={item:item('leaf'),count:3}
 const e=new FactoryEngine(catalog,w)
 assert.ok(e.execute({type:'convert',node:'n:1',recipe:recipe('clay'),choices:{ingredients:{'0':item('dust')}}}).ok)
 assert.equal(e.world().bag.counts[item('dust')],3);assert.equal(e.world().bag.counts[item('clay')],1)
 assert.ok(e.execute({type:'convert',node:'n:1',recipe:recipe('lava'),choices:{ingredients:{'0':item('bucket')}}}).ok)
 assert.equal(e.world().bag.counts[item('bucket')],1)
 assert.equal(e.world().bag.counts[item('lava_bucket')],1)
 assert.ok(e.execute({type:'convert',node:'n:1',recipe:recipe('water'),choices:{ingredients:{'0':item('bucket')}}}).ok)
 assert.equal(e.world().bag.counts[item('water_bucket')],1)
 assert.ok(e.execute({type:'collect',node:h.id}).ok)
 assert.equal(e.world().bag.counts[item('log')],2);assert.equal(e.world().bag.counts[item('leaf')],3)
 assert.ok(Object.values(e.world().nodes[h.id]!.slots).every(x=>x===null))
})
test('item variants reuse original silhouettes with material-specific color',()=>{
 assert.equal(appearance(item('raw_iron')).shape,'raw')
 assert.equal(appearance(item('iron_rod')).shape,'rod')
 assert.equal(appearance(item('stick')).shape,'rod')
 assert.equal(appearance(item('cobble')).shape,'cube')
 assert.equal(appearance(item('log')).shape,'log')
 assert.equal(appearance(item('gold')).shape,'ingot')
 assert.equal(appearance(item('gold')).color,'#d9b755')
 assert.equal(appearance(item('iron')).shape,'ingot')
 assert.equal(appearance(item('tin')).shape,'ingot')
 assert.notEqual(appearance(item('copper')).color,appearance(item('iron')).color)
 assert.equal(appearance(item('bronze_hammer')).shape,'hammer')
 assert.equal(appearance(item('unknown')).shape,null)
})

test('partial planter harvest preserves other drops, remaining quantity and growth readiness',()=>{
 const w=newWorld(catalog,8),r=w.nodes['n:2']!.runtime
 assert.equal(r.kind,'planter');if(r.kind!=='planter')throw Error()
 const grown=r.elapsedMc
 r.harvest=[{item:item('log'),count:5},{item:item('leaf'),count:3}]
 const e=new FactoryEngine(catalog,w)
 assert.ok(e.execute({type:'collect',node:'n:2',item:item('log'),count:3}).ok)
 assert.equal(e.world().bag.counts[item('log')],3)
 assert.deepEqual(e.world().nodes['n:2']!.runtime.harvest,[{item:item('log'),count:2},{item:item('leaf'),count:3}])
 assert.equal(e.world().nodes['n:2']!.runtime.elapsedMc,grown)
 const before=JSON.stringify(e.world())
 assert.equal(e.execute({type:'collect',node:'n:2',item:item('log'),count:3}).ok,false)
 assert.equal(JSON.stringify(e.world()),before)
 assert.ok(e.execute({type:'collect',node:'n:2',item:item('log'),count:2}).ok)
 assert.ok(e.execute({type:'collect',node:'n:2',item:item('leaf'),count:3}).ok)
 assert.equal(e.world().nodes['n:2']!.runtime.harvest,null)
 assert.equal(e.world().nodes['n:2']!.runtime.elapsedMc,0)
 assert.equal(e.world().bag.counts[item('log')],5)
})
test('counted hopper output across slots leaves unrelated stacks untouched',()=>{
 const w=newWorld(catalog,3),m=machine(catalog,'n:7',device('hopper_planter'));w.nodes[m.id]=m;w.next.node=8
 m.slots['out.0']={item:item('log'),count:3};m.slots['out.1']={item:item('leaf'),count:4};m.slots['out.2']={item:item('log'),count:4}
 const e=new FactoryEngine(catalog,w)
 assert.ok(e.execute({type:'collect',node:m.id,item:item('log'),count:4}).ok)
 assert.equal(e.world().bag.counts[item('log')],4)
 assert.equal(e.world().nodes[m.id]!.slots['out.0'],null)
 assert.equal(e.world().nodes[m.id]!.slots['out.2']?.count,3)
 assert.equal(e.world().nodes[m.id]!.slots['out.1']?.count,4)
})
test('counted one-item ore collection rejects oversized or mismatched requests',()=>{
 const w=newWorld(catalog,6),e=new FactoryEngine(catalog,w),r=e.world().nodes['n:3']!.runtime
 assert.equal(r.kind,'randomOre');if(r.kind!=='randomOre')throw Error()
 const id=r.nextOre!,before=JSON.stringify(e.world())
 assert.equal(e.execute({type:'collect',node:'n:3',item:id,count:2}).ok,false)
 assert.equal(e.execute({type:'collect',node:'n:3',item:item('log'),count:1}).ok,false)
 assert.equal(JSON.stringify(e.world()),before)
 assert.ok(e.execute({type:'collect',node:'n:3',item:id,count:1}).ok)
 assert.equal(e.world().bag.counts[id],1)
})
