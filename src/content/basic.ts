import basicPack from './config/basic.ts'
import {assembleContent} from './source.ts'
import {checkedCatalog} from './compiler.ts'

export {basicPack}
export const basicCatalog=checkedCatalog(assembleContent(basicPack))
