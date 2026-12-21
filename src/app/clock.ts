import type {ClockState} from '../contracts/state.ts'
import type {ClockPlan} from '../contracts/session.ts'
import type {Speed} from '../contracts/model.ts'
export function change(c:ClockState,target:Speed):ClockState{if(c.speed===target)return c;const ratio=c.speed==='fast'?c.fractionMs/20:c.fractionMs/200;return {...c,speed:target,fractionMs:target==='paused'?0:ratio*(target==='fast'?20:200)}}
export function advance(c:ClockState,elapsedMs:number,resume:Exclude<Speed,'fast'>='normal'):ClockPlan{let time=Math.max(0,elapsedMs)+c.fractionMs,normalSteps=0,fastSteps=0,next={...c};if(c.speed==='paused')return{normalSteps,fastSteps,next}
 if(c.speed==='fast'){fastSteps=Math.min(c.credits,Math.floor(time/20));time-=fastSteps*20;next.credits-=fastSteps;if(next.credits===0){next.speed=resume;if(resume==='paused')time=0}}
 if(next.speed==='normal'){normalSteps=Math.floor(time/200);time-=normalSteps*200}
 next.fractionMs=time;return{normalSteps,fastSteps,next}}
export function offline(c:ClockState,ms:number):ClockState{const t=Math.max(0,Math.floor(ms))+c.offlineRemainderMs;return {...c,speed:c.speed==='paused'?'paused':'normal',credits:Math.min(Number.MAX_SAFE_INTEGER,c.credits+Math.floor(t/1000)),offlineRemainderMs:t%1000,fractionMs:0}}
