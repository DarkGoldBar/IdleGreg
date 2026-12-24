import recipeConfig from './config/recipes.json' with {type:'json'}
import steamConfig from './config/steam.json' with {type:'json'}
import questConfig from './config/quests.json' with {type:'json'}
import {itemIcons} from './config/item-icons.ts'
import {basicPack} from './basic.ts'
import {assembleContent,type BasicPack,type ContentPack} from './source.ts'
import type {RecipeDef} from '../contracts/content.ts'

export * from './labels.ts'
export const content=assembleContent(basicPack,{
 pack:steamConfig as ContentPack,
 recipes:recipeConfig as RecipeDef[],
 quests:questConfig as BasicPack['quests'],
 icons:itemIcons,
})
