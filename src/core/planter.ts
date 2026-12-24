import type {Catalog} from '../contracts/content.ts'
import type {Machine} from '../contracts/state.ts'
import type {ReadView} from '../contracts/model.ts'
import {matches} from '../content/compiler.ts'

export const SEED_SLOT='seed.0',SOIL_SLOT='soil.0'

/** A valid seed/substrate pairing is derived from the two independent slots. */
export function plantedCrop(c:Catalog,m:ReadView<Machine>){
 const seed=m.slots[SEED_SLOT]?.item,soil=m.slots[SOIL_SLOT]?.item
 if(!seed||!soil)return undefined
 return Object.values(c.crops).find(crop=>crop?.seed===seed&&matches(crop.soil,soil,c))
}

/** Changing an input starts a new growth cycle, but never discards existing output. */
export function resetPlantingInput(m:Machine,slot:string){
 const r=m.runtime
 if((r.kind==='planter'||r.kind==='hopperPlanter')&&(slot===SEED_SLOT||slot===SOIL_SLOT))r.elapsedMc=0
}
