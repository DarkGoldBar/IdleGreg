<script setup lang="ts">
import {computed} from 'vue'
import type {ReadView,ItemId,NodeId,Stack} from '../contracts/model.ts'
import type {Machine} from '../contracts/state.ts'
import type {TapSurface} from '../contracts/content.ts'
import {matches} from '../content/compiler.ts'
import {useCatalog} from './useCatalog.ts'
import {item} from '../content/labels.ts'
import {plantedCrop,SEED_SLOT,SOIL_SLOT} from '../core/planter.ts'
import type {Hand} from './hand.ts'
import ItemIcon from './ItemIcon.vue'
import BufferRow from './BufferRow.vue'
import MachineProgress from './MachineProgress.vue'
const catalog=useCatalog()
const p=defineProps<{node:ReadView<Machine>;plain:boolean;hand:Hand|null}>()
const emit=defineEmits<{buffer:[NodeId,string,boolean];collect:[NodeId,ItemId,number,boolean];tap:[NodeId,TapSurface];drain:[NodeId,string]}>()
const r=computed(()=>p.node.runtime)
const def=computed(()=>catalog.value.devices[p.node.device]!)
const crop=computed(()=>plantedCrop(catalog.value,p.node))
const plantingStatus=computed(()=>r.value.kind==='planter'||r.value.kind==='hopperPlanter'?r.value.harvest?'已成熟 / 待出料':!p.node.slots[SEED_SLOT]||!p.node.slots[SOIL_SLOT]?'未种植':!crop.value?'基质不匹配':undefined:undefined)
const harvest=computed<readonly ReadView<Stack>[]>(()=>r.value.kind==='planter'?r.value.harvest??[]:r.value.kind==='hopperPlanter'?def.value.slots.filter(s=>s.role==='output').map(s=>p.node.slots[s.id]).filter((x):x is ReadView<Stack>=>!!x):[])
const outputs=computed(()=>{const totals=new Map<ItemId,number>();for(const st of harvest.value)totals.set(st.item,(totals.get(st.item)??0)+st.count);return [...totals].map(([item,count])=>({item,count}))})
const totalMc=computed(()=>{if((r.value.kind!=='furnace'&&r.value.kind!=='process')||!r.value.batch)return 0;const rec=catalog.value.recipes[r.value.batch.recipe];return rec?.kind==='furnace'||rec?.kind==='process'?rec.durationMc:0})
const fluidNames={water:'水',steam:'蒸汽',creosote:'杂酚油'}
const sample=computed(()=>p.node.slots['sample.0'])
const tapRecipes=computed(()=>(catalog.value.byDevice[p.node.device]??[]).flatMap(id=>{const rec=catalog.value.recipes[id];return rec?.kind==='tap'?[rec]:[]}))
function hasTap(surface:TapSurface){return tapRecipes.value.some(rec=>rec.surface===surface)}
function handTap(surface:TapSurface){const h=p.hand;return !!h&&tapRecipes.value.some(rec=>rec.surface===surface&&h.count>=rec.inputs[0].count&&matches(rec.inputs[0].match,h.item,catalog.value))}
</script>
<template><div class="machine-rows">
 <template v-if="r.kind==='cobble'">
  <button v-if="hasTap('lava')" class="tap-surface lavaTap" :class="{compatible:handTap('lava')}" aria-label="熔岩" title="手持空桶点击取得熔岩桶" @click.stop="emit('tap',node.id,'lava')" @contextmenu.prevent.stop="emit('tap',node.id,'lava')">熔岩</button>
  <BufferRow :node="node" :plain="plain" slot="out.0" :expected="item('cobble')" @activate="half=>emit('buffer',node.id,'out.0',half)"/>
  <button v-if="hasTap('water')" class="tap-surface waterTap" :class="{compatible:handTap('water')}" aria-label="水" title="手持尘土点击制黏土（不提供水桶）" @click.stop="emit('tap',node.id,'water')" @contextmenu.prevent.stop="emit('tap',node.id,'water')">水</button>
 </template>
 <template v-else-if="r.kind==='planter'||r.kind==='hopperPlanter'">
  <BufferRow :node="node" :plain="plain" :slot="SEED_SLOT" caption="树种" @activate="half=>emit('buffer',node.id,SEED_SLOT,half)"/>
  <BufferRow :node="node" :plain="plain" :slot="SOIL_SLOT" caption="土壤" @activate="half=>emit('buffer',node.id,SOIL_SLOT,half)"/>
  <MachineProgress label="生长进度" :elapsed="r.elapsedMc" :total="crop?.growthMc??0" :status="plantingStatus"/>
  <div class="buffer-row buffer-output harvest-buffer">
   <span class="buffer-caption">输出缓冲</span><span v-if="!outputs.length" class="muted">空</span>
   <button v-for="st in outputs" :key="st.item" class="harvest-item item-line" title="左键取出（最多 64），右键取一半" @click.stop="emit('collect',node.id,st.item,st.count,false)" @contextmenu.prevent.stop="emit('collect',node.id,st.item,st.count,true)"><ItemIcon :id="st.item" :count="st.count" :plain="plain"/></button>
  </div>
 </template>
 <template v-else-if="r.kind==='randomOre'"><button class="buffer-row buffer-output" @click.stop="r.nextOre&&emit('collect',node.id,r.nextOre,1,false)" @contextmenu.prevent.stop="r.nextOre&&emit('collect',node.id,r.nextOre,1,true)"><span class="buffer-caption">输出</span><span v-if="r.nextOre" class="buffer-material item-line"><ItemIcon :id="r.nextOre" :plain="plain"/></span><span class="buffer-count">1</span></button></template>
 <template v-else-if="r.kind==='sampleOre'">
  <BufferRow :node="node" :plain="plain" slot="sample.0" caption="样本（不消耗）" @activate="half=>emit('buffer',node.id,'sample.0',half)"/>
  <button class="buffer-row buffer-output" @click.stop="sample&&emit('collect',node.id,sample.item,1,false)" @contextmenu.prevent.stop="sample&&emit('collect',node.id,sample.item,1,true)"><span class="buffer-caption">输出</span><span v-if="sample" class="buffer-material item-line"><ItemIcon :id="sample.item" :plain="plain"/></span><span v-else class="muted">未设样本</span><span class="buffer-count">{{sample?1:0}}</span></button>
 </template>
 <template v-else-if="r.kind==='furnace'">
  <BufferRow :node="node" :plain="plain" slot="in.0" caption="进料" @activate="half=>emit('buffer',node.id,'in.0',half)"/>
  <MachineProgress label="加工进度" :elapsed="totalMc-(r.batch?.remainingMc??0)" :total="totalMc" :status="r.batch?.phase==='blocked'?'出料堵塞':undefined"/>
  <MachineProgress label="燃烧时间" :elapsed="r.fuelMc" :total="r.fuelTotalMc??r.fuelMc" reverse />
  <BufferRow :node="node" :plain="plain" slot="fuel.0" caption="燃料" @activate="half=>emit('buffer',node.id,'fuel.0',half)"/>
  <BufferRow :node="node" :plain="plain" slot="out.0" caption="出料" @activate="half=>emit('buffer',node.id,'out.0',half)"/>
 </template>
 <template v-else-if="r.kind==='chest'">
  <BufferRow v-for="(s,i) in def.slots" :key="s.id" :node="node" :plain="plain" :slot="s.id" :caption="'存储 '+(i+1)" @activate="half=>emit('buffer',node.id,s.id,half)"/>
 </template>
 <template v-else>
  <BufferRow v-for="(slot,i) in def.slots.filter(s=>s.role!=='output')" :key="slot.id" :node="node" :plain="plain" :slot="slot.id" :caption="slot.group==='mold'?'铸模（复用）':slot.role==='sample'?'样本（复用）':slot.role==='fuel'?'燃料':'进料 '+(i+1)" @activate="half=>emit('buffer',node.id,slot.id,half)"/>
  <div v-for="tank in def.tanks" :key="tank.id" class="fluid-tank" :class="node.fluids?.[tank.id]?.fluid??tank.accepts[0]">
   <div class="fluid-track"><i :style="{width:((node.fluids?.[tank.id]?.amount??0)/tank.capacity*100)+'%'}"></i><span>{{node.fluids?.[tank.id]?fluidNames[node.fluids[tank.id]!.fluid]:tank.accepts.length===1?fluidNames[tank.accepts[0]]:'储罐'}} {{node.fluids?.[tank.id]?.amount??0}} / {{tank.capacity}} mB</span></div>
   <button v-if="(r.kind==='pump'||node.device==='device:coke_oven')" :disabled="!handTap(r.kind==='pump'?'water':'creosote')||(node.fluids?.[tank.id]?.amount??0)<1000" title="手持空桶取 1000 mB" @click.stop="emit('tap',node.id,r.kind==='pump'?'water':'creosote')">装桶</button>
   <button v-if="r.kind==='tank'" :disabled="!node.fluids?.[tank.id]" title="排空储罐" @click.stop="emit('drain',node.id,tank.id)">排空</button>
  </div>
  <MachineProgress v-if="r.kind==='process'" label="加工进度" :elapsed="totalMc-(r.batch?.remainingMc??0)" :total="totalMc" :status="r.batch?.phase==='blocked'?'出料堵塞':r.batch&&def.tanks?.some(t=>t.id==='steam')&&!node.fluids?.steam?'等待蒸汽':undefined"/>
  <MachineProgress v-if="r.kind==='boiler'" label="燃烧时间" :elapsed="r.fuelMc" :total="r.fuelTotalMc" reverse :status="r.dry?'缺水 · 停止燃烧前勿补水':undefined"/>
  <MachineProgress v-if="r.kind==='autoOre'" label="采矿进度" :elapsed="r.elapsedMc" :total="20"/>
  <BufferRow v-for="(slot,i) in def.slots.filter(s=>s.role==='output')" :key="slot.id" :node="node" :plain="plain" :slot="slot.id" :caption="i===0?'出料':'副产物'" @activate="half=>emit('buffer',node.id,slot.id,half)"/>
 </template>
</div></template>
