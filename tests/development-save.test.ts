import test from 'node:test'
import assert from 'node:assert/strict'
import {openSession,initial} from '../src/app/session.ts'
import {Records} from '../src/platform/indexedDb.ts'
import {deployedCatalog as catalog} from './factory-fixture.ts'
import type {SaveDocument,StoredRecord} from '../src/contracts/session.ts'

// Minimal IndexedDB request/transaction double for the sequential save paths.
function storageStub(){
 const stores={records:new Map<string,StoredRecord>(),writers:new Map<string,{slot:string,owner:string,epoch:number}>()}
 const accessed:string[]=[]
 function request<T>(result:T){const req={result,onsuccess:()=>{}};queueMicrotask(()=>req.onsuccess());return req}
 const db={transaction(names:string|string[]){
  const tx={oncomplete:()=>{},objectStore(name:keyof typeof stores){
   assert.ok([names].flat().includes(name));accessed.push(name)
   const store=stores[name] as Map<string,{slot:string}>
   return {get(key:string){return request(structuredClone(store.get(key)))},put(value:{slot:string}){store.set(value.slot,structuredClone(value))}}
  }}
  setImmediate(()=>tx.oncomplete());return tx
 }} as unknown as IDBDatabase
 return {db,stores,accessed,indexedDB:{open:()=>request(db)}}
}

test('development sessions skip the lock and both save despite stale generations',async t=>{
 const storage=storageStub()
 const globals={window:Object.assign(new EventTarget(),{setInterval:()=>0}),document:Object.assign(new EventTarget(),{hidden:false}),indexedDB:storage.indexedDB,navigator:{get locks(){assert.fail('development must not access Web Locks')}}}
 for(const [name,value] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,name)
  Object.defineProperty(globalThis,name,{value,configurable:true})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else Reflect.deleteProperty(globalThis,name)})
 }
 const first=await openSession(catalog,false,true),second=await openSession(catalog,false,true)
 assert.equal(first.snapshot().status,'ready');assert.equal(second.snapshot().status,'ready')
 assert.ok(first.dispatch({command:{type:'sidebar',active:'inventory',open:true,width:320}}).ok)
 assert.ok(second.dispatch({command:{type:'sidebar',active:'recipes',open:true,width:320}}).ok)
 assert.deepEqual(await first.save(),{ok:true,value:3})
 assert.deepEqual(await second.save(),{ok:true,value:4})
 const stored=storage.stores.records.get('main:'+catalog.version)!
 assert.equal(stored.current.data.ui.active,'recipes');assert.equal(stored.backup?.data.ui.active,'inventory')
 const exported=second.exportJson();assert.ok(exported.ok)
 assert.ok((await first.importJson(exported.value)).ok)
 assert.ok((await second.hardReset()).ok)
 assert.ok((await first.save()).ok)
 assert.equal(first.snapshot().status,'ready');assert.equal(second.snapshot().status,'ready')
 assert.deepEqual(storage.stores.writers.size,0);assert.ok(!storage.accessed.includes('writers'))
 assert.ok((await first.close()).ok);assert.ok((await second.close()).ok)
})

test('production storage still rejects stale generations and obsolete writer tokens',async()=>{
 const {db}=storageStub(),records=new Records(db,'main:'+catalog.version)
 const doc:SaveDocument={format:'IdleGreg',schema:1,contentVersion:catalog.version,savedAtMs:Date.now(),data:initial(catalog)}
 const epoch=await records.claim('first')
 assert.equal((await records.write('first',epoch,0,doc,doc.savedAtMs)).generation,1)
 await assert.rejects(records.write('first',epoch,0,doc,doc.savedAtMs),/SAVE_CONFLICT/)
 const next=await records.claim('second')
 await assert.rejects(records.write('first',epoch,1,doc,doc.savedAtMs),/SAVE_CONFLICT/)
 assert.equal((await records.write('second',next,1,doc,doc.savedAtMs)).generation,2)
})
