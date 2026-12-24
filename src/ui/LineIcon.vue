<script setup lang="ts">
defineProps<{name?:string;svg?:string}>()
</script>
<template>
 <span v-if="svg" class="line-icon-markup" aria-hidden="true" v-html="svg"></span>
 <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <g v-if="name==='tasks'"><rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="m8 8 1.5 1.5L12 7m-4 7 1.5 1.5L12 13m2-5h2m-2 6h2"/></g>
 <g v-else-if="name==='inventory'"><path d="M3 11.5 10 7.5 21 10.5 14 14.5Z M3 11.5v7l11 3 7-4v-7 M14 14.5v7 M10 7.5 8 1.5 19 4.5 21 10.5 M7.5 12.7v3l3 .8v-3"/></g>
 <g v-else-if="name==='recipes'"><path d="m3 7 9-5 9 5v11l-9 5-9-5zm0 0 9 5 9-5m-9 5v11M6 5.3l9 5m-6-6.7 9 5M6 8.7l9-5m-6 6.7 9-5M5.5 13.5l4 2m5 0 4-2"/></g>
 <g v-else-if="name==='recipe-grid'"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/></g>
 <g v-else-if="name==='emerald'" stroke='#8ec9a0'><path d='m12 2 7 4 2 6-5 8-4 2-4-2-5-8 2-6z M12 2 8 8l-5 4m9-10 4 6 5 4M8 8h8l1 7-5 7-5-7z M3 12l4 3m14-3-4 3'/></g>
 <g v-else-if="name==='settings'"><path d="m10 2-.6 3-2 .9-2.7-1.5-2.1 3.7 2.2 2.1v2.5l-2.2 2.1 2.1 3.7 2.7-1.5 2 .9.6 3h4l.6-3 2-.9 2.7 1.5 2.1-3.7-2.2-2.1v-2.5l2.2-2.1-2.1-3.7-2.7 1.5-2-.9L14 2z"/><circle cx="12" cy="12" r="3.2"/></g>
 <g v-else-if="name==='play'" fill="currentColor" stroke="none"><path d="M7 4.5 19 12 7 19.5Z"/></g>
 <g v-else-if="name==='pause'" fill="currentColor" stroke="none"><rect x="6" y="5" width="4" height="14" rx="0.7"/><rect x="14" y="5" width="4" height="14" rx="0.7"/></g>
 <g v-else-if="name==='fast-forward'" fill="currentColor" stroke="none"><path d="M3 5 13 12 3 19Z M13 5 23 12 13 19Z"/></g>
 <path v-else-if="name==='chevron-right'" d="m9 5 7 7-7 7" stroke-width="2"/>
 <path v-else-if="name==='chevron-down'" d="m5 9 7 7 7-7" stroke-width="2"/>
 <path v-else-if="name==='minus'" d="M6 12h12" stroke-width="2"/>
 <path v-else-if="name==='close'" d="m6 6 12 12M18 6 6 18" stroke-width="2"/>
 <path v-else-if="name==='check'" d="m5 12 4.5 4.5L19 7" stroke-width="2"/>
 <circle v-else-if="name==='circle'" cx="12" cy="12" r="6"/>
 <g v-else-if="name==='lock'"><rect x="6.5" y="10.5" width="11" height="9" rx="1.5"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/></g>
 <g v-else-if="name==='pin'||name==='pin-filled'"><path d="M8 3h8l-1 3v5l3 3v2H6v-2l3-3V6Z" :fill="name==='pin-filled'?'currentColor':'none'"/><path d="M12 16v5"/></g>
 </svg>
</template>

<style scoped>
.line-icon-markup{display:contents}
</style>
