<script setup lang="ts">
import {computed} from 'vue'
import type {ItemId} from '../contracts/model.ts'
import {appearance} from '../assets/icons.ts'
import {label} from '../content/labels.ts'
import {useCatalog} from './useCatalog.ts'
import LineIcon from './LineIcon.vue'
import NotificationDot from './NotificationDot.vue'
const p=defineProps<{id:ItemId;count?:number;plain?:boolean;notice?:number|null}>()
const catalog=useCatalog()
const visual=computed(()=>appearance(p.id,catalog.value))
</script>
<template><span v-if="!plain" class="item-symbol" :style="visual.style" :title="label(id)" aria-hidden="true"><LineIcon v-if="visual.icon" :svg="visual.icon"/><span v-else>{{label(id).slice(0,1)}}</span><NotificationDot v-if="notice!==undefined" :at="notice" class="item-dot"/></span><span class="item-text">{{label(id)}}</span><span v-if="count!==undefined" class="item-count">{{count}}</span></template>
