<script setup lang="ts">
import {onMounted,ref,watch} from 'vue'

const p=defineProps<{expanded:boolean}>()
const container=ref<HTMLElement|null>(null)
const content=ref<HTMLElement|null>(null)

onMounted(()=>{
 container.value!.style.display=p.expanded?'':'none'
})

watch(()=>p.expanded,async(expanded,_,onCleanup)=>{
 const el=container.value!
 let cancelled=false
 onCleanup(()=>{cancelled=true})

 // Freeze the current rendered height, including during a reversed animation.
 const height=el.style.display==='none'?0:el.getBoundingClientRect().height
 el.style.transition='none'
 el.style.height=`${height}px`
 el.style.display=''
 void el.offsetHeight

 // Render the starting height before transitioning to the measured content height.
 await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
 if(cancelled)return
 el.style.transition=''
 el.style.height=expanded?`${content.value!.getBoundingClientRect().height}px`:'0px'
 await Promise.allSettled(el.getAnimations().map(animation=>animation.finished))
 if(cancelled)return

 if(!expanded)el.style.display='none'
 el.style.height=''
},{flush:'post'})
</script>

<template>
 <div ref="container" class="task-detail-collapse" :inert="!expanded" :aria-hidden="!expanded">
  <div ref="content"><slot/></div>
 </div>
</template>
