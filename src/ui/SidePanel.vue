<script setup lang="ts">
defineProps<{title:string;width:number}>()
const emit=defineEmits<{close:[];resize:[PointerEvent];contentClick:[MouseEvent];contentContextmenu:[MouseEvent]}>()
</script>

<template>
 <aside class="sidebar" :style="{width:width+'px'}">
  <header class="side-title">
   <span>{{title}}</span>
   <button class="icon-button" title="收起侧栏 Ctrl+B" aria-label="收起侧栏" @click="emit('close')">‹</button>
  </header>
  <div class="side-content" @click="emit('contentClick',$event)" @contextmenu="emit('contentContextmenu',$event)">
   <slot/>
  </div>
  <div class="resize-grip" @pointerdown="emit('resize',$event)"></div>
 </aside>
</template>
