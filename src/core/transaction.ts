import type {World} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {GameEvent} from '../contracts/commands.ts'
import {settle} from './quests.ts'
import {Rejection} from './inventory.ts'
/** Public engine transactions use private drafts; success is the sole publish point. */
export function draftWorld(before:World){return structuredClone(before)}
export function settleDraft(draft:World,before:World,catalog:Catalog,events:GameEvent[]){settle(draft,before,catalog,events)}
export function rejection(error:unknown){if(error instanceof Rejection)return {ok:false as const,error:error.fault};throw error}
