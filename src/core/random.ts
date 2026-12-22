import type {World} from '../contracts/state.ts'
import type {Catalog} from '../contracts/content.ts'
import type {CropId,Stack,ItemId} from '../contracts/model.ts'
export function nextInt(w:World,n:number){let x=w.randomState||1;x^=x<<13;x^=x>>>17;x^=x<<5;w.randomState=x>>>0;return Math.floor(w.randomState/4294967296*n)}
export function harvest(w:World,c:Catalog,crop:CropId):Stack[]{return c.crops[crop]!.drops.flatMap(d=>{const n=nextInt(w,10000)<d.chanceBps?d.min+nextInt(w,d.max-d.min+1):0;return n?[{item:d.item,count:n}]:[]})}

/** Reserve the next output, so other machines consuming RNG cannot change a displayed ore. */
export function rollOre(w:World,c:Catalog):ItemId{
 const ores=c.ores.filter(o=>!o.era||w.progress.eras.includes(o.era));let n=nextInt(w,ores.reduce((a,o)=>a+o.weight,0))
 return ores.find(o=>(n-=o.weight)<0)!.raw
}
