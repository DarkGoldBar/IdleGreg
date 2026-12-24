<script setup lang="ts">
import {computed,watch} from 'vue'
import type {ItemId,Match,TagId} from '../contracts/model.ts'
import type {ReadView} from '../contracts/model.ts'
import type {RecipeDef} from '../contracts/content.ts'
import type {Snapshot} from '../contracts/state.ts'
import type {GameSession} from '../contracts/session.ts'
import type {Command,Choices} from '../contracts/commands.ts'
import {matches} from '../content/compiler.ts'
import {useCatalog} from './useCatalog.ts'
import {label} from '../content/labels.ts'
import ItemIcon from './ItemIcon.vue'
import {useCraftHold} from './useCraftHold.ts'
const catalog=useCatalog()
const p=defineProps<{recipe:ReadView<RecipeDef>;session:GameSession;snapshot:Snapshot;execute:(cmd:Command)=>boolean}>()
const emit=defineEmits<{browse:[ItemId,'source'|'uses'];browseTag:[TagId]}>()
const r=computed(()=>p.recipe)
const freeCraft=computed(()=>p.session.creative&&r.value.kind==='hand')
const preview=computed(()=>{void p.snapshot.revision;return p.session.queries.previewCraft(r.value.id)})
const enabled=computed(()=>p.snapshot.status!=='readonly'&&preview.value.ok&&r.value.kind==='hand')
function action(){return r.value.kind==='hand'&&p.execute({type:'craft',recipe:r.value.id})}
const hold=useCraftHold(action,()=>enabled.value)
watch(enabled,v=>{if(!v)hold.stop()})
const candidates=(match:Match)=>Object.keys(catalog.value.items).filter(i=>matches(match,i as ItemId,catalog.value)) as ItemId[]
const selectedTool=(match:Match,wear:number)=>Object.values(p.snapshot.world.bag.tools).filter(t=>t&&matches(match,t.item,catalog.value)&&t.durability>=wear).sort((a,b)=>a!.durability-b!.durability||a!.id.localeCompare(b!.id))[0]
function browseTool(match:Match,wear:number){
 if(match.tag&&match.tag!=='tag:mortars')emit('browseTag',match.tag)
 else emit('browse',selectedTool(match,wear)?.item??candidates(match)[0],'source')
}
const inventory=(id:ItemId)=>(p.snapshot.world.bag.counts[id]??0)+Object.values(p.snapshot.world.bag.tools).filter(t=>t?.item===id).length
</script>
<template><article class="recipe-card">
 <div class="recipe-type"><span>{{r.kind==='hand'?(freeCraft?'手工合成 · 无消耗':'手工合成'):label(r.device)}}</span><span v-if="r.kind==='furnace'||r.kind==='process'">{{r.durationMc/20}} s{{r.kind==='process'&&r.steamPerMc?' · '+r.steamPerMc+' mB/t':''}}</span></div>
 <div class="recipe-ingredients">
 <div v-for="(n,i) in r.inputs" :key="i" class="ingredient"><button v-for="id in candidates(n.match)" :key="id" class="item-line" @click="emit('browse',id,'source')" @contextmenu.prevent="emit('browse',id,'uses')"><ItemIcon :id="id"/><span :class="!freeCraft&&inventory(id)<n.count?'short':'muted'">{{inventory(id)}} / {{n.count}}</span></button></div>
 <div v-for="(n,i) in r.catalysts" :key="'c'+i" class="ingredient"><button v-for="id in candidates(n.match)" :key="id" class="item-line" @click="emit('browse',id,'source')"><ItemIcon :id="id"/><span class="muted">复用 · {{n.count}}</span></button></div>
 <div v-if="r.kind==='hand'" v-for="(t,i) in r.tools" :key="'t'+i" class="ingredient tool-req"><button class="item-line" :title="candidates(t.match).map(label).join(' / ')" @click="browseTool(t.match,t.wear)"><template v-if="t.match.tag&&t.match.tag!=='tag:mortars'"><span class="item-symbol task-tag-symbol">#</span><span class="item-text">任意{{label(t.match.tag)}}</span></template><ItemIcon v-else :id="selectedTool(t.match,t.wear)?.item??candidates(t.match)[0]"/><span v-if="!freeCraft&&!selectedTool(t.match,t.wear)" class="short">无工具</span><span v-else class="muted">{{freeCraft?'不消耗耐久':'−'+t.wear+' 耐久'}}</span></button></div>
 </div>
 <div v-if="r.kind==='process'&&r.fluidOutput" class="muted">副产流体：{{r.fluidOutput.fluid==='creosote'?'杂酚油':r.fluidOutput.fluid}} {{r.fluidOutput.amount}} mB</div>
 <div v-for="st in r.chanceOutputs" :key="st.item" class="ingredient"><button class="item-line" @click="emit('browse',st.item,'source')"><ItemIcon :id="st.item" :count="st.count"/><span class="muted">{{st.chanceBps/100}}%</span></button></div>
 <div class="recipe-output"><span class="arrow-down">↓</span><button v-for="s in r.outputs" :key="s.item" class="item-line" @click="emit('browse',s.item,'source')" @contextmenu.prevent="emit('browse',s.item,'uses')"><ItemIcon :id="s.item" :count="s.count"/></button>
 <button v-if="r.kind==='hand'" class="craft-button" :disabled="!enabled" :title="enabled?'制作一批 · 长按连续制作':preview.ok?'设备不可用':'缺少材料或工具'" @pointerdown="hold.down($event)" @pointerup="hold.stop" @pointercancel="hold.stop" @lostpointercapture="hold.stop" @keydown="hold.key"><i :style="{width:(hold.progress.value*100)+'%'}"></i><span>⚒</span><span class="sr-only">合成 {{label(r.outputs[0].item)}}</span></button><span v-else-if="r.kind==='tap'" class="muted">手持点击{{r.surface==='lava'?'熔岩':r.surface==='creosote'?'杂酚油':'水'}}</span></div>
 </article></template>
