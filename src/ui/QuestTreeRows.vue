<script setup lang="ts">
import type {QuestTreeRow} from './questTree.ts'

defineProps<{rows:QuestTreeRow[]}>()
defineSlots<{default(props:{row:QuestTreeRow}):unknown}>()
</script>

<template>
 <template v-for="row in rows" :key="row.key">
  <slot :row="row"/>
  <div v-if="row.children.length" class="height-collapse task-group-collapse" :class="{expanded:row.expanded}" :inert="!row.expanded" :aria-hidden="!row.expanded">
   <div class="height-clip">
    <div class="height-content">
     <QuestTreeRows :rows="row.children">
      <template #default="{row:child}"><slot :row="child"/></template>
     </QuestTreeRows>
    </div>
   </div>
  </div>
 </template>
</template>
