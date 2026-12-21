<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import type {ItemId,ReadView} from '../contracts/model.ts'
import type {Command} from '../contracts/commands.ts'
import type {Snapshot,Machine} from '../contracts/state.ts'
import type {GameSession} from '../contracts/session.ts'
import {label} from '../content/catalog.ts'
const p=defineProps<{node:ReadView<Machine>;snapshot:Snapshot;session:GameSession;execute:(cmd:Command)=>boolean}>()
const emit=defineEmits<{close:[];browse:[ItemId,'source'|'uses']}>()
const confirm=ref(false);watch(()=>p.node.id,()=>confirm.value=false)
const r=computed(()=>p.node.runtime)
</script>
<template><aside class="device-details"><div class="details-title"><strong>{{label(node.device)}}</strong><button @click="emit('close')" class="icon-button" title="关闭设备详情">×</button></div>
 <p>拖动标题移动装置；点击画布上的缓冲槽进行物品操作。</p>
 <div v-if="(r.kind==='planter'||r.kind==='hopperPlanter')&&r.crop" class="row"><button @click="execute({type:'uproot',node:node.id})">取回植株与泥土</button></div>
 <div class="details-footer"><button v-if="!confirm" class="danger" @click="confirm=true">拆除设备</button><template v-else><button class="danger" @click="execute({type:'dismantle',node:node.id})&&emit('close')">确认拆除并返还</button><button @click="confirm=false">取消</button></template></div>
</aside></template>
