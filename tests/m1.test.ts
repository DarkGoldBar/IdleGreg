import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../src/content/compile.ts'
import {basicCatalog} from '../src/content/basic.ts'
import {item,recipe,quest,device} from '../src/content/catalog.ts'
import {FactoryEngine,newWorld,machine} from '../src/core/engine.ts'
import {initial} from '../src/app/session.ts'
import {advance,offline} from '../src/app/clock.ts'
import {queries} from '../src/core/queries.ts'
import {validatePayload} from '../src/core/invariants.ts'
import type {GameCommand} from '../src/contracts/commands.ts'
import type {ItemId,NodeId} from '../src/contracts/model.ts'
const n=(i:number)=>`n:${i}` as NodeId
function helper(seed=7,c=catalog){
 const e=new FactoryEngine(c,newWorld(c,seed)),w=()=>e.world()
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
 const bronze=(f:NodeId)=>{acquire('raw_copper',3);acquire('raw_tin',1);planks(12);deposit(f,'fuel.0','plank',12);smelt(f,'raw_copper',3);smelt(f,'raw_tin',1);cobble(3);smelt(f,'cobble',3);sticks(1);craft('mortar');craft('copper_dust',3);craft('tin_dust');craft('bronze_dust');smelt(f,'bronze_dust',1);assert.ok(w().progress.done.includes(quest('bronze')));assert.ok(w().progress.eras.includes('era:bronze'));assert.equal(qty('bronze'),1)}
 return {e,w,doCmd,qty,step,craft,collect,place,deposit,withdraw,acquire,smelt,wood,planks,sticks,cobble,bootstrap,start,bronze,claim}
}
test('M1: empty backpack to bronze using only the basic pack, one furnace and public commands',()=>{const h=helper(7,basicCatalog);const f=h.start();h.bronze(f);assert.equal(Object.keys(h.w().edges).length,0)})
test('v2: tin pipe reward before bronze and crafted pipes after bronze, with two-furnace fuel line',()=>{
 const h=helper(13),a=h.start()
 h.claim('furnace');assert.equal(h.qty('tin_pipe'),1);h.acquire('raw_iron',12);assert.equal(h.e.execute({type:'deposit',target:{node:a,slot:'in.0'},stack:{item:item('raw_iron'),count:1}}).ok,false);h.bronze(a);h.planks(18);h.deposit(a,'fuel.0','plank',18);h.smelt(a,'raw_iron',12)
 h.sticks(2);h.craft('iron_hammer');h.craft('wrench');h.acquire('raw_tin',1);h.smelt(a,'raw_tin',1);h.craft('tin_plate');h.craft('tin_pipe');assert.equal(h.qty('tin_pipe'),3)
 h.cobble(16);h.craft('furnace',2);const b=h.place('furnace'),c=h.place('furnace')
 const link=(to:NodeId)=>h.doCmd({type:'connect',from:{node:a,port:'out'},to:{node:to,port:'fuel'},material:item('tin_pipe')})
 link(b);link(c);assert.equal(h.qty('tin_pipe'),1)
 h.acquire('raw_coal',6);h.planks(8);h.deposit(a,'fuel.0','plank',8);h.deposit(a,'in.0','raw_coal',6);h.step(310)
 assert.equal(h.w().nodes[b]!.slots['fuel.0']?.count,3);assert.equal(h.w().nodes[c]!.slots['fuel.0']?.count,3)
 h.acquire('raw_copper',3);h.acquire('raw_tin',1);h.smelt(b,'raw_copper',3);h.smelt(c,'raw_tin',1);assert.ok(h.w().progress.eras.includes('era:bronze'))
 const e=Object.values(h.w().edges)[0]!;const before=JSON.stringify(h.w());const bad=h.e.execute({type:'reconnect',edge:e.id,from:e.from,to:{node:n(1),port:'in'},material:e.material});assert.equal(bad.ok,false);assert.equal(JSON.stringify(h.w()),before);h.doCmd({type:'disconnect',edge:e.id});assert.equal(h.qty('tin_pipe'),2);assert.equal(h.e.execute({type:'disconnect',edge:e.id}).ok,false)
})
test('atomic failed craft, durable bronze hammer and optional task chain',()=>{const h=helper();const old=JSON.stringify(h.w());assert.equal(h.e.execute({type:'craft',recipe:recipe('bronze_hammer')}).ok,false);assert.equal(JSON.stringify(h.w()),old);const f=h.start();h.bronze(f);h.acquire('raw_copper',3);h.acquire('raw_tin',1);h.planks(12);h.deposit(f,'fuel.0','plank',12);h.smelt(f,'raw_copper',3);h.smelt(f,'raw_tin',1);h.craft('copper_dust',3);h.craft('tin_dust');h.craft('bronze_dust');h.smelt(f,'bronze_dust',5);h.sticks(1);h.craft('bronze_hammer');h.cobble(1);h.craft('gravel');h.craft('sand');h.craft('dust');h.doCmd({type:'convert',node:n(2),recipe:recipe('clay')});h.craft('clay_ball');h.smelt(f,'clay_ball',1);const tool=Object.values(h.w().bag.tools).find(t=>t?.item===item('bronze_hammer'))!;assert.equal(tool.durability,317);assert.ok(h.w().progress.done.includes(quest('bronze_hammer')));assert.ok(h.w().progress.done.includes(quest('clay')));assert.ok(h.w().progress.done.includes(quest('brick')))})
test('clock normal, fast, pause and offline accounting',()=>{const p=initial(catalog);assert.equal(advance(p.clock,720000).normalSteps,3600);const fast={...p.clock,speed:'fast' as const,credits:3600};assert.equal(advance(fast,72000).fastSteps,3600);assert.equal(advance({...fast,credits:2},240).normalSteps,1);assert.equal(advance({...p.clock,speed:'paused'},10000).normalSteps,0);assert.equal(offline(p.clock,3600000).credits,3600);assert.equal(offline(p.clock,-200).credits,0)})
test('snapshot validation rejects unknown inventory and bad topology',()=>{const p=initial(catalog);assert.ok(validatePayload(p,catalog));const bad=structuredClone(p);bad.world.bag.counts[item('unknown')]=1;assert.equal(validatePayload(bad,catalog),false);const bad2=structuredClone(p);bad2.world.edges['e:1']={id:'e:1',from:{node:n(1),port:'out'},to:{node:n(2),port:'in'},material:item('tin_pipe')};assert.equal(validatePayload(bad2,catalog),false)})
test('queries return sources, uses and correct craft status',()=>{const h=helper();const q=queries(catalog,h.w,()=>[],()=>[]);assert.ok(q.sources(item('cobble')).some(x=>x.kind==='gather'));assert.ok(q.uses(item('cobble')).includes(recipe('furnace')));assert.equal(q.previewCraft(recipe('furnace')).ok,false);h.bootstrap();h.cobble(8);assert.equal(q.previewCraft(recipe('furnace')).ok,true)})


// The large-volume part of the route uses a raw-resource stockpile, not crafted
// intermediates: every machine, tool, mold and circuit component is made through
// public commands. The stone chapter above is played from an empty backpack.
test('v2.0: real bronze-to-LV manufacturing route with all mandatory equipment',()=>{
 const h=helper(19),f=h.start();h.bronze(f)
 const w=h.w, stock:Record<string,number>={cobble:6000,log:6000,resin:100,raw_coal:600,raw_copper:900,raw_tin:400,raw_iron:600,raw_gold:20,raw_redstone:250,raw_diamond:10,raw_calcite:100,raw_gypsum:100,raw_sulfur:50}
 for(const [id,count] of Object.entries(stock))w().bag.counts[item(id)]=count
 const machines=new Map<string,NodeId>([['device:furnace',f],['device:cobble_gen',n(2)]])
 const preferred:Record<string,string>={bronze:'smelt_bronze',copper:'smelt_copper',iron:'smelt_iron',tin:'smelt_tin',coal:'smelt_coal',log:'',coke:'coal_coke',steel:'primitive_blast_furnace_wrought_iron_coal',bricks:'compress_bricks',red_alloy:'alloy_red_copper',brick_dust:'grind_bricks',clay_dust:'grind_clay',stone_dust:'grind_stone',quartz_sand_dust:'grind_sand',wood_dust:'macerate_log',raw_rubber:'extract_resin',glass:'cast_glass',glass_tube:'cast_glass_tube',resistor:'resistor_coal_dust',coke_brick:'smelt_coke_brick',brick:'smelt_brick',plank:'saw_planks',stick:'sticks'}
 const count=(id:ItemId)=>catalog.items[id]?.kind==='tool'?Object.values(w().bag.tools).filter(t=>t?.item===id).length:w().bag.counts[id]??0
 const matching=(match:any)=>match.item?[match.item as ItemId]:catalog.tags[match.tag]??[]
 const pick=(match:any)=>matching(match)[0] as ItemId
 const fuel=(id:NodeId)=>{const m=w().nodes[id]!,s=m.slots['fuel.0'];if(s&&s.item!==item('log')){h.withdraw(id,'fuel.0',s.count);h.deposit(id,'fuel.0','log',64)}else if(!s||s.count<8)h.deposit(id,'fuel.0','log',64-(s?.count??0))}
 let boiler:NodeId|undefined
 const step=(ticks:number)=>{for(let i=0;i<ticks;i++){if(boiler&&i%50===0)fuel(boiler);h.e.step();if(boiler)assert.ok(w().nodes[boiler],'boiler survived')}}
 const link=(from:NodeId,port:string,to:NodeId,target:string)=>{ensure(item('bronze_fluid_pipe'),1);h.doCmd({type:'connect',from:{node:from,port},to:{node:to,port:target},material:item('bronze_fluid_pipe')})}
 function node(id:string):NodeId{
  const existing=machines.get(id);if(existing)return existing
  const name=id.slice(7);ensure(item(name),1);const at=h.place(name);machines.set(id,at)
  if(name==='steam_boiler'){boiler=at;const pump=node('device:primitive_pump');link(pump,'water',at,'water');step(10);fuel(at)}
  else if(catalog.devices[id as keyof typeof catalog.devices]?.tanks?.some(t=>t.id==='steam'))link(node('device:steam_boiler'),'steam',at,'steam')
  return at
 }
 const stack:string[]=[]
 function ensure(id:ItemId,need:number){
  if(count(id)>=need)return
  const name=id.slice(5)
  assert.ok(!stack.includes(name),'cyclic '+[...stack,name].join(' > '))
  stack.push(name)
  try{
   if(name==='sugar_cane'){const planter=node('device:planter');if(!w().nodes[planter]!.slots['seed.0']){ensure(item('gold'),1);h.doCmd({type:'buy',item:id});h.deposit(planter,'seed.0','sugar_cane',1);ensure(item('sand'),1);h.deposit(planter,'soil.0','sand',1);}while(count(id)<need){step(300);h.collect(planter)}return}
   if(name==='creosote_bucket'||name==='water_bucket'){
    const machineId=node(name==='water_bucket'?'device:primitive_pump':'device:coke_oven'),tank=name==='water_bucket'?'water':'creosote'
    ensure(item('bucket'),need-count(id))
    while(count(id)<need){if(name==='creosote_bucket'&&(w().nodes[machineId]!.fluids?.creosote?.amount??0)<1000){ensure(item('coke'),count(item('coke'))+2)}else if(name==='water_bucket')while((w().nodes[machineId]!.fluids?.water?.amount??0)<1000)step(10)
     h.doCmd({type:'convert',node:machineId,recipe:recipe(name==='water_bucket'?'water':'creosote')})
    }return
   }
   const pref=name==='bricks'&&!machines.has('device:compressor')?'bricks':preferred[name],candidates=(catalog.producers[id]??[]).map(r=>catalog.recipes[r]!).filter(r=>w().progress.eras.includes(r.era))
   const rec=(pref?candidates.find(r=>r.id===recipe(pref)):undefined)??candidates.find(r=>r.id===recipe(name))??candidates[0]
   assert.ok(rec,'no recipe '+name+' / '+stack.join(' > '))
   const batchOut=rec.outputs.find(s=>s.item===id)!.count
   while(count(id)<need){
    let batches=Math.ceil((need-count(id))/batchOut)
    if(rec.kind==='hand'||rec.kind==='tap'){
     // Returned buckets are reusable, so process those recipes a batch at a time.
     if(rec.outputs.some(s=>rec.inputs.some(n=>n.match.item===s.item))||rec.inputs.some(n=>n.match.item==='item:water_bucket'||n.match.item==='item:creosote_bucket'))batches=1
     for(const req of rec.inputs)ensure(pick(req.match),req.count*batches)
     for(const req of rec.catalysts??[])ensure(pick(req.match),req.count)
     for(let i=0;i<batches;i++){
      if(rec.kind==='hand'){
       for(const t of rec.tools)if(!Object.values(w().bag.tools).some(tool=>tool&&matching(t.match).includes(tool.item)&&tool.durability>=t.wear)){const chosen=t.match.tag==='tag:hammers'?item('iron_hammer'):pick(t.match);ensure(chosen,1)}
       for(const req of rec.inputs)ensure(pick(req.match),req.count)
       h.doCmd({type:'craft',recipe:rec.id})
      }else h.doCmd({type:'convert',node:node(rec.device),recipe:rec.id})
     }
    }else{
     const mid=node(rec.device),def=catalog.devices[rec.device]!
     batches=Math.min(batches,...rec.inputs.map(n=>Math.floor(64/n.count)),...rec.outputs.map(s=>Math.floor(64/s.count)))
     // Creosote needs spare tank capacity. Steel recipes have a separate byproduct slot.
     for(const req of rec.inputs)ensure(pick(req.match),req.count*batches)
     for(const req of rec.catalysts??[]){const mold=pick(req.match);ensure(mold,req.count);const old=w().nodes[mid]!.slots['mold.0'];if(old?.item!==mold){if(old)h.withdraw(mid,'mold.0',old.count);h.deposit(mid,'mold.0',mold.slice(5),req.count)}}
     // Clear spare inputs (from any previous recipe) and set the exact grouped recipe.
     const ins=def.slots.filter(s=>s.group==='in')
     for(const sl of ins){const old=w().nodes[mid]!.slots[sl.id];if(old)h.withdraw(mid,sl.id,old.count)}
     for(const [i,req] of rec.inputs.entries())h.deposit(mid,ins[i].id,pick(req.match).slice(5),req.count*batches)
     if(rec.kind==='furnace')fuel(mid)
     const out=def.slots.find(s=>s.role==='output')!.id
     let ticks=0
     while((w().nodes[mid]!.slots[out]?.count??0)<batches*batchOut){if(rec.kind==='furnace'&&ticks%50===0)fuel(mid);step(10);ticks+=10;assert.ok(ticks<rec.durationMc*batches*3+10000,'timed out '+rec.id)}
     for(const sl of def.slots.filter(s=>s.role==='output')){const st=w().nodes[mid]!.slots[sl.id];if(st)h.withdraw(mid,sl.id,st.count)}
     const mold=w().nodes[mid]!.slots['mold.0'];if(mold)h.withdraw(mid,'mold.0',mold.count)
    }
   }
  }finally{stack.pop()}
 }
 // Use the water gate, then five low-pressure machines; no optional device.
 node('device:coke_oven');node('device:primitive_pump')
 ensure(item('bronze_fluid_pipe'),2);node('device:steam_boiler')
 assert.deepEqual(w().progress.eras,['era:primitive','era:bronze'])
 node('device:alloy_smelter');node('device:compressor');node('device:macerator');node('device:firebrick_mixer')
 ensure(item('firebrick'),6);ensure(item('firebricks'),1)
 node('device:primitive_blast_furnace');ensure(item('steel'),1)
 for(const mold of ['mold_block','mold_ball','mold_plate'])ensure(item(mold),1)
 ensure(item('glass'),1);node('device:extractor')
 ensure(item('circuit'),1)
 assert.ok(w().progress.eras.includes('era:lv'))
 assert.ok(w().progress.done.includes(quest('circuit')))
 assert.equal(h.qty('circuit'),1)
 assert.ok(['bronze_tank','steam_hammer','high_steam_boiler','auto_ore','steel_blast_furnace'].every(id=>!w().progress.done.includes(quest(id))))
 const payload=initial(catalog);payload.world=w();payload.ui.positions=Object.fromEntries(Object.keys(w().nodes).map(id=>[id,{x:0,y:0}]))
 assert.ok(validatePayload(payload,catalog))
})
