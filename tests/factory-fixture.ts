import {catalog} from '../src/content/compile.ts'
import type {Catalog} from '../src/contracts/content.ts'
import {device,item} from '../src/content/catalog.ts'

// A fully deployed primitive factory for isolated machine/slot regression tests.
// End-to-end progression tests intentionally use the real one-node startup instead.
export const deployedCatalog:Catalog={...catalog,start:{era:'era:primitive',nodes:[
 {id:'n:1',device:device('cobble_gen'),position:{x:80,y:90}},
 {id:'n:2',device:device('planter'),position:{x:310,y:90},planted:{crop:'crop:rubber',soil:item('dirt'),mature:true}},
 {id:'n:3',device:device('random_ore'),position:{x:80,y:270}},
 {id:'n:4',device:device('sample_ore'),position:{x:310,y:270}}
]}}
