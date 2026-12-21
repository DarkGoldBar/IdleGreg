<script setup lang="ts">
import {computed} from 'vue'
const p=defineProps<{label:string;elapsed:number;total:number;reverse?:boolean;status?:string}>()
const ratio=computed(()=>p.total>0?Math.min(1,Math.max(0,p.elapsed/p.total)):0)
const time=(n:number)=>Number((n/20).toFixed(1))+'s'
const displayTime=computed(()=>p.status??(p.reverse?time(p.elapsed):p.total>0?time(p.elapsed)+' / '+time(p.total):'—'))
</script>
<template>
 <div class="machine-progress" :class="{reverse}" :title="label+' '+displayTime">
  <div class="machine-track" role="progressbar" :aria-label="label" :aria-valuenow="Math.round(ratio*100)" aria-valuemin="0" aria-valuemax="100" :aria-valuetext="displayTime">
   <i :style="{width:ratio*100+'%'}"></i>
   <div class="progress-caption"><span>{{label}}</span><span>{{displayTime}}</span></div>
  </div>
 </div>
</template>
