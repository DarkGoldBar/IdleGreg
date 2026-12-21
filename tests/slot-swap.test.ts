import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compile.ts'
import {deployedCatalog as catalog} from './factory-fixture.ts'
import {content,device,item} from '../src/content/catalog.ts'
import {FactoryEngine,machine,newWorld} from '../src/core/engine.ts'
import {acquireHand,amount,placeQuantity} from '../src/ui/hand.ts'
import type {Catalog} from '../src/contracts/content.ts'

test('different accepted items swap atomically, while same items still stack',()=>{
 const w=newWorld(catalog),m=machine(catalog,'n:5',device('furnace'));w.nodes[m.id]=m;w.next.node=6
 m.slots['fuel.0']={item:item('coal'),count:7};w.bag.counts[item('charcoal')]=10
 const e=new FactoryEngine(catalog,w)
 const target={node:m.id,slot:'fuel.0'}
 assert.ok(e.execute({type:'swap',target,expectedItem:item('coal'),stack:{item:item('charcoal'),count:4}}).ok)
 assert.deepEqual(e.world().nodes[m.id]!.slots[target.slot],{item:item('charcoal'),count:4})
 assert.equal(e.world().bag.counts[item('charcoal')],6);assert.equal(e.world().bag.counts[item('coal')],7)
 assert.ok(e.execute({type:'deposit',target,stack:{item:item('charcoal'),count:6}}).ok)
 assert.equal(e.world().nodes[m.id]!.slots[target.slot]!.count,10)
})

test('sample slot accepts a replacement of one item, returns entire old sample',()=>{
 const w=newWorld(catalog);w.nodes['n:4']!.slots['sample.0']={item:item('raw_tin'),count:1};w.bag.counts[item('raw_copper')]=10
 const e=new FactoryEngine(catalog,w)
 assert.ok(e.execute({type:'swap',target:{node:'n:4',slot:'sample.0'},expectedItem:item('raw_tin'),stack:{item:item('raw_copper'),count:1}}).ok)
 assert.deepEqual(e.world().nodes['n:4']!.slots['sample.0'],{item:item('raw_copper'),count:1})
 assert.equal(e.world().bag.counts[item('raw_copper')],9);assert.equal(e.world().bag.counts[item('raw_tin')],1)
})

test('large outgoing stack reserves at most 64 in hand and all remaining stock is available in inventory',()=>{
 const definitions=structuredClone(content);definitions.devices.find(d=>d.id===device('chest'))!.slots[0].capacity=128
 const compiled=compile(definitions);assert.ok(compiled.ok);const c:Catalog=compiled.catalog
 const w=newWorld(c),m=machine(c,'n:5',device('chest'));w.nodes[m.id]=m;w.next.node=6
 m.slots['store.0']={item:item('cobble'),count:100};w.bag.counts[item('log')]=9;w.bag.counts[item('cobble')]=6
 const e=new FactoryEngine(c,w),previous={item:item('log'),count:9},before=e.world().bag
 assert.ok(e.execute({type:'swap',target:{node:m.id,slot:'store.0'},expectedItem:item('cobble'),stack:{item:previous.item,count:placeQuantity(previous.count,true)}}).ok)
 const after=e.world().bag,picked=item('cobble'),hand=acquireHand(after,previous,picked,amount(after,picked)-amount(before,picked))
 assert.deepEqual(hand,{item:picked,count:64});assert.equal(amount(after,picked)-hand!.count,42)
 assert.equal(amount(after,item('log')),4);assert.deepEqual(e.world().nodes[m.id]!.slots['store.0'],{item:item('log'),count:5})
})

test('invalid, stale, oversized and output-only swaps leave the world unchanged',()=>{
 const w=newWorld(catalog),m=machine(catalog,'n:5',device('furnace'));w.nodes[m.id]=m;w.next.node=6
 m.slots['fuel.0']={item:item('coal'),count:5};m.slots['out.0']={item:item('stone'),count:2}
 w.bag.counts[item('charcoal')]=100;w.bag.counts[item('cobble')]=1
 const e=new FactoryEngine(catalog,w),before=JSON.stringify(e.world())
 const target={node:m.id,slot:'fuel.0'}
 for(const cmd of [
  {type:'swap',target,expectedItem:item('coal'),stack:{item:item('cobble'),count:1}},
  {type:'swap',target,expectedItem:item('log'),stack:{item:item('charcoal'),count:1}},
  {type:'swap',target,expectedItem:item('coal'),stack:{item:item('charcoal'),count:65}},
  {type:'swap',target,expectedItem:item('coal'),stack:{item:item('plank'),count:1}},
  {type:'swap',target:{node:m.id,slot:'out.0'},expectedItem:item('stone'),stack:{item:item('cobble'),count:1}}
 ] as const){assert.equal(e.execute(cmd).ok,false);assert.equal(JSON.stringify(e.world()),before)}
})
