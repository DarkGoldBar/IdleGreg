import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,compile} from '../src/content/compile.ts'
import {content,item,quest,tag} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld} from '../src/core/engine.ts'
import {advanceTracked} from '../src/core/quests.ts'
import {queries} from '../src/core/queries.ts'
import {buildQuestTree} from '../src/ui/questTree.ts'
import {initial} from '../src/app/session.ts'
import {readPayload} from '../src/app/saveMigration.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {QuestDef} from '../src/contracts/content.ts'
import type {QuestId} from '../src/contracts/model.ts'
import type {SaveDocument} from '../src/contracts/session.ts'

const stoneMain=content.quests.filter(q=>q.chapter==='era:primitive'&&q.line==='main')
function bronzeStart(){
 const p=initial(catalog)
 p.world.progress.done=stoneMain.map(q=>q.id)
 p.world.progress.met=Object.fromEntries(stoneMain.map(q=>[q.id,q.needs.map((_,i)=>i)]))
 p.world.progress.eras.push('era:bronze')
 p.ui.tracked=[quest('bronze_dummy')]
 return p
}
const document=(data:ReturnType<typeof initial>):SaveDocument=>({format:'IdleGreg',schema:1,contentVersion:catalog.version,savedAtMs:1000,data})

test('dummy quest is manual, requires bronze, and awards only when explicitly claimed',()=>{
 const id=quest('bronze_dummy'),command={type:'completeQuest',quest:id} as const,claim={type:'claimQuest',quest:id} as const
 const fresh=new FactoryEngine(catalog,newWorld(catalog))
 assert.equal(fresh.execute(command).ok,false)
 assert.equal(fresh.execute(claim).ok,false)
 assert.equal(fresh.execute({type:'completeQuest',quest:quest('hello')}).ok,false)
 const p=bronzeStart(),e=new FactoryEngine(catalog,p.world)
 const q=queries(catalog,()=>e.world(),()=>[],()=>p.ui.tracked)
 const view=()=>q.quests().find(x=>x.id===id)!
 assert.equal(view().status,'open');assert.equal(view().rewardPending,false)
 assert.equal(e.execute(claim).ok,false)
 // An unrelated acquisition must not automatically finish a zero-requirement quest.
 assert.ok(e.execute({type:'collect',node:'n:1'}).ok);assert.equal(view().status,'open')
 const result=e.execute(command);assert.ok(result.ok)
 assert.ok(result.value.changed.quests.includes(id))
 assert.equal(view().status,'done');assert.equal(view().rewardPending,true)
 assert.equal(e.world().bag.counts[item('cobble')],undefined)
 const pending=readPayload(document({...p,world:e.world()}),catalog);assert.ok(pending)
 assert.equal(queries(catalog,()=>pending.world,()=>[],()=>[]).quests().find(x=>x.id===id)?.rewardPending,true)
 const tree=buildQuestTree(catalog,q.quests())
 assert.equal(tree[0].status,'done') // incomplete optional tasks don't block eras
 assert.equal(tree[1].pending,true);assert.equal(tree[1].children[0].pending,true)
 assert.equal(e.execute(command).ok,false)
 const received=e.execute(claim);assert.ok(received.ok)
 assert.ok(received.value.events.some(ev=>ev.type==='bagAdded'))
 assert.ok(received.value.changed.quests.includes(id))
 assert.equal(e.world().bag.counts[item('cobble')],1)
 assert.equal(view().rewardPending,false);assert.equal(view().rewardClaimed,true)
 assert.equal(buildQuestTree(catalog,q.quests())[1].pending,false)
 const saved=readPayload(document({...p,world:e.world()}),catalog);assert.ok(saved)
 assert.equal(new FactoryEngine(catalog,saved.world).execute(claim).ok,false)
 assert.equal(e.execute(claim).ok,false);assert.equal(e.world().bag.counts[item('cobble')],1)
})

function branchCatalog(){
 const make=(id:string,after:string[]=[],branch?:string[],line:QuestDef['line']='main'):QuestDef=>({
  id:quest(id),titleKey:quest(id),textKey:'text:'+id,chapter:'era:primitive',line,after:after.map(quest),branch,needs:[],rewards:[]
 })
 const src=structuredClone(content)
 src.quests=[make('root'),make('a1',['root'],['分支 A']),make('a2',['a1'],['分支 A']),make('b1',['root'],['分支 B']),make('join',['a2','b1']),make('optional',['root'],undefined,'side')]
 const compiled=compile(src);assert.ok(compiled.ok);return compiled.catalog
}
test('ordered branch tree and automatic pins advance through parallel dependencies and a join',()=>{
 const c=branchCatalog(),e=new FactoryEngine(c,newWorld(c))
 let tracked=advanceTracked(c,e.world(),[])
 assert.deepEqual(tracked,[quest('root')])
 const q=queries(c,()=>e.world(),()=>[],()=>tracked)
 const finish=(id:string)=>{
  const before=e.world();assert.ok(e.execute({type:'completeQuest',quest:quest(id)}).ok,id)
  tracked=advanceTracked(c,e.world(),tracked,before)
 }
 // Even if the first main was manually unpinned, both successors are auto-pinned.
 tracked=[]
 finish('root');assert.deepEqual(tracked,[quest('a1'),quest('b1')])
 const chapter=buildQuestTree(c,q.quests())[0]
 assert.deepEqual(chapter.children.map(n=>n.title),['root','分支 A','分支 B','join','可选任务'])
 const a=chapter.children[1];assert.equal(a.kind,'group');assert.equal(a.status,'open')
 if(a.kind==='group')assert.deepEqual(a.children.map(x=>x.title),['a1','a2'])
 tracked.push(quest('optional'))
 finish('a1');assert.deepEqual(tracked,[quest('b1'),quest('optional'),quest('a2')])
 finish('a2');assert.deepEqual(tracked,[quest('b1'),quest('optional')])
 assert.equal(e.execute({type:'completeQuest',quest:quest('join')}).ok,false)
 finish('optional');assert.deepEqual(tracked,[quest('b1')])
 finish('b1');assert.deepEqual(tracked,[quest('join')])
 finish('join');assert.deepEqual(tracked,[])
 assert.equal(buildQuestTree(c,q.quests())[0].status,'done')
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

test('same-version saves gain missing claim state while new saves preserve manual unpins',()=>{
 const p=initial(catalog);p.world.progress.done=[quest('hello')];p.world.progress.met[quest('hello')]=[0]
 delete (p.world.progress as Partial<typeof p.world.progress>).claimed
 p.ui.tracked=[quest('clay')]
 const restored=readPayload(document(p),catalog);assert.ok(restored)
 assert.deepEqual(restored.ui.tracked,[quest('clay'),quest('hello')]);assert.deepEqual(restored.world.progress.claimed,[])
 restored.ui.tracked=[quest('clay')]
 assert.deepEqual(readPayload(document(restored),catalog)?.ui.tracked,[quest('clay')])
 restored.world.progress.claimed=[quest('cobble')]
 assert.equal(validatePayload(restored,catalog),false)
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
 assert.ok(q.search('#raw_ores').some(r=>r.id===item('raw_iron')))
 assert.ok(c.tags[tag('tools')]?.includes(item('bronze_hammer')))
 assert.ok(c.tags[tag('ingots')]?.includes(item('bronze')))
 assert.ok(c.tags[tag('plates')]?.includes(item('iron_plate')))
 assert.deepEqual(c.tags[tag('logs')],[item('log')])
 assert.deepEqual(c.tags[tag('planks')],[item('plank')])
})

test('auto-pinned main tasks wait for rewards, including across branches and joins',()=>{
 const src=structuredClone(content),base=branchCatalog()
 src.quests=Object.values(base.quests).filter((q):q is QuestDef=>!!q).map(q=>structuredClone(q))
 for(const id of ['root','a1','optional'])src.quests.find(q=>q.id===quest(id))!.rewards=[{item:item('cobble'),count:1}]
 const compiled=compile(src);assert.ok(compiled.ok)
 const c=compiled.catalog,e=new FactoryEngine(c,newWorld(c))
 let tracked=advanceTracked(c,e.world(),[])
 const run=(type:'completeQuest'|'claimQuest',id:string)=>{
  const before=e.world();assert.ok(e.execute({type,quest:quest(id)}).ok)
  tracked=advanceTracked(c,e.world(),tracked,before)
 }
 run('completeQuest','root');assert.deepEqual(tracked,[quest('root')])
 // Completing a successor manually before claiming the ancestor does not move the auto pin.
 run('completeQuest','a1');assert.deepEqual(tracked,[quest('root')])
 run('claimQuest','root');assert.deepEqual(tracked,[quest('a1'),quest('b1')])
 tracked.push(quest('optional'))
 run('completeQuest','optional');assert.deepEqual(tracked,[quest('a1'),quest('b1'),quest('optional')])
 run('completeQuest','b1');assert.deepEqual(tracked,[quest('a1'),quest('optional')])
 // Claiming a manually unpinned main still advances to its successor.
 tracked=tracked.filter(id=>id!==quest('a1'))
 run('claimQuest','a1');assert.deepEqual(tracked,[quest('optional'),quest('a2')])
 run('completeQuest','a2');assert.deepEqual(tracked,[quest('optional'),quest('join')])
 run('claimQuest','optional');assert.deepEqual(tracked,[quest('join')])
 run('completeQuest','join');assert.deepEqual(tracked,[])
})
