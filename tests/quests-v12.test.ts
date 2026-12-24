import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,compile} from '../src/content/compile.ts'
import {content,item,quest,tag} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld} from '../src/core/engine.ts'
import {queries} from '../src/core/queries.ts'
import {initial} from '../src/app/session.ts'
import {readPayload} from '../src/app/saveMigration.ts'
import type {SaveDocument} from '../src/contracts/session.ts'

const stoneMain=content.quests.filter(q=>q.chapter==='era:primitive'&&q.line==='main')
function bronzeStart(){
 const p=initial(catalog)
 p.world.progress.done=stoneMain.map(q=>q.id)
 p.world.progress.met=Object.fromEntries(stoneMain.map(q=>[q.id,q.needs.map((_,i)=>i)]))
 p.world.progress.eras.push('era:bronze')
 p.ui.tracked=[quest('coke_oven')]
 return p
}
const document=(data:ReturnType<typeof initial>):SaveDocument=>({format:'IdleGreg',schema:1,contentVersion:catalog.version,savedAtMs:1000,data})

test('manual task completion and explicit reward claim still work for a synthetic bronze quest',()=>{
 const src=structuredClone(content);src.quests.push({id:quest('bronze_dummy'),titleKey:'dummy',textKey:'dummy',chapter:'era:bronze',line:'main',after:[quest('bronze')],needs:[],rewards:[{item:item('cobble'),count:1}]});const compiled=compile(src);assert.ok(compiled.ok);const c=compiled.catalog
 const id=quest('bronze_dummy'),command={type:'completeQuest',quest:id} as const,claim={type:'claimQuest',quest:id} as const
 const fresh=new FactoryEngine(c,newWorld(c))
 assert.equal(fresh.execute(command).ok,false)
 assert.equal(fresh.execute(claim).ok,false)
 assert.equal(fresh.execute({type:'completeQuest',quest:quest('hello')}).ok,false)
 const p=bronzeStart(),e=new FactoryEngine(c,p.world)
 const q=queries(c,()=>e.world(),()=>[],()=>p.ui.tracked)
 const view=()=>q.quests().find(x=>x.id===id)!
 assert.equal(view().status,'open');assert.equal(view().rewardPending,false)
 assert.equal(e.execute(claim).ok,false)
 // An unrelated acquisition must not automatically finish a zero-requirement quest.
 assert.ok(e.execute({type:'collect',node:'n:1'}).ok);assert.equal(view().status,'open')
 const result=e.execute(command);assert.ok(result.ok)
 assert.ok(result.value.changed.quests.includes(id))
 assert.equal(view().status,'done');assert.equal(view().rewardPending,true)
 assert.equal(e.world().bag.counts[item('cobble')],undefined)
 const pending=readPayload(document({...p,world:e.world()}),c);assert.ok(pending)
 assert.equal(queries(c,()=>pending.world,()=>[],()=>[]).quests().find(x=>x.id===id)?.rewardPending,true)
 assert.equal(e.execute(command).ok,false)
 const received=e.execute(claim);assert.ok(received.ok)
 assert.ok(received.value.events.some(ev=>ev.type==='bagAdded'))
 assert.ok(received.value.changed.quests.includes(id))
 assert.equal(e.world().bag.counts[item('cobble')],1)
 assert.equal(view().rewardPending,false);assert.equal(view().rewardClaimed,true)
 const saved=readPayload(document({...p,world:e.world()}),c);assert.ok(saved)
 assert.equal(new FactoryEngine(c,saved.world).execute(claim).ok,false)
 assert.equal(e.execute(claim).ok,false);assert.equal(e.world().bag.counts[item('cobble')],1)
})

test('reward claim adds every stack atomically, including tools, and can complete a dependent task',()=>{
 const c0=structuredClone(content)
 const root=c0.quests.find(q=>q.id===quest('hello'))!
 root.needs=[];root.rewards=[{item:item('cobble'),count:1},{item:item('bronze_hammer'),count:1}]
 const compiled=compile(c0);assert.ok(compiled.ok)
 const c=compiled.catalog,e=new FactoryEngine(c,newWorld(c))
 const claim={type:'claimQuest',quest:root.id} as const
 assert.ok(e.execute({type:'completeQuest',quest:root.id}).ok)
 assert.equal(e.world().progress.done.includes(quest('cobble')),false)
 assert.ok(e.execute(claim).ok)
 assert.equal(e.world().bag.counts[item('cobble')],1)
 assert.equal(Object.values(e.world().bag.tools).filter(t=>t?.item===item('bronze_hammer')).length,1)
 assert.ok(e.world().progress.done.includes(quest('cobble')))
 assert.equal(e.execute(claim).ok,false)
 // A failing stack at the end of a reward must not partially grant preceding stacks.
 root.rewards=[{item:item('bronze_hammer'),count:1},{item:item('cobble'),count:1}]
 const other=compile(c0);assert.ok(other.ok)
 const w=newWorld(other.catalog);w.bag.counts[item('cobble')]=Number.MAX_SAFE_INTEGER
 const e2=new FactoryEngine(other.catalog,w);assert.ok(e2.execute({type:'completeQuest',quest:root.id}).ok)
 const before=structuredClone(e2.world())
 assert.equal(e2.execute(claim).ok,false);assert.deepEqual(e2.world(),before)
})

test('tag requirements sum the amounts of different items in the tag',()=>{
 const src=structuredClone(content),root=src.quests.find(q=>q.id===quest('hello'))!
 root.needs[0].count=3
 const compiled=compile(src);assert.ok(compiled.ok)
 const c=compiled.catalog,w=newWorld(c)
 w.bag.counts[item('raw_tin')]=1;w.bag.counts[item('raw_copper')]=1
 const runtime=w.nodes['n:1']!.runtime
 assert.equal(runtime.kind,'randomOre')
 if(runtime.kind==='randomOre')runtime.nextOre=item('raw_iron')
 const e=new FactoryEngine(c,w),q=queries(c,()=>e.world(),()=>[],()=>[])
 const view=()=>q.quests().find(v=>v.id===root.id)!
 assert.deepEqual(view().requirements,[{index:0,held:2,required:3,met:false}])
 assert.ok(e.execute({type:'collect',node:'n:1'}).ok)
 assert.equal(view().status,'done');assert.equal(view().requirements[0].held,3)
 assert.equal(view().requirements[0].met,true)
 assert.ok(q.search('#粗矿').some(r=>r.id===item('raw_iron')))
 assert.deepEqual(q.search('#CU KUANG'),q.search('#粗矿'))
 assert.deepEqual(q.search('#raw_ores'),[])
 assert.ok(c.tags[tag('tools')]?.includes(item('bronze_hammer')))
 assert.ok(c.tags[tag('ingots')]?.includes(item('bronze')))
 assert.ok(c.tags[tag('plates')]?.includes(item('iron_plate')))
 assert.deepEqual(c.tags[tag('logs')],[item('log')])
 assert.deepEqual(c.tags[tag('planks')],[item('plank')])
})
