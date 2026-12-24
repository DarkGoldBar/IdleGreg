import type {World} from '../contracts/state.ts'
import type {Catalog,RecipeDef} from '../contracts/content.ts'
import type {Choices} from '../contracts/commands.ts'
import type {CraftPlan} from '../contracts/queries.ts'
import type {ItemId,ToolId,ReadView} from '../contracts/model.ts'
import {matches} from '../content/compiler.ts'
import {fail,take,add,wear} from './inventory.ts'
export const available=(w:World,r:ReadView<RecipeDef>,creative=false)=>creative||w.progress.eras.includes(r.era)&&(r.after??[]).every(q=>w.progress.done.includes(q))
export function planCraft(w:World,c:Catalog,r:ReadView<RecipeDef>,choices?:Choices,creative=false):CraftPlan{
 if(creative&&r.kind==='hand')return {take:[],wear:[],give:r.outputs.map(s=>({...s}))}
 if(!available(w,r,creative))fail('LOCKED',r.id)
 if(r.kind!=='hand'&&r.kind!=='tap')fail('WRONG_ACTION',r.id)
 const left={...w.bag.counts},taken:Record<string,number>={},assigned:Record<string,number>={}
 const needs=r.inputs.map((n,i)=>({n,i})).sort((a,b)=>Number(!!b.n.match.item)-Number(!!a.n.match.item))
 function assign(k:number):boolean{
  if(k===needs.length)return true;const {n,i}=needs[k]
  const candidates=(Object.keys(left) as ItemId[]).filter(id=>matches(n.match,id,c)&&(!choices?.ingredients?.[String(i)]||choices.ingredients[String(i)]===id)).sort()
  function split(j:number,remaining:number):boolean{if(remaining===0)return assign(k+1);if(j===candidates.length)return false;const id=candidates[j];const max=Math.min(left[id]??0,remaining)
   for(let a=max;a>=0;a--){left[id]=(left[id]??0)-a;taken[id]=(taken[id]??0)+a;if(split(j+1,remaining-a))return true;left[id]=(left[id]??0)+a;taken[id]-=a}return false}
  return split(0,n.count)
 }
 if(!assign(0))fail('MISSING_INPUT',r.inputs.find(n=>Object.keys(w.bag.counts).reduce((a,id)=>a+(matches(n.match,id as ItemId,c)?w.bag.counts[id as ItemId]??0:0),0)<n.count)?.match.item??r.id)
 for(const n of r.catalysts??[]){if(Object.keys(left).reduce((sum,id)=>sum+(matches(n.match,id as ItemId,c)?left[id as ItemId]??0:0),0)<n.count)fail('MISSING_INPUT',n.match.item??n.match.tag)}
 if(r.kind==='hand')for(const [i,t] of r.tools.entries()){const found=Object.values(w.bag.tools).filter(x=>x&&matches(t.match,x.item,c)&&(!choices?.tools?.[String(i)]||choices.tools[String(i)]===x.id)).sort((a,b)=>a!.durability-b!.durability||a!.id.localeCompare(b!.id));const tool=found.find(x=>x!.durability-(assigned[x!.id]??0)>=t.wear);if(!tool)fail(found.length?'TOOL_WORN':'TOOL_REQUIRED',t.match.item??t.match.tag);assigned[tool.id]=(assigned[tool.id]??0)+t.wear}
 return {take:Object.entries(taken).filter(([,n])=>n>0).map(([item,count])=>({item:item as ItemId,count})),wear:Object.entries(assigned).map(([tool,amount])=>({tool:tool as ToolId,amount})),give:r.outputs.map(s=>({...s}))}
}
export function applyCraft(w:World,c:Catalog,p:CraftPlan){for(const s of p.take)take(w,s);for(const t of p.wear)wear(w,t.tool,t.amount);for(const s of p.give)add(w,c,s)}
