import type {Catalog} from '../contracts/content.ts'
import type {TagId} from '../contracts/model.ts'
import {names} from './labels.ts'

const compact=(text:string)=>text.toLowerCase().replace(/\s+/g,'')
function rankMatch(text:string,term:string){
 if(text===term)return 0
 if(text.startsWith(term))return 1
 return text.includes(term)?2:Infinity
}

export function matchTagNames(catalog:Catalog,query:string){
 const term=query.trim().toLowerCase()
 const pinyinTerm=compact(term)
 const matches=(Object.keys(catalog.tags) as TagId[]).flatMap(id=>{
  const name=names[id],pinyin=catalog.tagPinyin[id]
  if(!name)return []
  const rank=Math.min(rankMatch(name.toLowerCase(),term),pinyin?rankMatch(compact(pinyin),pinyinTerm):Infinity)
  return Number.isFinite(rank)?[{id,name,rank}]:[]
 })
 return matches.sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'zh-CN'))
}
