import {ref,onBeforeUnmount} from 'vue'
export function useCraftHold(run:()=>boolean,enabled:()=>boolean){
 const progress=ref(0);let active=false,frame=0,start=0,interval=500
 function stop(){active=false;cancelAnimationFrame(frame);progress.value=0}
 function loop(now:number){if(!active||!enabled()){stop();return}progress.value=Math.min(1,(now-start)/interval);if(progress.value===1){if(!run()){stop();return}start=now;interval=Math.max(80,interval*.85);progress.value=0}frame=requestAnimationFrame(loop)}
 function down(e:PointerEvent){if(e.button!==0||!enabled())return;e.preventDefault();stop();if(!run())return;active=true;interval=500;start=performance.now();(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);frame=requestAnimationFrame(loop)}
 function key(e:KeyboardEvent){if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();if(enabled())run()}}
 window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop)
 onBeforeUnmount(()=>{stop();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)})
 return {progress,down,stop,key}
}
