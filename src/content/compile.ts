import type {Catalog} from '../contracts/content.ts'
import type {ItemId,Match} from '../contracts/model.ts'
import {content} from './catalog.ts'
import {checkedCatalog,matches as matchIn} from './compiler.ts'

export {compile} from './compiler.ts'
export const catalog=checkedCatalog(content)
export const matches=(match:Match,id:ItemId,c:Catalog=catalog)=>matchIn(match,id,c)
