import type {Catalog,ContentSource,CompileContent} from '../contracts/content.ts'
import type {ItemId,Match,RecipeId,DeviceId,QuestId} from '../contracts/model.ts'
export const compile:CompileContent=(src)=>{
 const issues:{path:string;rule:string;message:string}[]=[]
 const index=<T extends {id:string}>(arr:T[])=>Object.fromEntries(arr.map(x=>[x.id,x]))
 for(const key of ['items','devices','recipes','crops','quests','eras'] as const){const arr=src[key];if(new Set(arr.map(x=>x.id)).size!==arr.length)issues.push({path:key,rule:'unique',message:'重复 ID'})}
 const items=index(src.items),devices=index(src.devices),recipes=index(src.recipes),crops=index(src.crops),quests=index(src.quests),eras=index(src.eras)
 const producers:Record<string,RecipeId[]>={},consumers:Record<string,RecipeId[]>={},byDevice:Record<string,RecipeId[]>={},dependents:Record<string,QuestId[]>={}
 function ids(m:Match):readonly ItemId[]{return m.item?[m.item]:src.tags[m.tag!]??[]}
 for(const d of src.devices){
  for(const t of d.tanks??[])if(!Number.isSafeInteger(t.capacity)||t.capacity<1||!t.accepts.length||t.accepts.some(f=>!['water','steam','creosote'].includes(f)))issues.push({path:d.id,rule:'tank',message:'无效流体槽'})
  if(new Set((d.tanks??[]).map(t=>t.id)).size!==(d.tanks?.length??0))issues.push({path:d.id,rule:'tank',message:'重复流体槽'})
  for(const p of d.ports)if(p.medium==='fluid'&&!d.tanks?.some(t=>t.id===p.group))issues.push({path:d.id,rule:'port',message:'流体端口缺少储槽'})
 }
 for(const r of src.recipes){
  if(!eras[r.era])issues.push({path:r.id,rule:'era',message:'未知时代'})
  for(const o of [...r.outputs,...r.chanceOutputs??[]]){if(!items[o.item]||!Number.isSafeInteger(o.count)||o.count<1)issues.push({path:r.id,rule:'output',message:'无效产物'});(producers[o.item]??=[]).push(r.id)}
  for(const n of [...r.inputs,...r.catalysts??[]]){if(!ids(n.match).length||ids(n.match).some(i=>!items[i])||!Number.isSafeInteger(n.count)||n.count<1)issues.push({path:r.id,rule:'input',message:'无效材料'});for(const i of ids(n.match))(consumers[i]??=[]).push(r.id)}
  if(r.kind==='furnace'||r.kind==='process'){if(!Number.isSafeInteger(r.durationMc)||r.durationMc<1||devices[r.device]?.handler!==r.kind)issues.push({path:r.id,rule:'process',message:'无效加工工艺'})}
  if(r.kind==='process'){const d=devices[r.device];if(r.steamPerMc!==undefined&&(!Number.isSafeInteger(r.steamPerMc)||r.steamPerMc<1||!d?.tanks?.some(t=>t.accepts.includes('steam'))))issues.push({path:r.id,rule:'steam',message:'无效蒸汽消耗'})
   if(r.fluidOutput&&(!Number.isSafeInteger(r.fluidOutput.amount)||r.fluidOutput.amount<1||!d?.tanks?.some(t=>t.id===r.fluidOutput!.fluid&&t.accepts.includes(r.fluidOutput!.fluid)&&t.capacity>=r.fluidOutput!.amount)))issues.push({path:r.id,rule:'fluid',message:'无效流体产物'})
  }
  for(const st of r.chanceOutputs??[])if(!Number.isSafeInteger(st.chanceBps)||st.chanceBps<1||st.chanceBps>10000)issues.push({path:r.id,rule:'chance',message:'无效产物概率'})
  for(const q of r.after??[])if(!quests[q])issues.push({path:r.id,rule:'dependency',message:'配方前置任务不存在'})
  if(r.kind==='hand'){for(const t of r.tools){if(!ids(t.match).length||ids(t.match).some(i=>items[i]?.kind!=='tool'))issues.push({path:r.id,rule:'tool',message:'无效工具'});for(const i of ids(t.match))(consumers[i]??=[]).push(r.id)}}
  else {if(!devices[r.device])issues.push({path:r.id,rule:'device',message:'未知设备'});if(r.kind==='tap'&&!['water','lava','creosote'].includes(r.surface))issues.push({path:r.id,rule:'surface',message:'无效的流体操作区'});(byDevice[r.device]??=[]).push(r.id)}
 }
 for(const q of src.quests){
  if(!eras[q.chapter]||q.unlock&&!eras[q.unlock])issues.push({path:q.id,rule:'era',message:'未知任务时代'})
  if(q.branch?.some(b=>typeof b!=='string'||!b.trim())||q.line==='side'&&q.branch?.length)issues.push({path:q.id,rule:'branch',message:'无效主线分支'})
  for(const n of q.needs)if(!ids(n.match).length||ids(n.match).some(i=>!items[i])||!Number.isSafeInteger(n.count)||n.count<1)issues.push({path:q.id,rule:'need',message:'无效任务需求'})
  for(const r of q.rewards)if(!items[r.item]||!Number.isSafeInteger(r.count)||r.count<1)issues.push({path:q.id,rule:'reward',message:'无效任务奖励'})
  for(const a of q.after){if(!quests[a])issues.push({path:q.id,rule:'dependency',message:'任务不存在'});(dependents[a]??=[]).push(q.id)}
 }
 const visit=(id:QuestId,path:Set<QuestId>)=>{if(path.has(id)){issues.push({path:id,rule:'cycle',message:'任务循环'});return}const q=quests[id];if(q)for(const q0 of q.after)visit(q0,new Set([...path,id]))}
 for(const q of src.quests)visit(q.id,new Set())
 for(const [tag,ids] of Object.entries(src.tags))if(!ids?.length||ids.some(i=>!items[i]))issues.push({path:tag,rule:'tag',message:'空或未知物品标签'})
 if(!src.start.nodes.length||new Set(src.start.nodes.map(n=>n.id)).size!==src.start.nodes.length||src.start.nodes.some(n=>!devices[n.device]||devices[n.device].ports.length))issues.push({path:'start',rule:'start',message:'开局装置必须存在、ID 唯一且不可连线'})
 if(issues.length)return {ok:false,issues}
 return {ok:true,catalog:{version:src.version,items,devices,recipes,crops,quests,eras,tags:src.tags,tagPinyin:src.tagPinyin??{},ores:src.ores,start:src.start,producers,consumers,byDevice,dependents} as Catalog}
}
export function checkedCatalog(source:ContentSource):Catalog{
 const result=compile(source)
 if(!result.ok)throw Error(JSON.stringify(result.issues))
 return result.catalog
}
export const matches=(m:Match,id:ItemId,c:Catalog)=>m.item===id||!!(m.tag&&c.tags[m.tag]?.includes(id))
