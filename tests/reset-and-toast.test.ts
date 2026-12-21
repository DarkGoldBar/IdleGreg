import test from 'node:test'
import assert from 'node:assert/strict'
import {Session,initial} from '../src/app/session.ts'
import {deployedCatalog as catalog} from './factory-fixture.ts'
import {item,quest,device,recipe} from '../src/content/catalog.ts'
import type {Command} from '../src/contracts/commands.ts'
import {machine} from '../src/core/engine.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {SaveDocument,StoredRecord} from '../src/contracts/session.ts'
import type {Records,BackupPolicy} from '../src/platform/indexedDb.ts'
import {useToastQueue} from '../src/ui/useToastQueue.ts'
import {advance} from '../src/app/clock.ts'

function previousSave(){
 const p=initial(catalog,1)
 p.world.tick=1200;p.world.bag.counts[item('cobble')]=25
 p.world.progress.done.push(quest('hello'));p.world.progress.met[quest('hello')]=[0]
 const m=machine(catalog,'n:7',device('furnace'))
 p.world.nodes[m.id]=m;p.world.next.node=8;p.ui.positions[m.id]={x:500,y:300}
 p.clock.credits=1000;p.ui.pins=[item('iron')];p.ui.tracked=[quest('clay')];p.ui.active='settings';p.ui.prefs={textOnly:false,motion:false};p.ui.sidebar.width=410
 assert.ok(validatePayload(p,catalog))
 const doc:SaveDocument={format:'IdleGreg',schema:1,contentVersion:catalog.version,savedAtMs:Date.now(),data:p}
 return {p,doc}
}
function browserStub(){
 const originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document')
 Object.defineProperty(globalThis,'window',{configurable:true,value:Object.assign(new EventTarget(),{setInterval:()=>0})})
 Object.defineProperty(globalThis,'document',{configurable:true,value:Object.assign(new EventTarget(),{hidden:false})})
 return ()=>{if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else Reflect.deleteProperty(globalThis,'window');if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else Reflect.deleteProperty(globalThis,'document')}
}

test('session keeps a completed task pinned until reward claim succeeds',()=>{
 const restore=browserStub()
 try{
  const p=initial(catalog);p.clock.speed='paused'
  const session=new Session(catalog,p,{} as Records,null,'owner',1,()=>{},false)
  assert.deepEqual(session.snapshot().ui.tracked,[quest('hello')])
  assert.ok(session.dispatch({command:{type:'collect',node:'n:3'}}).ok)
  assert.ok(session.queries.quests().find(q=>q.id===quest('hello'))?.rewardPending)
  assert.deepEqual(session.snapshot().ui.tracked,[quest('hello')])
  assert.ok(session.dispatch({command:{type:'track',quest:quest('hello'),enabled:false}}).ok)
  assert.ok(session.dispatch({command:{type:'track',quest:quest('hello'),enabled:true}}).ok)
  const result=session.dispatch({command:{type:'claimQuest',quest:quest('hello')}})
  assert.ok(result.ok);assert.equal(result.value.changed.layout,true)
  assert.deepEqual(session.snapshot().ui.tracked,[quest('cobble')])
  assert.equal(session.dispatch({command:{type:'track',quest:quest('hello'),enabled:true}}).ok,false)
 }finally{restore()}
})

test('paused simulation allows manual inventory, crafting and factory construction without advancing time',t=>{
 const restore=browserStub()
 let now=performance.now();t.mock.method(performance,'now',()=>now)
 try{
  let wake=()=>{};Object.assign(window,{setInterval:(fn:()=>void,delay:number)=>{if(delay===60)wake=fn;return 0}})
  const p=initial(catalog,42);p.clock.speed='paused';p.clock.credits=100
  p.world.nodes['n:1']!.slots['out.0']={item:item('cobble'),count:12}
  Object.assign(p.world.bag.counts,{[item('log')]:1,[item('bucket')]:1,[item('furnace')]:1,[item('chest')]:1,[item('tin_pipe')]:1})
  const session=new Session(catalog,p,{} as Records,null,'owner',1,()=>{},false)
  const run=(command:Command)=>{const r=session.dispatch({command});assert.ok(r.ok,JSON.stringify({command,r}));return r.value}
  run({type:'collect',node:'n:1',item:item('cobble'),count:12})
  run({type:'collect',node:'n:3'});run({type:'craft',recipe:recipe('planks')});run({type:'craft',recipe:recipe('sticks')})
  assert.ok(session.snapshot().world.progress.done.includes(quest('hello')))
  run({type:'convert',node:'n:1',recipe:recipe('water')})
  assert.equal(session.snapshot().world.bag.counts[item('water_bucket')],1)
  run({type:'place',item:item('furnace'),at:{x:0,y:0}})
  run({type:'place',item:item('chest'),at:{x:100,y:100}})
  run({type:'deposit',target:{node:'n:5',slot:'in.0'},stack:{item:item('cobble'),count:2}})
  run({type:'withdraw',source:{node:'n:5',slot:'in.0'},count:1})
  run({type:'deposit',target:{node:'n:5',slot:'fuel.0'},stack:{item:item('plank'),count:1}})
  run({type:'deposit',target:{node:'n:6',slot:'store.0'},stack:{item:item('cobble'),count:1}})
  run({type:'connect',from:{node:'n:6',port:'out'},to:{node:'n:5',port:'in'},material:item('tin_pipe')})
  const before=structuredClone(session.snapshot())
  assert.equal(before.world.tick,0);assert.equal(before.clock.credits,100);assert.equal(before.clock.speed,'paused')
  now+=60_000;wake()
  assert.deepEqual(session.snapshot(),before) // no cobblestone production, combustion, growth, or logistics
  run({type:'dismantle',node:'n:6'})
  assert.equal(session.snapshot().world.nodes['n:6'],undefined);assert.equal(Object.keys(session.snapshot().world.edges).length,0)
  assert.equal(session.snapshot().world.bag.counts[item('tin_pipe')],1)
 }finally{restore()}
})
test('creative mode survives import and hard reset without persisting the mode itself',async()=>{
 const restore=browserStub()
 try{
  const p=initial(catalog);p.clock.speed='paused'
  let generation=0
  const fake={async write(_owner:string,_epoch:number,previous:number,current:SaveDocument,settledAtMs:number){
   assert.equal(previous,generation)
   return {slot:'main',generation:++generation,current:structuredClone(current),settledAtMs,backup:null}
  }} as unknown as Records
  const session=new Session(catalog,p,fake,null,'owner',1,()=>{},false,true)
  const command={type:'craft',recipe:recipe('gravel')} as const
  assert.ok(session.queries.previewCraft(command.recipe).ok)
  assert.ok(session.dispatch({command}).ok)
  const saved=session.exportJson();assert.ok(saved.ok)
  const doc=JSON.parse(saved.value) as SaveDocument
  assert.equal(doc.data.world.bag.counts[item('gravel')],1)
  assert.equal('creative' in doc,false);assert.equal('creative' in doc.data,false)
  assert.ok((await session.importJson(saved.value)).ok)
  assert.ok(session.dispatch({command}).ok)
  assert.equal(session.snapshot().world.bag.counts[item('gravel')],2)
  assert.ok((await session.hardReset()).ok)
  assert.ok(session.queries.previewCraft(command.recipe).ok)
  assert.ok(session.dispatch({command}).ok)
  assert.equal(session.snapshot().world.bag.counts[item('gravel')],1)
  const ordinary=new Session(catalog,doc.data,fake,null,'owner',1,()=>{},false)
  assert.equal(ordinary.creative,false)
  assert.equal(ordinary.queries.previewCraft(command.recipe).ok,false)
  assert.equal(ordinary.dispatch({command}).ok,false)
  assert.equal(ordinary.snapshot().world.bag.counts[item('gravel')],1)
 }finally{restore()}
})
test('hard reset atomically replaces the factory and clears the previous backup; keeps display preferences',async()=>{
 const restore=browserStub()
 try{
  const {p,doc}=previousSave()
  let record:StoredRecord={slot:'main',generation:3,settledAtMs:doc.savedAtMs,current:doc,backup:structuredClone(doc)}
  const policies:BackupPolicy[]=[]
  const fake={async write(_owner:string,_epoch:number,generation:number,next:SaveDocument,settled:number,policy:BackupPolicy='rotate'){
   assert.equal(generation,record.generation);policies.push(policy)
   record={slot:'main',generation:generation+1,settledAtMs:settled,current:structuredClone(next),backup:policy==='clear'?null:policy==='keep'?record.backup:record.current}
   return record
  }} as unknown as Records
  const session=new Session(catalog,structuredClone(p),fake,record,'owner',1,()=>{},false)
  let notices=0;session.subscribe((_,notice)=>{if(notice.kind==='commit'&&notice.commit.changed.reset)notices++})
  const result=await session.hardReset();assert.ok(result.ok)
  assert.ok(result.value.events.some(e=>e.type==='hardReset'));assert.equal(notices,1)
  const s=session.snapshot()
  assert.equal(s.world.tick,0);assert.deepEqual(s.world.bag,{counts:{},tools:{}})
  assert.deepEqual(s.world.progress.done,[]);assert.deepEqual(s.world.progress.eras,[catalog.start.era]);assert.deepEqual(s.world.edges,{})
  assert.equal(Object.keys(s.world.nodes).length,catalog.start.nodes.length);assert.equal(s.clock.credits,0)
  assert.deepEqual(s.ui.pins,[]);assert.deepEqual(s.ui.tracked,[quest('hello')]);assert.equal(s.ui.active,'tasks')
  assert.deepEqual(s.ui.prefs,p.ui.prefs);assert.equal(s.ui.sidebar.width,410)
  assert.equal(record.backup,null);assert.deepEqual(policies,['clear']);assert.ok(validatePayload(record.current.data,catalog))
  assert.deepEqual(record.current.data.world,s.world)
  assert.equal((await session.restoreBackup()).ok,false)
 }finally{restore()}
})
test('failed or read-only reset leaves the previous progress intact',async()=>{
 const restore=browserStub()
 try{
  const {p,doc}=previousSave()
  const record:StoredRecord={slot:'main',generation:1,settledAtMs:doc.savedAtMs,current:doc,backup:null}
  let writes=0
  const fake={async write(){writes++;throw Error('storage failed')}} as unknown as Records
  const session=new Session(catalog,structuredClone(p),fake,record,'owner',1,()=>{},false)
  const old=JSON.stringify(session.snapshot())
  assert.deepEqual(await session.hardReset(),{ok:false,error:{code:'STORAGE_FAILED',subject:undefined}})
  assert.equal(JSON.stringify(session.snapshot()),old);assert.equal(writes,1)
  const readonlySession=new Session(catalog,structuredClone(p),fake,record,'owner',1,()=>{},true)
  const readResult=await readonlySession.hardReset()
  assert.equal(readResult.ok,false);assert.equal(writes,1)
  assert.equal(readonlySession.snapshot().world.tick,1200)
 }finally{restore()}
})

test('legacy save is available for export but is not imported into the new quest version',async()=>{
 const restore=browserStub()
 try{
  const {doc:old}=previousSave();old.contentVersion='m1'
  const fake={async write(_owner:string,_epoch:number,previous:number,current:SaveDocument,settledAtMs:number){
   return {slot:'main:'+catalog.version,generation:previous+1,current:structuredClone(current),settledAtMs,backup:null}
  }} as unknown as Records
  const session=new Session(catalog,initial(catalog),fake,null,'owner',1,()=>{},false,false,old)
  assert.equal(session.hasLegacySave,true)
  const archived=session.exportLegacyJson();assert.ok(archived.ok);assert.deepEqual(JSON.parse(archived.value),old)
  const r=await session.importJson(archived.value)
  assert.equal(r.ok,false);if(!r.ok)assert.equal(r.error.code,'UNSUPPORTED_VERSION')
  assert.ok((await session.hardReset()).ok)
  assert.deepEqual(session.exportLegacyJson(),archived)
 }finally{restore()}
})
test('hard reset waits for an in-flight save before clearing its backup',async()=>{
 const restore=browserStub()
 try{
  const {p,doc}=previousSave()
  let record:StoredRecord={slot:'main',generation:3,settledAtMs:doc.savedAtMs,current:doc,backup:null}
  let finish!:()=>void
  const policies:BackupPolicy[]=[]
  const fake={async write(_owner:string,_epoch:number,generation:number,next:SaveDocument,settled:number,policy:BackupPolicy='rotate'){
   policies.push(policy)
   if(policy==='rotate')await new Promise<void>(resolve=>{finish=resolve})
   assert.equal(generation,record.generation)
   record={slot:'main',generation:generation+1,settledAtMs:settled,current:structuredClone(next),backup:policy==='clear'?null:record.current}
   return record
  }} as unknown as Records
  const session=new Session(catalog,p,fake,record,'owner',1,()=>{},false)
  const saving=session.save(),resetting=session.hardReset()
  assert.deepEqual(policies,['rotate']);finish()
  assert.ok((await saving).ok);assert.ok((await resetting).ok)
  assert.deepEqual(policies,['rotate','clear']);assert.equal(record.backup,null);assert.equal(record.current.data.world.tick,0)
 }finally{restore()}
})
test('quest notices independently expire after five seconds with newest first',t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const q=useToastQueue()
 q.push('第一任务 任务完成','quest')
 t.mock.timers.tick(1000)
 q.push('第二任务 任务完成','quest')
 assert.deepEqual(q.entries.value.map(x=>x.text),['第二任务 任务完成','第一任务 任务完成'])
 t.mock.timers.tick(3999);assert.equal(q.entries.value.length,2)
 t.mock.timers.tick(1);assert.deepEqual(q.entries.value.map(x=>x.text),['第二任务 任务完成'])
 t.mock.timers.tick(1000);assert.equal(q.entries.value.length,0)
 q.push('任务完成','quest');q.clear();t.mock.timers.tick(5000);assert.equal(q.entries.value.length,0)
})

test('automatic save runs every 60 seconds and announces only completed writes',async t=>{
 t.mock.timers.enable({apis:['setInterval']})
 const restore=browserStub()
 try{
  Object.assign(window,{setInterval})
  const {p,doc}=previousSave();p.clock.speed='paused'
  let writes=0,finish!:()=>void,fail=false
  let record:StoredRecord={slot:'main',generation:1,settledAtMs:doc.savedAtMs,current:doc,backup:null}
  const fake={async write(_owner:string,_epoch:number,generation:number,next:SaveDocument,settled:number){
   writes++;await new Promise<void>(resolve=>{finish=resolve})
   if(fail)throw Error('storage failed')
   assert.equal(generation,record.generation)
   record={slot:'main',generation:generation+1,settledAtMs:settled,current:next,backup:record.current}
   return record
  }} as unknown as Records
  const session=new Session(catalog,p,fake,record,'owner',1,()=>{},false)
  const saved:number[]=[],faults:string[]=[]
  session.subscribe((_,n)=>{if(n.kind==='saved')saved.push(n.generation);if(n.kind==='status'&&n.fault)faults.push(n.fault.code)})
  t.mock.timers.tick(59999);assert.equal(writes,0)
  t.mock.timers.tick(1);assert.equal(writes,1);assert.deepEqual(saved,[])
  const manual=session.save();assert.equal(writes,1) // same in-flight write
  finish();assert.ok((await manual).ok);assert.deepEqual(saved,[2])
  t.mock.timers.tick(59999);assert.equal(writes,1)
  fail=true;t.mock.timers.tick(1);assert.equal(writes,2)
  const failed=session.save();finish();assert.equal((await failed).ok,false)
  assert.deepEqual(saved,[2]);assert.deepEqual(faults,['STORAGE_FAILED'])
 }finally{restore()}
})

test('save and task notifications share one newest-first queue with distinct lifetimes',t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const q=useToastQueue()
 q.push('任务完成','quest');t.mock.timers.tick(750);q.push('存档已保存')
 assert.deepEqual(q.entries.value.map(e=>e.text),['存档已保存','任务完成'])
 t.mock.timers.tick(1999);assert.deepEqual(q.entries.value.map(e=>e.text),['存档已保存','任务完成'])
 t.mock.timers.tick(1);assert.deepEqual(q.entries.value.map(e=>e.text),['任务完成'])
 t.mock.timers.tick(2250);assert.deepEqual(q.entries.value,[])
})

test('fast credits exhausted from pause stop the clock without extra normal ticks',()=>{
 const c={...initial(catalog).clock,speed:'fast' as const,credits:2}
 const paused=advance(c,1000,'paused')
 assert.equal(paused.fastSteps,2);assert.equal(paused.normalSteps,0)
 assert.equal(paused.next.speed,'paused');assert.equal(paused.next.fractionMs,0)
 const normal=advance(c,240,'normal')
 assert.equal(normal.fastSteps,2);assert.equal(normal.normalSteps,1);assert.equal(normal.next.speed,'normal')
})

test('temporary fast mode remembers the original playback state in saves and on visibility changes',()=>{
 const restore=browserStub()
 try{
  for(const speed of ['normal','paused'] as const){
   const p=initial(catalog);p.clock.speed=speed;p.clock.credits=1000
   const session=new Session(catalog,p,{} as Records,null,'owner',1,()=>{},false)
   assert.ok(session.dispatch({command:{type:'speed',speed:'fast'}}).ok)
   assert.equal(session.snapshot().clock.speed,'fast')
   const saved=session.exportJson();assert.ok(saved.ok)
   assert.equal(JSON.parse(saved.value).data.clock.speed,speed)
   assert.ok(session.dispatch({command:{type:'speed',speed}}).ok)
   assert.equal(session.snapshot().clock.speed,speed)
   assert.ok(session.dispatch({command:{type:'speed',speed:'fast'}}).ok)
   // Backgrounding must stop the temporary boost even if pointer-up never arrives.
   Object.assign(document,{hidden:true});document.dispatchEvent(new Event('visibilitychange'))
   assert.equal(session.snapshot().clock.speed,speed)
   Object.assign(document,{hidden:false});document.dispatchEvent(new Event('visibilitychange'))
  }
 }finally{restore()}
})
