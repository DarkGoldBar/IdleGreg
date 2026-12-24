import {inject,type ComputedRef,type InjectionKey} from 'vue'
import type {Catalog} from '../contracts/content.ts'

export const catalogKey:InjectionKey<ComputedRef<Catalog>>=Symbol('catalog')
export function useCatalog(){return inject(catalogKey)!}
