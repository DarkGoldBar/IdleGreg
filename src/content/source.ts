import type {ContentSource,DeviceDef,EraDef,IconDefinition,ItemDef,ItemKind,QuestDef,RecipeDef} from '../contracts/content.ts'
import type {DeviceId,ItemId,Match,RecipeId,Source,TagId} from '../contracts/model.ts'
import {item, names} from './labels.ts'

type VisualSource = {source?:Source} & Partial<IconDefinition>
type ItemSource = ItemKind & VisualSource & {name:string;fuelMc?:number;toolGroup?:string}
type DeviceSource = Omit<DeviceDef,'source'|keyof IconDefinition> & VisualSource & {name:string}
type QuestSource = QuestDef & {title:string;text:string}
export interface ContentPack {
 source:Source
 items:Record<string,ItemSource>
 devices:DeviceSource[]
 crops:ContentSource['crops']
 ores:ContentSource['ores']
 tags:Record<TagId,{name:string;pinyin:string;items:ItemId[]}>
 eras:(EraDef&{name:string})[]
 slotAccepts?:{device:DeviceId;slot:string;accepts:Match[]}[]
}
export interface BasicPack extends ContentPack {
 version:string
 start:ContentSource['start']
 quests:QuestSource[]
 recipeGroups:{before?:RecipeId;recipes:RecipeDef[]}[]
}
interface Expansion {
 pack:ContentPack
 recipes:RecipeDef[]
 quests:QuestSource[]
 icons:Record<string,IconDefinition|undefined>
}

export function assembleContent(basic:BasicPack,expansion?:Expansion):ContentSource{
 const packs=expansion?[basic,expansion.pack]:[basic]
 const items:ItemDef[]=[],devices:DeviceDef[]=[],tags:ContentSource['tags']={}
 const tagPinyin:NonNullable<ContentSource['tagPinyin']>={}
 const crops:ContentSource['crops']=[],ores:ContentSource['ores']=[],eras:EraDef[]=[]
 for(const pack of packs){
  function visual(id:string,def:VisualSource):IconDefinition{
   if(def.icon!==undefined)return {icon:def.icon,colorplate:{...def.colorplate}}
   const configured=expansion?.icons[id]
   if(!configured)throw Error(`缺少物品图标: ${id}`)
   return {icon:configured.icon,colorplate:{...configured.colorplate}}
  }
  for(const [nameKey,{name,source=pack.source,...properties}] of Object.entries(pack.items)){
   const id=item(nameKey)
   items.push({...properties,id,nameKey,source,...visual(nameKey,properties)})
   names[id]=name
  }
  for(const {name,source=pack.source,...properties} of pack.devices){
   const nameKey=properties.item.slice(5),appearance=visual(nameKey,properties)
   const slots=properties.slots.map(slot=>({...slot}))
   devices.push({...properties,source,...appearance,slots})
   items.push({id:properties.item,nameKey,kind:'device',device:properties.id,source,icon:appearance.icon,colorplate:{...appearance.colorplate}})
   names[properties.id]=names[properties.item]=name
  }
  for(const {device,slot,accepts} of pack.slotAccepts??[]){
   const target=devices.find(d=>d.id===device)?.slots.find(s=>s.id===slot)
   if(!target)throw Error(`未知设备槽位: ${device}/${slot}`)
   target.accepts=[...target.accepts??[],...accepts]
  }
  for(const [id,entry] of Object.entries(pack.tags)){
   tags[id as TagId]=entry.items
   tagPinyin[id as TagId]=entry.pinyin
   names[id]=entry.name
  }
  crops.push(...pack.crops)
  ores.push(...pack.ores)
  for(const {name,...era} of pack.eras){eras.push(era);names[era.id]=name}
 }
 // A few basic recipes are interleaved with later recipes in the existing catalog.
 // Keep their relative placement so machine selection and recipe lists stay stable.
 const laterRecipes=expansion?.recipes??[]
 const anchored=new Map<RecipeId|undefined,RecipeDef[]>()
 for(const group of basic.recipeGroups)anchored.set(group.before,[...anchored.get(group.before)??[],...group.recipes])
 const recipes:RecipeDef[]=[]
 for(const later of laterRecipes){
  recipes.push(...anchored.get(later.id)??[],later)
  anchored.delete(later.id)
 }
 for(const group of anchored.values())recipes.push(...group)
 const quests=[...basic.quests,...expansion?.quests??[]].map(({title,text,...quest})=>{
  names[quest.titleKey]=title
  names[quest.textKey]=text
  return quest
 })
 return {version:basic.version,start:basic.start,items,devices,tags,tagPinyin,crops,ores,eras,recipes,quests}
}
