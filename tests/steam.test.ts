import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {item,device,recipe,quest} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld,machine} from '../src/core/engine.ts'
import {queries} from '../src/core/queries.ts'
import {transportFluids,fluidAmount} from '../src/core/fluids.ts'
import type {NodeId} from '../src/contracts/model.ts'
import type {GameCommand} from '../src/contracts/commands.ts'
import type {World} from '../src/contracts/state.ts'
const w0=()=>{const w=newWorld(catalog,123);w.progress.eras.push('era:bronze');return w}
function add(w:World,kind:string){const id=`n:${w.next.node++}` as NodeId;const m=machine(catalog,id,device(kind));w.nodes[id]=m;return m}
const run=(e:FactoryEngine,c:GameCommand)=>{const r=e.execute(c);assert.ok(r.ok,JSON.stringify({c,r}));return r.value}
const step=(e:FactoryEngine,n:number)=>{for(let i=0;i<n;i++)e.step()}
const state=(e:FactoryEngine,id:NodeId)=>e.world().nodes[id]!
function connect(e:FactoryEngine,a:NodeId,aport:string,b:NodeId,bport:string){run(e,{type:'connect',from:{node:a,port:aport},to:{node:b,port:bport},material:item('bronze_fluid_pipe')})}
test('bronze ore pool and market unlock at bronze; purchases are atomic and repeatable',()=>{
 const w=newWorld(catalog,1),e=new FactoryEngine(catalog,w),q=queries(catalog,()=>e.world(),()=>[],()=>[])
 e.world().bag.counts[item('gold')]=2
 assert.equal(e.execute({type:'buy',item:item('sugar_cane')}).ok,false)
 assert.ok(!q.sources(item('raw_gold')).length);assert.equal(q.recipe(recipe('smelt_iron')).ok,false)
 for(let i=0;i<20;i++){run(e,{type:'collect',node:'n:1'});assert.equal(e.world().bag.counts[item('raw_gold')],undefined)}
 e.world().progress.eras.push('era:bronze')
 assert.ok(q.sources(item('raw_gold')).some(x=>x.kind==='gather'));assert.ok(q.sources(item('sugar_cane')).some(x=>x.kind==='market'))
 assert.ok(q.recipe(recipe('smelt_iron')).ok)
 assert.equal(q.recipe(recipe('steam_boiler')).ok,false)
 e.world().progress.done.push(quest('primitive_pump'));assert.ok(q.recipe(recipe('steam_boiler')).ok)
 run(e,{type:'buy',item:item('sugar_cane')});run(e,{type:'buy',item:item('sugar_cane')})
 assert.equal(e.world().bag.counts[item('gold')],undefined);assert.equal(e.world().bag.counts[item('sugar_cane')],2)
 const before=JSON.stringify(e.world());assert.equal(e.execute({type:'buy',item:item('sugar_cane')}).ok,false);assert.equal(JSON.stringify(e.world()),before)
})
test('fluid split is balanced, tanks do not mix or pass through in one update; lengths and media validated',()=>{
 const w=w0(),p=add(w,'primitive_pump'),b=add(w,'steam_boiler'),c=add(w,'steam_boiler'),t=add(w,'bronze_tank'),a=add(w,'alloy_smelter')
 w.bag.counts[item('bronze_fluid_pipe')]=5;p.fluids!.water={fluid:'water',amount:121}
 const e=new FactoryEngine(catalog,w);connect(e,p.id,'water',b.id,'water');connect(e,p.id,'water',c.id,'water')
 const bad=e.execute({type:'connect',from:{node:p.id,port:'water'},to:{node:a.id,port:'steam'},material:item('bronze_fluid_pipe')});assert.equal(bad.ok,false)
 transportFluids(e.world(),catalog,[])
 const counts=[fluidAmount(state(e,b.id),'water'),fluidAmount(state(e,c.id),'water')];assert.equal(counts.reduce((n,x)=>n+x,0),121);assert.ok(Math.abs(counts[0]-counts[1])<=1)
 connect(e,b.id,'steam',t.id,'in');connect(e,t.id,'out',a.id,'steam')
 state(e,b.id).fluids!.steam={fluid:'steam',amount:200}
 transportFluids(e.world(),catalog,[]);assert.equal(fluidAmount(state(e,t.id),'store'),120);assert.equal(fluidAmount(state(e,a.id),'steam'),0)
 transportFluids(e.world(),catalog,[]);assert.equal(fluidAmount(state(e,a.id),'steam'),120)
 state(e,t.id).fluids!.store={fluid:'water',amount:50};transportFluids(e.world(),catalog,[])
 assert.equal(fluidAmount(state(e,a.id),'steam'),120);assert.equal(state(e,t.id).fluids!.store?.fluid,'water')
 run(e,{type:'drain',node:t.id,tank:'store'});assert.equal(state(e,t.id).fluids!.store,null)
})
test('alloy catalyst is not consumed, steam-starvation preserves inputs and mold swaps pause the current batch',()=>{
 const w=w0(),m=add(w,'alloy_smelter')
 m.slots['in.0']={item:item('glass_dust'),count:2};m.slots['mold.0']={item:item('mold_ball'),count:1}
 m.fluids!.steam={fluid:'steam',amount:16};const e=new FactoryEngine(catalog,w)
 e.step();const first=structuredClone(state(e,m.id).runtime);assert.equal(first.kind,'process');assert.ok(first.batch)
 step(e,10);assert.deepEqual(state(e,m.id).runtime,first)
 run(e,{type:'withdraw',source:{node:m.id,slot:'mold.0'},count:1})
 state(e,m.id).fluids!.steam={fluid:'steam',amount:10000};step(e,100);assert.deepEqual(state(e,m.id).runtime,first)
 run(e,{type:'deposit',target:{node:m.id,slot:'mold.0'},stack:{item:item('mold_ball'),count:1}})
 step(e,100);assert.equal(state(e,m.id).slots['out.0']?.item,item('glass_tube'));assert.equal(state(e,m.id).slots['out.0']?.count,2);assert.equal(state(e,m.id).slots['mold.0']?.count,1)
})
