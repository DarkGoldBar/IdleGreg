import type {ItemId} from '../contracts/model.ts'
import type {Catalog,ColorSlot} from '../contracts/content.ts'
import {basicCatalog} from '../content/basic.ts'

const colorSlots:readonly ColorSlot[]=[0,1,2,3,4,5,6,7,8,9]
const cssColor=(color:string)=>/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)?`#${color}`:color

export function appearance(id:ItemId,catalog:Catalog=basicCatalog){
 const def=catalog.items[id]
 const style=Object.fromEntries(colorSlots.map(slot=>{
  const color=def?.colorplate[slot]?.trim()
  const fallback=slot===0?'transparent':slot===1?'#ffffff80':'var(--icon-color-1)'
  return [`--icon-color-${slot}`,color?cssColor(color):fallback]
 }))
 return {icon:def?.icon,style}
}

export const assetManifest=[{id:'line-silhouettes',origin:'IdleGreg original SVG',license:'MIT'}] as const
