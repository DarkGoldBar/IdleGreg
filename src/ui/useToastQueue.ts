import {ref} from 'vue'

export type ToastKind='message'|'quest'
export interface ToastEntry {id:number;text:string;kind:ToastKind}

/** Independent lifetimes; newer notices always enter above older ones. */
export function useToastQueue(){
 const entries=ref<ToastEntry[]>([])
 const timers=new Map<number,ReturnType<typeof setTimeout>>()
 let sequence=0
 function remove(id:number){
  const timer=timers.get(id)
  if(timer!==undefined)clearTimeout(timer)
  timers.delete(id);entries.value=entries.value.filter(entry=>entry.id!==id)
 }
 function push(text:string,kind:ToastKind='message',duration=kind==='quest'?5000:2000){
  const id=++sequence
  entries.value=[{id,text,kind},...entries.value]
  timers.set(id,setTimeout(()=>remove(id),duration))
  return id
 }
 function clear(){for(const t of timers.values())clearTimeout(t);timers.clear();entries.value=[]}
 return {entries,push,clear,remove}
}
