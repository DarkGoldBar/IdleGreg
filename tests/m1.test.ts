import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {item,recipe,quest,device} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld,machine} from '../src/core/engine.ts'
import {initial} from '../src/app/session.ts'
import {advance,offline} from '../src/app/clock.ts'
import {queries} from '../src/core/queries.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {GameCommand} from '../src/contracts/commands.ts'
import type {ItemId,NodeId} from '../src/contracts/model.ts'
const n=(i:number)=>`n:${i}` as NodeId
function helper(seed=7){
 const e=new FactoryEngine(catalog,newWorld(catalog,seed)),w=()=>e.world()
 const doCmd=(cmd:GameCommand)=>{const r=e.execute(cmd);assert.ok(r.ok,JSON.stringify({cmd,r}));return r}
 const qty=(s:string)=>w().bag.counts[item(s)]??0
 const step=(t:number)=>{for(let i=0;i<t;i++)e.step()}
 const craft=(s:string,count=1)=>{for(let i=0;i<count;i++)doCmd({type:'craft',recipe:recipe(s)})}
 const collect=(node:NodeId)=>doCmd({type:'collect',node})
 const place=(s:string)=>{const r=doCmd({type:'place',item:item(s),at:{x:0,y:0}});assert.ok(r.ok);return r.value.events.find(x=>x.type==='placed')!.node}
 const deposit=(node:NodeId,slot:string,s:string,count:number)=>doCmd({type:'deposit',target:{node,slot},stack:{item:item(s),count}})
 const withdraw=(node:NodeId,slot:string,count:number)=>doCmd({type:'withdraw',source:{node,slot},count})
 const acquire=(s:string,count:number)=>{for(let i=0;qty(s)<count&&i<1000;i++)collect(n(1));assert.ok(qty(s)>=count,s)}
 const smelt=(node:NodeId,s:string,count:number)=>{deposit(node,'in.0',s,count);step(50*count+5);const out=w().nodes[node]!.slots['out.0'];assert.ok(out&&out.count>=count,JSON.stringify({node,s,count,out}));withdraw(node,'out.0',out.count)}
 const wood=(count:number)=>{while(qty('log')<count){if(!w().nodes[n(3)]!.runtime.harvest)step(600);collect(n(3))}}
 const planks=(count:number)=>{while(qty('plank')<count){wood(1);craft('planks')}}
 const sticks=(count:number)=>{while(qty('stick')<count){planks(1);craft('sticks')}}
 const cobble=(count:number)=>{while(qty('cobble')<count){step(320);collect(n(2),)}}
 const claim=(id:string)=>doCmd({type:'claimQuest',quest:quest(id)})
 const bootstrap=()=>{assert.deepEqual(Object.keys(w().nodes),['n:1']);assert.equal(Object.keys(w().bag.counts).length,0);collect(n(1));claim('hello');assert.equal(place('cobble_gen'),n(2));cobble(1);claim('cobble');assert.equal(place('planter'),n(3));doCmd({type:'plant',node:n(3),crop:'crop:rubber',soil:item('dirt')});planks(3);cobble(6);craft('sample_ore');assert.equal(place('sample_ore'),n(4))}
 const start=()=>{bootstrap();cobble(8);craft('furnace');const f=place('furnace');acquire('raw_coal',1);planks(1);deposit(f,'fuel.0','plank',1);smelt(f,'raw_coal',1);assert.ok(w().progress.done.includes(quest('furnace')));return f}
 const bronze=(f:NodeId)=>{acquire('raw_copper',3);acquire('raw_tin',1);planks(8);deposit(f,'fuel.0','plank',8);smelt(f,'raw_copper',3);smelt(f,'raw_tin',1);cobble(3);smelt(f,'cobble',3);sticks(1);craft('mortar');craft('copper_dust',3);craft('tin_dust');craft('bronze_dust');smelt(f,'bronze_dust',1);assert.ok(w().progress.done.includes(quest('bronze')));assert.ok(w().progress.eras.includes('era:bronze'));assert.equal(qty('bronze'),1)}
 return {e,w,doCmd,qty,step,craft,collect,place,deposit,withdraw,acquire,smelt,wood,planks,sticks,cobble,bootstrap,start,bronze,claim}
}
test('M1: empty backpack to bronze using only one furnace and public commands',()=>{const h=helper();const f=h.start();h.bronze(f);assert.equal(Object.keys(h.w().edges).length,0)})
test('M1: tin pipes before bronze and two-furnace fuel line using public commands',()=>{
 const h=helper(13),a=h.start()
 h.acquire('raw_iron',12);h.planks(18);h.deposit(a,'fuel.0','plank',18);h.smelt(a,'raw_iron',12)
 h.sticks(2);h.craft('smith_hammer');h.craft('wrench');h.acquire('raw_tin',1);h.smelt(a,'raw_tin',1);h.craft('tin_plate');h.craft('tin_pipe');assert.equal(h.qty('tin_pipe'),2)
 h.cobble(16);h.craft('furnace',2);const b=h.place('furnace'),c=h.place('furnace')
 const link=(to:NodeId)=>h.doCmd({type:'connect',from:{node:a,port:'out'},to:{node:to,port:'fuel'},material:item('tin_pipe')})
 link(b);link(c);assert.equal(h.qty('tin_pipe'),0)
 h.acquire('raw_coal',6);h.planks(8);h.deposit(a,'fuel.0','plank',8);h.deposit(a,'in.0','raw_coal',6);h.step(310)
 assert.equal(h.w().nodes[b]!.slots['fuel.0']?.count,3);assert.equal(h.w().nodes[c]!.slots['fuel.0']?.count,3)
 h.acquire('raw_copper',3);h.acquire('raw_tin',1);h.smelt(b,'raw_copper',3);h.smelt(c,'raw_tin',1);h.cobble(3);h.planks(3);h.deposit(a,'fuel.0','plank',3);h.smelt(a,'cobble',3);h.sticks(1);h.craft('mortar');h.craft('copper_dust',3);h.craft('tin_dust');h.craft('bronze_dust');h.smelt(b,'bronze_dust',1);assert.ok(h.w().progress.eras.includes('era:bronze'))
 const e=Object.values(h.w().edges)[0]!;const before=JSON.stringify(h.w());const bad=h.e.execute({type:'reconnect',edge:e.id,from:e.from,to:{node:n(1),port:'in'},material:e.material});assert.equal(bad.ok,false);assert.equal(JSON.stringify(h.w()),before);h.doCmd({type:'disconnect',edge:e.id});assert.equal(h.qty('tin_pipe'),1);assert.equal(h.e.execute({type:'disconnect',edge:e.id}).ok,false)
})
test('atomic failed craft, durable bronze hammer and optional task chain',()=>{const h=helper();const old=JSON.stringify(h.w());assert.equal(h.e.execute({type:'craft',recipe:recipe('bronze_hammer')}).ok,false);assert.equal(JSON.stringify(h.w()),old);const f=h.start();h.bronze(f);h.acquire('raw_copper',3);h.acquire('raw_tin',1);h.planks(12);h.deposit(f,'fuel.0','plank',12);h.smelt(f,'raw_copper',3);h.smelt(f,'raw_tin',1);h.craft('copper_dust',3);h.craft('tin_dust');h.craft('bronze_dust');h.smelt(f,'bronze_dust',5);h.sticks(1);h.craft('bronze_hammer');h.cobble(1);h.craft('gravel');h.craft('sand');h.craft('dust');h.doCmd({type:'convert',node:n(2),recipe:recipe('clay')});h.craft('clay_ball');h.smelt(f,'clay_ball',1);const tool=Object.values(h.w().bag.tools).find(t=>t?.item===item('bronze_hammer'))!;assert.equal(tool.durability,253);assert.ok(h.w().progress.done.includes(quest('bronze_hammer')));assert.ok(h.w().progress.done.includes(quest('clay')));assert.ok(h.w().progress.done.includes(quest('brick')))})
test('sample retained and cobble cap',()=>{const h=helper();h.bootstrap();h.step(1000);assert.equal(h.w().nodes[n(2)]!.slots['out.0']!.count,64);h.acquire('raw_tin',1);h.deposit(n(4),'sample.0','raw_tin',1);const before=h.qty('raw_tin');h.collect(n(4));h.collect(n(4));assert.equal(h.qty('raw_tin'),before+2);assert.equal(h.w().nodes[n(4)]!.slots['sample.0']!.count,1)})
test('clock normal, fast, pause and offline accounting',()=>{const p=initial(catalog);assert.equal(advance(p.clock,720000).normalSteps,3600);const fast={...p.clock,speed:'fast' as const,credits:3600};assert.equal(advance(fast,72000).fastSteps,3600);assert.equal(advance({...fast,credits:2},240).normalSteps,1);assert.equal(advance({...p.clock,speed:'paused'},10000).normalSteps,0);assert.equal(offline(p.clock,3600000).credits,3600);assert.equal(offline(p.clock,-200).credits,0)})
test('snapshot validation rejects unknown inventory and bad topology',()=>{const p=initial(catalog);assert.ok(validatePayload(p,catalog));const bad=structuredClone(p);bad.world.bag.counts[item('unknown')]=1;assert.equal(validatePayload(bad,catalog),false);const bad2=structuredClone(p);bad2.world.edges['e:1']={id:'e:1',from:{node:n(1),port:'out'},to:{node:n(2),port:'in'},material:item('tin_pipe')};assert.equal(validatePayload(bad2,catalog),false)})
test('queries return sources, uses and correct craft status',()=>{const h=helper();const q=queries(catalog,h.w,()=>[],()=>[]);assert.ok(q.sources(item('cobble')).some(x=>x.kind==='gather'));assert.ok(q.uses(item('cobble')).includes(recipe('furnace')));assert.equal(q.previewCraft(recipe('furnace')).ok,false);h.bootstrap();h.cobble(8);assert.equal(q.previewCraft(recipe('furnace')).ok,true)})
