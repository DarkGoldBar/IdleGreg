<script setup lang="ts">
import type {ToastEntry} from './useToastQueue.ts'
defineProps<{entries:readonly ToastEntry[]}>()
</script>
<template>
 <TransitionGroup tag="div" name="notice" class="toast-stack" aria-live="polite" aria-relevant="additions">
  <div v-for="entry in entries" :key="entry.id" class="toast-notice" :class="entry.kind">{{entry.text}}</div>
 </TransitionGroup>
</template>
