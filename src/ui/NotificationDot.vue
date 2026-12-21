<script setup lang="ts">
import {computed} from 'vue'
const p=defineProps<{at:number|null}>()
// A newly mounted icon resumes the original two-second timeline.
const delay=computed(()=>p.at===null?'0ms':`-${Math.max(0,Date.now()-p.at)}ms`)
</script>
<template><i :key="at??'unseen'" class="notification-dot" :class="{unseen:at===null}" :style="{animationDelay:delay}" aria-hidden="true"></i></template>
