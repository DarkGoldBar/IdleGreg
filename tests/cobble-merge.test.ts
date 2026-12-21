import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {deployedCatalog} from './factory-fixture.ts'
import {item,device,quest,recipe} from '../src/content/catalog.ts'
import {initial} from '../src/app/session.ts'
import {readPayload} from '../src/app/saveMigration.ts'
import {machine} from '../src/core/engine.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {Machine} from '../src/contracts/state.ts'
import type {SaveDocument} from '../src/contracts/session.ts'

test('the primitive factory starts with one device and all three tap recipes share cobble_gen',()=>{
 const p=initial(catalog)
 assert.deepEqual(Object.keys(p.world.nodes),['n:1'])
 assert.equal(p.world.nodes['n:1']!.device,device('random_ore'))
 assert.equal(p.world.next.node,2)
 assert.equal(catalog.devices[device('water_tap')],undefined)
 assert.equal(catalog.devices[device('lava_tap')],undefined)
 for(const [id,surface] of [['clay','water'],['water','water'],['lava','lava']] as const){
  const r=catalog.recipes[recipe(id)]
  assert.equal(r?.kind,'tap');assert.equal(r?.device,device('cobble_gen'));assert.equal(r?.surface,surface)
 }
 assert.ok(validatePayload(p,catalog))
})

test('previous saves merge the taps without changing the original generator or unrelated progress',()=>{
 const p=initial(deployedCatalog,42),w=p.world
 w.nodes['n:1']!.slots['out.0']={item:item('cobble'),count:24}
 p.ui.positions['n:1']={x:680,y:120}
 w.bag.counts[item('copper')]=12;w.bag.counts[item('water_tap')]=1
 w.nodes['n:5']={id:'n:5',device:device('water_tap'),runtime:{kind:'waterTap'},slots:{}} as unknown as Machine
 w.nodes['n:6']={id:'n:6',device:device('lava_tap'),runtime:{kind:'lavaTap'},slots:{}} as unknown as Machine
 p.ui.positions['n:5']={x:80,y:450};p.ui.positions['n:6']={x:310,y:450}
 const chest=machine(catalog,'n:7',device('chest'))
 chest.slots['store.0']={item:item('lava_tap'),count:1};chest.slots['store.1']={item:item('iron'),count:3}
 w.nodes[chest.id]=chest;p.ui.positions[chest.id]={x:100,y:600};w.next.node=8
 w.tick=456;p.clock.credits=128;w.progress.done=[quest('hello')];w.progress.met[quest('hello')]=[0]
 p.ui.pins=[item('water_tap'),item('lava_tap'),item('copper')]
 const doc:SaveDocument={format:'IdleGreg',schema:1,contentVersion:catalog.version,savedAtMs:1000,data:p}
 const restored=readPayload(doc,catalog);assert.ok(restored)
 assert.deepEqual(restored.world.nodes['n:1'],w.nodes['n:1']);assert.deepEqual(restored.ui.positions['n:1'],p.ui.positions['n:1'])
 for(const id of ['n:5','n:6'] as const){assert.equal(restored.world.nodes[id],undefined);assert.equal(restored.ui.positions[id],undefined)}
 assert.equal(restored.world.bag.counts[item('water_tap')],undefined);assert.equal(restored.world.bag.counts[item('copper')],12)
 assert.equal(restored.world.nodes['n:7']!.slots['store.0'],null);assert.deepEqual(restored.world.nodes['n:7']!.slots['store.1'],chest.slots['store.1'])
 assert.deepEqual(restored.ui.pins,[item('cobble_gen'),item('copper')])
 assert.equal(restored.world.tick,456);assert.equal(restored.world.next.node,8);assert.equal(restored.clock.credits,128);assert.deepEqual(restored.world.progress,w.progress)
 assert.ok(validatePayload(restored,catalog));assert.ok(w.nodes['n:5']);assert.ok(w.bag.counts[item('water_tap')])
})
