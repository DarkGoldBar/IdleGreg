<script setup lang="ts">
import {computed} from 'vue'
const p=defineProps<{at:number}>()
// A newly mounted icon resumes the original two-second timeline.
const delay=computed(()=>`-${Math.max(0,Date.now()-p.at)}ms`)
</script>
<template><i :key="at" class="notification-dot" :style="{animationDelay:delay}" aria-hidden="true"></i></template>
