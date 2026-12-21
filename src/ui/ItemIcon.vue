<script setup lang="ts">
import {computed} from 'vue'
import type {ItemId} from '../contracts/model.ts'
import {appearance} from '../assets/icons.ts'
import {label} from '../content/catalog.ts'
import LineIcon from './LineIcon.vue'
import NotificationDot from './NotificationDot.vue'
const p=defineProps<{id:ItemId;count?:number;plain?:boolean;notice?:number|null}>()
const visual=computed(()=>appearance(p.id))
</script>
<template><span v-if="!plain" class="item-symbol" :style="{'--item-color':visual.color}" :title="label(id)" aria-hidden="true"><LineIcon v-if="visual.shape" :name="visual.shape"/><span v-else>{{label(id).slice(0,1)}}</span><NotificationDot v-if="notice!==undefined" :at="notice" class="item-dot"/></span><span class="item-text">{{label(id)}}</span><span v-if="count!==undefined" class="item-count">{{count}}</span></template>
