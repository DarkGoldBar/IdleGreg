<script setup lang="ts">
import {computed,ref,useId,watch} from 'vue'
import {matchTagNames} from '../content/tagSearch.ts'
import {useCatalog} from './useCatalog.ts'

const search=defineModel<string>({required:true})
const emit=defineEmits<{edit:[]}>()
const catalog=useCatalog(),listId=useId()
const open=ref(false),active=ref(-1)
const candidates=computed(()=>{
 const text=search.value.trim()
 return text.startsWith('#')?matchTagNames(catalog.value,text.slice(1)).slice(0,5):[]
})
const expanded=computed(()=>open.value&&candidates.value.length>0)
watch(candidates,()=>{active.value=-1})

function pick(name:string){
 search.value='#'+name
 open.value=false
 emit('edit')
}
function keydown(event:KeyboardEvent){
 if(event.isComposing||!expanded.value)return
 const {key}=event,length=candidates.value.length
 if(key==='ArrowDown'||key==='ArrowUp'){
  const next=key==='ArrowDown'?active.value+1:active.value<0?length-1:active.value-1
  active.value=(next+length)%length
 }else if(key==='Enter')pick(candidates.value[Math.max(active.value,0)].name)
 else if(key==='Escape'){open.value=false;event.stopPropagation()}
 else return
 event.preventDefault()
}
</script>

<template>
 <div class="search-box">
  <input v-model="search" role="combobox" aria-autocomplete="list" :aria-expanded="expanded" :aria-controls="expanded?listId:undefined" :aria-activedescendant="expanded&&active>=0?`${listId}-${active}`:undefined" placeholder="搜索物品 / #标签" aria-label="搜索物品或标签" @focus="open=true" @blur="open=false" @input="open=true;emit('edit')" @keydown="keydown">
  <button v-if="search" class="icon-button" aria-label="清空搜索" @click="search='';open=false">×</button>
 </div>
 <ul v-if="expanded" :id="listId" class="tag-suggestions" role="listbox" aria-label="标签候选">
  <li v-for="(candidate,i) in candidates" :id="`${listId}-${i}`" :key="candidate.id" role="option" :aria-selected="i===active" @mousedown.prevent @click="pick(candidate.name)">#{{candidate.name}}</li>
 </ul>
</template>

<style scoped>
.tag-suggestions{list-style:none;margin:0 10px 6px;padding:3px;background:#272d31;border:1px solid #49545c}
.tag-suggestions li{padding:6px 8px;cursor:pointer}
.tag-suggestions li:hover,.tag-suggestions li[aria-selected=true]{background:#39444e}
</style>
