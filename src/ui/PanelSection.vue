<script setup lang="ts">
import LineIcon from './LineIcon.vue'

defineProps<{title:string;collapsed:boolean;count?:number}>()
const emit=defineEmits<{toggle:[]}>()
</script>

<template>
 <button class="pane-heading" :aria-expanded="!collapsed" @click="emit('toggle')">
  <span class="pane-title"><LineIcon :name="collapsed?'chevron-right':'chevron-down'"/>{{title}}</span>
  <span v-if="count!==undefined" class="muted">{{count}}</span>
 </button>
 <div class="height-collapse" :class="{expanded:!collapsed}" :inert="collapsed" :aria-hidden="collapsed">
  <div class="height-clip"><div class="pane-content"><slot/></div></div>
 </div>
</template>
