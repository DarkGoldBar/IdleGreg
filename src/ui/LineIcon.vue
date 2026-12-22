<script setup lang="ts">
defineProps<{name:string}>()
</script>
<template><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <g v-if="name==='tasks'"><rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="m8 8 1.5 1.5L12 7m-4 7 1.5 1.5L12 13m2-5h2m-2 6h2"/></g>
 <g v-else-if="name==='inventory'"><path d="M3 11.5 10 7.5 21 10.5 14 14.5Z M3 11.5v7l11 3 7-4v-7 M14 14.5v7 M10 7.5 8 1.5 19 4.5 21 10.5 M7.5 12.7v3l3 .8v-3"/></g>
 <g v-else-if="name==='chest'"><path d="M3 7.5 10 3.5 21 6.5 14 10.5Z M3 7.5v11l11 3 7-4v-11 M14 10.5v11 M3 12l11 3 7-4 M7.5 13.2v3l3 .8v-3"/></g>
 <g v-else-if="name==='recipes'"><path d="m3 7 9-5 9 5v11l-9 5-9-5zm0 0 9 5 9-5m-9 5v11M6 5.3l9 5m-6-6.7 9 5M6 8.7l9-5m-6 6.7 9-5M5.5 13.5l4 2m5 0 4-2"/></g>
 <g v-else-if="name==='emerald'" stroke='#8ec9a0'><path d='m12 2 7 4 2 6-5 8-4 2-4-2-5-8 2-6z M12 2 8 8l-5 4m9-10 4 6 5 4M8 8h8l1 7-5 7-5-7z M3 12l4 3m14-3-4 3'/></g>
 <g v-else-if="name==='settings'"><path d="m10 2-.6 3-2 .9-2.7-1.5-2.1 3.7 2.2 2.1v2.5l-2.2 2.1 2.1 3.7 2.7-1.5 2 .9.6 3h4l.6-3 2-.9 2.7 1.5 2.1-3.7-2.2-2.1v-2.5l2.2-2.1-2.1-3.7-2.7 1.5-2-.9L14 2z"/><circle cx="12" cy="12" r="3.2"/></g>
 <g v-else-if="name==='raw'"><path d="m3 13 3-7 7-3 6 4 2 8-6 6-9-2zM6 6l3 5 6-2 4-2M9 11l-3 8m9-10 2 7-2 5m-6-10 8 5 4-1"/></g>
 <g v-else-if="name==='rod'"><path d="M5 19 19 5" stroke-width="3.2"/></g>
 <g v-else-if="name==='cube'||name==='log'"><path d="M12 2.5 21.5 7.3v9.4L12 21.5 2.5 16.7V7.3Z M2.5 7.3 12 12l9.5-4.7 M12 12v9.5"/><path v-if="name==='log'" d="M5.8 11v5.5 M8.8 12.5v5.5 M15.2 12.5v5.5 M18.2 11v5.5" stroke-width="1.15"/></g>
 <g v-else-if="name==='ingot'"><path d="M6.5 8 17 4.5 21 9 23 15 10 20 1.5 13.5Z M6.5 8 10.5 12.5 21 9 M10.5 12.5 10 20"/></g>
 <g v-else-if="name==='hammer'"><path d="m3 19 9-11 3 2-9 12zM9 6l5-4 7 6-4 5zM12 4l8 7"/></g>
 <g v-else-if="name==='saw'"><path d="m3 16 3 5 5-4-1-2 10-8-3-4-10 9-2-1zm8-4 2 .5.4-2 2 .4.4-2 2 .4"/></g>
 <g v-else-if="name==='wrench'"><path d="M14 3a7 7 0 0 0-6 9L3 18a2 2 0 0 0 3 3l6-6a7 7 0 0 0 9-7l-5 4-4-4z"/></g>
 <g v-else-if="name==='mortar'"><path d="m13 11 5-9 3 2-6 9M3 11h18c0 6-4 9-9 9s-9-3-9-9zm5 9h8"/></g>
 <g v-else-if="name==='bucket'"><path d="m4 8 2.5 13h11L20 8zM5 8a7 7 0 0 1 14 0m-14 4q4 3 7 0t7 0"/></g>
 <g v-else-if="name==='plant'"><path d="M12 20V8M12 13C4 13 3 8 3 5c6 0 9 4 9 8zm0-2c0-5 4-8 9-8 0 5-3 8-9 8M5 20h14"/></g>
 <g v-else-if="name==='dust'"><path d="m3 19 3-5 3 1 3-6 4 5 3-1 3 6zM5 8h.2m5-4h.2m7 5h.2"/></g>
 <g v-else-if="name==='pipe'"><path d="M3 8h7v8H3zm7 2h11v4H10M3 6h2v12H3m16-10h2v8h-2"/></g>
 <g v-else-if="name==='plate'"><path d="m3 8 13-5 5 9-13 5zM3 8v4l5 9 13-5v-4M8 17v4"/></g>
 <g v-else-if="name==='furnace'"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M6 7h12v4H6zm1 11v-4h10v4zM10 18v-2m4 2v-2"/></g>
 <g v-else-if="name==='planter'"><path d="M12 12V4m0 5L7 5m5 2 5-4M4 12h16l-2 9H6zM4 15h16"/></g>
 <g v-else-if="name==='tap'"><path d="M3 7h11v5h5v5h-4v-2H3zm5 0V3m-3 0h6m6 16-1 2h2z"/></g>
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
</svg></template>
