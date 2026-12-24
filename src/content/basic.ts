import config from './config/basic.json' with {type:'json'}
import {assembleContent,type BasicPack} from './source.ts'
import {checkedCatalog} from './compiler.ts'

export const basicPack=config as BasicPack
export const basicCatalog=checkedCatalog(assembleContent(basicPack))
