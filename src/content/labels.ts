import type {ItemId,DeviceId,RecipeId,QuestId,EraId,TagId,Stack} from '../contracts/model.ts'

export const item=(s:string)=>('item:'+s) as ItemId
export const device=(s:string)=>('device:'+s) as DeviceId
export const recipe=(s:string)=>('recipe:'+s) as RecipeId
export const quest=(s:string)=>('quest:'+s) as QuestId
export const era=(s:string)=>('era:'+s) as EraId
export const tag=(s:string)=>('tag:'+s) as TagId
export const stack=(s:string,count=1):Stack=>({item:item(s),count})
export const names:Record<string,string>={}
export const label=(id:string)=>names[id]??id.split(':').at(-1)??id
