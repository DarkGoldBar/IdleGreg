import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compile.ts'
import {deployedCatalog as catalog} from './factory-fixture.ts'
import {content,item,recipe} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld} from '../src/core/engine.ts'
import {queries} from '../src/core/queries.ts'

test('creative hand crafting works with an empty inventory and preserves ingredients and tools',()=>{
 const e=new FactoryEngine(catalog,newWorld(catalog),true)
 const q=queries(catalog,()=>e.world(),()=>[],()=>[],true)
 const plan=q.previewCraft(recipe('gravel'))
 assert.deepEqual(plan,{ok:true,value:{take:[],wear:[],give:catalog.recipes[recipe('gravel')]!.outputs}})
 assert.equal(q.search('item:gravel').find(r=>r.id===item('gravel'))?.canCraft,true)
 assert.ok(e.execute({type:'craft',recipe:recipe('gravel')}).ok)
 assert.equal(e.world().bag.counts[item('gravel')],1)
 assert.ok(e.execute({type:'craft',recipe:recipe('bronze_hammer')}).ok)
 e.world().bag.counts[item('cobble')]=10
 const tools=structuredClone(e.world().bag.tools)
 assert.ok(e.execute({type:'craft',recipe:recipe('gravel')}).ok)
 assert.equal(e.world().bag.counts[item('cobble')],10)
 assert.equal(e.world().bag.counts[item('gravel')],2)
 assert.deepEqual(e.world().bag.tools,tools)
})

test('creative mode reveals locked hand recipes, but ordinary rules still reject them',()=>{
 const src=structuredClone(content)
 src.recipes.find(r=>r.id===recipe('gravel'))!.era='era:bronze'
 const compiled=compile(src);assert.ok(compiled.ok)
 const c=compiled.catalog
 const id=recipe('gravel')
 for(const creative of [false,true]){
  const e=new FactoryEngine(c,newWorld(c),creative)
  const q=queries(c,()=>e.world(),()=>[],()=>[],creative)
  assert.equal(q.sources(item('gravel')).some(s=>s.kind==='recipe'&&s.recipe===id),creative)
  assert.equal(q.uses(item('cobble')).includes(id),creative)
  assert.equal(q.recipe(id).ok,creative)
  assert.equal(q.previewCraft(id).ok,creative)
  assert.equal(q.search('item:gravel').find(r=>r.id===item('gravel'))?.canCraft,creative)
  assert.equal(e.execute({type:'craft',recipe:id}).ok,creative)
  assert.equal(e.world().progress.eras.includes('era:bronze'),false)
 }
})

test('creative mode does not allow free tap conversion or furnace recipes as hand crafts',()=>{
 const e=new FactoryEngine(catalog,newWorld(catalog),true)
 const q=queries(catalog,()=>e.world(),()=>[],()=>[],true)
 assert.equal(q.previewCraft(recipe('water')).ok,false)
 assert.equal(q.previewCraft(recipe('smelt_iron')).ok,false)
 assert.equal(e.execute({type:'convert',node:'n:1',recipe:recipe('water')}).ok,false)
 assert.equal(e.execute({type:'craft',recipe:recipe('smelt_iron')}).ok,false)
 assert.equal(e.execute({type:'craft',recipe:recipe('water')}).ok,false)
 assert.ok(e.execute({type:'craft',recipe:recipe('bucket')}).ok)
 assert.equal(e.execute({type:'convert',node:'n:1',recipe:recipe('water')}).ok,false)
 e.world().progress.eras.push('era:bronze')
 assert.ok(e.execute({type:'craft',recipe:recipe('primitive_pump')}).ok)
 const placed=e.execute({type:'place',item:item('primitive_pump'),at:{x:0,y:0}});assert.ok(placed.ok)
 const id=placed.value.events.find(ev=>ev.type==='placed')!.node
 assert.equal(e.execute({type:'convert',node:id,recipe:recipe('water')}).ok,false)
 for(let i=0;i<9;i++)e.step()
 assert.ok(e.execute({type:'convert',node:id,recipe:recipe('water')}).ok)
 assert.equal(e.world().bag.counts[item('bucket')]??0,0)
 assert.equal(e.world().bag.counts[item('water_bucket')],1)
})
