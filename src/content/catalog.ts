import recipeConfig from './config/recipes.ts'
import steamConfig from './config/steam.ts'
import questConfig from './config/quests.ts'
import {itemIcons} from './config/item-icons.ts'
import {basicPack} from './basic.ts'
import {assembleContent} from './source.ts'

export * from './labels.ts'
export const content=assembleContent(basicPack,{
 pack:steamConfig,
 recipes:recipeConfig,
 quests:questConfig,
 icons:itemIcons,
})
