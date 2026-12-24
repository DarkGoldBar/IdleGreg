<script setup lang="ts">
import type {ReadView,ItemId,Stack} from '../contracts/model.ts'
import type {Machine} from '../contracts/state.ts'
import {useCatalog} from './useCatalog.ts'
import {label} from '../content/labels.ts'
import ItemIcon from './ItemIcon.vue'
const catalog=useCatalog()
const p=defineProps<{node:ReadView<Machine>;plain:boolean;slot:string;caption?:string;expected?:ItemId}>()
const emit=defineEmits<{activate:[half:boolean]}>()
function def(){return catalog.value.devices[p.node.device]!.slots.find(x=>x.id===p.slot)!}
function stock():ReadView<Stack>|null{return p.node.slots[p.slot]??null}
</script>
<template><button class="buffer-row" :class="'buffer-'+def().role" :title="(caption??'缓冲')+' · '+(def().role==='output'?'左键取出（最多 64），右键取一半':'空手：左键取出，右键取一半；手持：左键放入，右键放一半；不同物品可交换')" @click.stop="emit('activate',false)" @contextmenu.prevent.stop="emit('activate',true)">
 <span v-if="caption" class="buffer-caption">{{caption}}</span><span class="buffer-material item-line"><ItemIcon v-if="stock()?.item||expected" :id="stock()?.item??expected!" :plain="plain"/><span v-else class="muted">空</span></span><span class="buffer-count">{{stock()?.count??0}}/{{def().capacity}}</span>
</button></template>
