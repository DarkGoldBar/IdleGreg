import test from 'node:test'
import assert from 'node:assert/strict'
import {FactoryEngine,newWorld,machine} from '../src/core/engine.ts'
import {catalog} from '../src/content/compile.ts'
import {device,item,recipe} from '../src/content/catalog.ts'
import {transport} from '../src/core/logistics.ts'
import type {World} from '../src/contracts/state.ts'
import type {NodeId,EdgeId} from '../src/contracts/model.ts'
import type {GameEvent} from '../src/contracts/commands.ts'
const node=(n:number)=>`n:${n}` as NodeId
const edge=(n:number)=>`e:${n}` as EdgeId
const set=(w:World,n:number,id:string)=>{const m=machine(catalog,node(n),device(id));w.nodes[m.id]=m;w.next.node=Math.max(w.next.node,n+1);return m}
const link=(w:World,n:number,a:number,b:number,to='in')=>{w.edges[edge(n)]={id:edge(n),from:{node:node(a),port:'out'},to:{node:node(b),port:to},material:item('tin_pipe')};w.next.edge=Math.max(w.next.edge,n+1)}
test('three senders rotate against one available receiving slot',()=>{
 const w=newWorld(catalog,3)
 for(let i=7;i<=9;i++){const m=set(w,i,'chest');m.slots['store.0']={item:item('coal'),count:10};link(w,i-6,i,10,'fuel')}
 const f=set(w,10,'furnace');const used:number[]=[]
 for(let i=0;i<6;i++){f.slots['fuel.0']={item:item('coal'),count:63};const ev:GameEvent[]=[];transport(w,catalog,ev);const t=ev.filter(x=>x.type==='transferred');assert.equal(t.length,1);assert.equal(f.slots['fuel.0']?.count,64);used.push(Number(t[0].edge.slice(2)))}
 assert.deepEqual(used,[1,2,3,1,2,3])
})
test('hopper planter skips incompatible first slot; shared edge throughput',()=>{
 const w=newWorld(catalog,3),p=set(w,7,'hopper_planter'),f=set(w,8,'furnace')
 p.slots['out.0']={item:item('resin'),count:12};p.slots['out.1']={item:item('log'),count:3};link(w,1,7,8,'fuel')
 const ev:GameEvent[]=[];transport(w,catalog,ev);assert.equal(p.slots['out.0']?.count,12);assert.equal(p.slots['out.1']?.count,2);assert.equal(f.slots['fuel.0']?.count,1);assert.equal(ev.length,1)
})
test('one tick never traverses two edges; full destination retains stock',()=>{
 const w=newWorld(catalog),a=set(w,7,'chest'),b=set(w,8,'chest'),c=set(w,9,'chest')
 a.slots['store.0']={item:item('copper'),count:1};link(w,1,7,8);link(w,2,8,9)
 transport(w,catalog,[]);assert.equal(a.slots['store.0'],null);assert.equal(b.slots['store.0']?.count,1);assert.equal(c.slots['store.0'],null)
 for(const s of Object.keys(c.slots))c.slots[s]={item:item('tin'),count:64}
 transport(w,catalog,[]);assert.equal(b.slots['store.0']?.count,1)
})
test('completed blocked batch retains product across restore and dismantle, no duplicate input',()=>{
 const w=newWorld(catalog),m=set(w,7,'furnace');m.slots['out.0']={item:item('tin'),count:64}
 if(m.runtime.kind!=='furnace')throw Error()
 m.runtime.batch={recipe:recipe('smelt_copper'),locked:[{item:item('raw_copper'),count:1}],products:[{item:item('copper'),count:1}],remainingMc:0,phase:'blocked'}
 const e=new FactoryEngine(catalog,structuredClone(w));e.step();const save=structuredClone(e.world());const restored=new FactoryEngine(catalog,save)
 assert.equal(restored.execute({type:'dismantle',node:node(7)}).ok,true);assert.equal(restored.world().bag.counts[item('copper')],1);assert.equal(restored.world().bag.counts[item('tin')],64);assert.equal(restored.world().bag.counts[item('raw_copper')],undefined);assert.equal(restored.execute({type:'dismantle',node:node(7)}).ok,false)
})
test('hopper harvest waits when storage full, locked drops survive state copy',()=>{
 const w=newWorld(catalog),m=set(w,7,'hopper_planter');if(m.runtime.kind!=='hopperPlanter')throw Error()
 m.slots['seed.0']={item:item('sapling'),count:1};m.slots['soil.0']={item:item('dirt'),count:1};m.runtime.elapsedMc=1200;m.runtime.harvest=[{item:item('log'),count:3},{item:item('resin'),count:1}]
 for(const k of Object.keys(m.slots).filter(k=>k.startsWith('out.')))m.slots[k]={item:item('stone'),count:64}
 const e=new FactoryEngine(catalog,w);const seed=e.world().randomState;e.step();const next=e.world().nodes[node(7)]!;assert.deepEqual((next.runtime as any).harvest,m.runtime.harvest);assert.equal(seed,e.world().randomState)
 e.execute({type:'withdraw',source:{node:node(7),slot:'out.0'},count:64});e.execute({type:'withdraw',source:{node:node(7),slot:'out.1'},count:64});e.step();assert.equal((e.world().nodes[node(7)]!.runtime as any).harvest,null);assert.equal(e.world().nodes[node(7)]!.slots['out.0']?.count,3)
})
