import test from 'node:test'
import assert from 'node:assert/strict'
import {item} from '../src/content/catalog.ts'
import type {Inventory} from '../src/contracts/state.ts'
import {useInventoryNotices} from '../src/ui/useInventoryNotices.ts'

const wood=item('log'),stone=item('cobble')
function bag(woodCount=0,stoneCount=0):Inventory{
 return {counts:{[wood]:woodCount,[stone]:stoneCount},tools:{}}
}

test('inventory notice follows stock released into the bag, not items in the hand',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000})
 const n=useInventoryNotices();n.setVisible(true)
 n.reset(bag())
 n.sync(bag(8),{item:wood,count:8})
 assert.deepEqual(n.timestamps.value,{})
 n.sync(bag(8),{item:wood,count:4})
 assert.equal(n.timestamps.value[wood],10000)
 assert.equal(n.latest.value,10000)
 t.mock.timers.tick(500)
 n.sync(bag(4),null) // depositing the held four into a device changes neither available stock nor timer
 assert.equal(n.timestamps.value[wood],10000)
 t.mock.timers.tick(1500)
 assert.equal(n.latest.value,undefined)
 n.sync(bag(4),{item:wood,count:4})
 assert.equal(n.latest.value,undefined)
 n.sync(bag(4),null)
 assert.equal(n.timestamps.value[wood],12000)
 n.reset()
})

test('each item expires independently; repeated placement refreshes only that item',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000})
 const n=useInventoryNotices();n.setVisible(true)
 n.sync(bag(5),null) // initial save already contains resources
 assert.equal(n.latest.value,undefined)
 n.sync(bag(6),null)
 t.mock.timers.tick(500)
 n.sync(bag(6,1),null)
 t.mock.timers.tick(500)
 n.sync(bag(7,1),null)
 assert.equal(n.timestamps.value[wood],11000)
 assert.equal(n.timestamps.value[stone],10500)
 assert.equal(n.latest.value,11000)
 t.mock.timers.tick(1499)
 assert.equal(n.timestamps.value[stone],10500)
 t.mock.timers.tick(1)
 assert.equal(n.timestamps.value[stone],undefined)
 assert.equal(n.latest.value,11000)
 t.mock.timers.tick(500)
 assert.equal(n.latest.value,undefined)
 n.sync(bag(8,1),null)
 n.reset(bag(100,20)) // hard reset/import establishes a new silent baseline
 n.sync(bag(100,20),null)
 assert.deepEqual(n.timestamps.value,{})
 t.mock.timers.tick(3000)
 assert.equal(n.latest.value,undefined)
})

test('unseen inventory changes wait until opening; acquisition order outlives the notice',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000})
 const n=useInventoryNotices();n.reset(bag())
 n.sync(bag(1),null)
 t.mock.timers.tick(5000)
 assert.equal(n.timestamps.value[wood],null)
 assert.equal(n.latest.value,null)
 n.sync(bag(1,1),null)
 assert.ok(n.order.value[stone]!>n.order.value[wood]!)
 t.mock.timers.tick(5000)
 assert.equal(n.timestamps.value[stone],null)
 n.setVisible(true)
 assert.equal(n.timestamps.value[wood],20000)
 assert.equal(n.timestamps.value[stone],20000)
 t.mock.timers.tick(1000);n.setVisible(false)
 t.mock.timers.tick(1000)
 assert.equal(n.latest.value,undefined)
 assert.ok(n.order.value[stone]!>n.order.value[wood]!)
 n.sync(bag(2,1),null)
 assert.equal(n.latest.value,null)
 assert.ok(n.order.value[wood]!>n.order.value[stone]!)
 n.reset();assert.deepEqual(n.order.value,{})
})
