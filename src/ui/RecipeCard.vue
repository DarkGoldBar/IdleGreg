<script setup lang="ts">
import {computed,watch} from 'vue'
import type {ItemId,RecipeId,NodeId} from '../contracts/model.ts'
import type {ReadView} from '../contracts/model.ts'
import type {RecipeDef} from '../contracts/content.ts'
import type {Snapshot} from '../contracts/state.ts'
import type {GameSession} from '../contracts/session.ts'
import type {Command,Choices} from '../contracts/commands.ts'
import {catalog,matches} from '../content/compile.ts'
import {label} from '../content/catalog.ts'
import ItemIcon from './ItemIcon.vue'
import {useCraftHold} from './useCraftHold.ts'
const p=defineProps<{recipe:ReadView<RecipeDef>;session:GameSession;snapshot:Snapshot;execute:(cmd:Command)=>boolean}>()
const emit=defineEmits<{browse:[ItemId,'source'|'uses']}>()
const r=computed(()=>p.recipe)
const freeCraft=computed(()=>p.session.creative&&r.value.kind==='hand')
const preview=computed(()=>{void p.snapshot.revision;return p.session.queries.previewCraft(r.value.id)})
const enabled=computed(()=>p.snapshot.status!=='readonly'&&preview.value.ok&&r.value.kind==='hand')
function action(){return r.value.kind==='hand'&&p.execute({type:'craft',recipe:r.value.id})}
const hold=useCraftHold(action,()=>enabled.value)
watch(enabled,v=>{if(!v)hold.stop()})
const candidates=(match:any)=>Object.keys(catalog.items).filter(i=>matches(match,i as ItemId,catalog)) as ItemId[]
const inventory=(id:ItemId)=>(p.snapshot.world.bag.counts[id]??0)+Object.values(p.snapshot.world.bag.tools).filter(t=>t?.item===id).length
</script>
<template><article class="recipe-card">
 <div class="recipe-type"><span>{{r.kind==='hand'?(freeCraft?'手工合成 · 无消耗':'手工合成'):label(r.device)}}</span><span v-if="r.kind==='furnace'">{{r.durationMc/20}} s</span></div>
 <div class="recipe-ingredients">
 <div v-for="(n,i) in r.inputs" :key="i" class="ingredient"><button v-for="id in candidates(n.match)" :key="id" class="item-line" @click="emit('browse',id,'source')" @contextmenu.prevent="emit('browse',id,'uses')"><ItemIcon :id="id"/><span :class="!freeCraft&&inventory(id)<n.count?'short':'muted'">{{inventory(id)}} / {{n.count}}</span></button></div>
 <div v-if="r.kind==='hand'" v-for="t in r.tools" class="ingredient tool-req"><button v-for="id in candidates(t.match)" :key="id" class="item-line" @click="emit('browse',id,'source')" @contextmenu.prevent="emit('browse',id,'uses')"><ItemIcon :id="id"/><span class="muted">{{freeCraft?'不消耗耐久':'−'+t.wear+' 耐久'}}</span></button></div>
 </div>
 <div class="recipe-output"><span class="arrow-down">↓</span><button v-for="s in r.outputs" :key="s.item" class="item-line" @click="emit('browse',s.item,'source')" @contextmenu.prevent="emit('browse',s.item,'uses')"><ItemIcon :id="s.item" :count="s.count"/></button>
 <button v-if="r.kind==='hand'" class="craft-button" :disabled="!enabled" :title="enabled?'制作一批 · 长按连续制作':preview.ok?'设备不可用':'缺少材料或工具'" @pointerdown="hold.down($event)" @pointerup="hold.stop" @pointercancel="hold.stop" @lostpointercapture="hold.stop" @keydown="hold.key"><i :style="{width:(hold.progress.value*100)+'%'}"></i><span>⚒</span><span class="sr-only">合成 {{label(r.outputs[0].item)}}</span></button><span v-else-if="r.kind==='tap'" class="muted">手持点击{{r.surface==='lava'?'熔岩':'水'}}</span></div>
 </article></template>
