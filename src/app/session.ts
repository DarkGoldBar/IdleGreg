import type {Catalog} from '../contracts/content.ts'
import type {Payload,Snapshot,Workspace,World} from '../contracts/state.ts'
import type {Speed} from '../contracts/model.ts'
import type {Request,Result,Commit,GameCommand,GameEvent,Changes,Fault} from '../contracts/commands.ts'
import type {GameSession,Notice,SaveDocument,StoredRecord} from '../contracts/session.ts'
import {FactoryEngine,newWorld,emptyChanges,normalizeRuntime} from '../core/engine.ts'
import {readPayload} from './saveMigration.ts'
import {queries} from '../core/queries.ts'
import {advanceTracked,recheckQuests,rewardPending} from '../core/quests.ts'
import {advance,change,offline} from './clock.ts'
import {openDb,Records} from '../platform/indexedDb.ts'
const BAD=(code:Fault['code'],subject?:string):Result<never>=>({ok:false,error:{code,subject}})
export const AUTO_SAVE_MS=60_000
type Expansion={basic:Catalog;load:()=>Promise<Catalog>}
const advanced=(world:World,c:Catalog)=>world.progress.eras.some(id=>id!==c.start.era)

async function restoreContent(doc:SaveDocument|null,c:Catalog,creative:boolean,expansion?:Expansion){
 if(!doc||doc.format!=='IdleGreg'||doc.schema!==1||doc.contentVersion!==c.version)return null
 if(!expansion){const payload=readPayload(doc,c);return payload?{catalog:c,payload}:null}
 const basic=expansion.basic
 const eras=doc.data?.world?.progress?.eras
 if(!Array.isArray(eras)||!eras.includes(basic.start.era))return null
 if(!creative&&!eras.some(id=>id!==basic.start.era)){
  const payload=readPayload(doc,basic)
  if(payload)return {catalog:basic,payload}
 }
 // Existing shared saves can contain equipment crafted in creative mode.
 const catalog=await expansion.load(),payload=readPayload(doc,catalog)
 return payload?{catalog,payload}:null
}
export function initial(c:Catalog,seed=1):Payload{const world=newWorld(c,seed);return{world,clock:{speed:'normal',credits:0,fractionMs:0,offlineRemainderMs:0},ui:{positions:Object.fromEntries(c.start.nodes.map(n=>[n.id,{...n.position}])),viewport:{x:0,y:0,zoom:1},active:'tasks',sidebar:{open:true,width:320},panes:{},pins:[],tracked:advanceTracked(c,world,[]),prefs:{textOnly:true,motion:true}}}}
/** Keep display preferences, but start a new factory, clock and workspace layout. */
export function resetProgress(c:Catalog,previous:Workspace,seed:number):Payload{
 const p=initial(c,seed)
 p.ui.prefs={...previous.prefs};p.ui.sidebar.width=previous.sidebar.width
 return p
}
export class Session implements GameSession{
 private engine:FactoryEngine;private ui:Workspace;private clock:Payload['clock'];private revision=0
 private status:Snapshot['status']='ready';private listeners=new Set<(s:Snapshot,n:Notice)=>void>()
 private last=performance.now();private timer:number|undefined;private saveTimer:number|undefined;private pending:Promise<Result<number>>|null=null
 private hidden=document.hidden;private cached!:Snapshot;private busy=false;private closed=false
 private resumeSpeed:Exclude<Speed,'fast'>='normal'
 private record:StoredRecord|null;private queryApi;private releaseLock:()=>void;private owner:string;private epoch:number
 private loadingExpansion=false;private retryExpansionAt=0
 constructor(private c:Catalog,p:Payload,private records:Records,record:StoredRecord|null,owner:string,epoch:number,release:()=>void,readonlyMode:boolean,readonly creative=false,private legacy:SaveDocument|null=null,private expansion?:Expansion){
  this.engine=new FactoryEngine(c,p.world,creative);this.ui=p.ui;this.clock=p.clock;this.record=record;this.owner=owner;this.epoch=epoch;this.releaseLock=release;if(readonlyMode)this.status='readonly'
  this.queryApi=queries(c,()=>this.engine.world(),()=>this.ui.pins,()=>this.ui.tracked,creative);this.updateCache()
  this.timer=window.setInterval(()=>this.wake(),60);if(!readonlyMode)this.saveTimer=window.setInterval(()=>void this.save(),AUTO_SAVE_MS)
  document.addEventListener('visibilitychange',this.visibility);window.addEventListener('pagehide',this.leaving)
 }
 get catalog(){return this.c}
 get queries(){return this.queryApi}
 private useCatalog(c:Catalog,world:World){
  this.c=c
  this.engine=new FactoryEngine(c,world,this.creative)
  this.queryApi=queries(c,()=>this.engine.world(),()=>this.ui.pins,()=>this.ui.tracked,this.creative)
 }
 private loadExpansion(now=performance.now()){
  const expansion=this.expansion
  if(!expansion||this.c!==expansion.basic||this.loadingExpansion||this.closed||this.busy||now<this.retryExpansionAt||!advanced(this.engine.world(),this.c))return
  this.loadingExpansion=true
  void Promise.resolve().then(expansion.load).then(c=>{
   if(this.closed||this.busy||this.c!==expansion.basic||!advanced(this.engine.world(),this.c))return
   const before=this.engine.world(),world=structuredClone(before),events:GameEvent[]=[]
   recheckQuests(world,c,events)
   const prior={...before,progress:{...before.progress,eras:[c.start.era]}}
   this.ui={...this.ui,tracked:advanceTracked(c,world,this.ui.tracked,prior)}
   this.useCatalog(c,world)
   const changed=emptyChanges();changed.catalogFilter=true;changed.layout=true
   changed.quests=events.flatMap(event=>event.type==='questDone'?[event.quest]:[])
   this.commit(changed,events)
  }).catch(()=>{
   this.retryExpansionAt=performance.now()+5000
   if(!this.closed&&!this.busy&&this.c===expansion.basic&&advanced(this.engine.world(),this.c))this.emit({kind:'status',fault:{code:'CONTENT_LOAD_FAILED'}})
  }).finally(()=>{this.loadingExpansion=false})
 }
 private payload():Payload{return{world:this.engine.world(),ui:this.ui,clock:this.clock}}
 private updateCache(){this.cached={...this.payload(),revision:this.revision,status:this.status}}
 snapshot(){return this.cached}
 subscribe(fn:(s:Snapshot,n:Notice)=>void){this.listeners.add(fn);return()=>{this.listeners.delete(fn)}}
 private emit(n:Notice){this.updateCache();for(const cb of this.listeners)cb(this.cached,n)}
 private commit(changed:Changes,events:GameEvent[]=[]):Commit{
  // Change the chapter folders only when a new era is unlocked, not on every
  // render or save restore: players can still reopen older chapters manually.
  if(changed.catalogFilter&&!changed.reset){
   const eras=this.engine.world().progress.eras,previous=this.cached.world.progress.eras
   const rank=Math.max(-Infinity,...eras.filter(id=>!previous.includes(id)).map(id=>this.c.eras[id]!.rank))
   if(Number.isFinite(rank)){
    const panes={...this.ui.panes}
    for(const id of eras){const r=this.c.eras[id]!.rank;if(r>rank)continue;const key='tasks:chapters:'+id;panes[key]={height:180,scroll:0,...panes[key],collapsed:r<rank}}
    this.ui={...this.ui,panes};changed.layout=true
   }
  }
  const commit={revision:++this.revision,changed,events};this.emit({kind:'commit',commit});if(changed.catalogFilter)this.loadExpansion();return commit
 }
 private visibility=()=>{this.wake();this.hidden=document.hidden;if(this.hidden&&this.clock.speed==='fast'){this.clock=change(this.clock,this.resumeSpeed);const ch=emptyChanges();ch.clock=true;this.commit(ch)}if(this.hidden)void this.save()}
 private leaving=()=>{this.wake();void this.save()}
 private wake(){const now=performance.now(),elapsed=Math.max(0,now-this.last);this.loadExpansion(now);if(this.closed||this.busy||this.status==='readonly'){this.last=now;return}this.last=now
  const priorSpeed=this.clock.speed,plan=advance(this.clock,elapsed,this.resumeSpeed);this.clock=plan.next;const total=plan.normalSteps+plan.fastSteps;if(!total&&priorSpeed===this.clock.speed)return
  const ch=emptyChanges(),events:GameEvent[]=[],before=this.engine.world()
  for(let n=0;n<total;n++){const step=this.engine.step();for(const key of ['nodes','edges','items','quests'] as const){for(const id of step.changed[key])if(!(ch[key] as string[]).includes(id))(ch[key] as string[]).push(id)}ch.catalogFilter ||= step.changed.catalogFilter
   for(const ev of step.events){events.push(ev);if(ev.type==='exploded'){this.ui=structuredClone(this.ui);delete this.ui.positions[ev.node];delete this.ui.panes['node:'+ev.node];ch.layout=true}}
   if(step.events.some(e=>e.type==='boilerWarning'||e.type==='exploded')){this.clock={...change(this.clock,'paused'),credits:this.clock.credits+Math.max(0,plan.fastSteps-n-1)};break}
  }
  if(events.some(e=>e.type==='questDone')){this.ui={...this.ui,tracked:advanceTracked(this.c,this.engine.world(),this.ui.tracked,before)};ch.layout=true}
  ch.nodes=[...new Set(ch.nodes)];ch.clock=true;this.commit(ch,events.slice(-500))
 }
 dispatch(req:Request):Result<Commit>{
  if(this.closed)return BAD('CLOSED');if(this.busy)return BAD('BUSY');this.wake()
  if(req.expectedRevision!==undefined&&req.expectedRevision!==this.revision)return BAD('STALE')
  const cmd=req.command,ch=emptyChanges();if(this.status==='readonly')return BAD('READ_ONLY')
  if(cmd.type==='speed'){if(cmd.speed==='fast'){if(this.hidden||!this.clock.credits)return BAD(this.hidden?'BACKGROUND':'NO_CREDITS');if(this.clock.speed!=='fast')this.resumeSpeed=this.clock.speed}this.clock=change(this.clock,cmd.speed);ch.clock=true;return{ok:true,value:this.commit(ch,[{type:'speedChanged',speed:cmd.speed}])}}
  let u=structuredClone(this.ui)
  switch(cmd.type){
   case 'move':if(!this.engine.world().nodes[cmd.node]||!Number.isFinite(cmd.at.x)||!Number.isFinite(cmd.at.y))return BAD('INVALID');u.positions[cmd.node]={...cmd.at};break
   case 'view':if(!Number.isFinite(cmd.viewport.zoom)||cmd.viewport.zoom<=0)return BAD('INVALID');u.viewport={...cmd.viewport};break
   case 'sidebar':u.active=cmd.active;u.sidebar={open:cmd.open,width:Math.max(240,Math.min(600,cmd.width))};break
   case 'pane':u.panes[cmd.key]=cmd.state;break
   case 'pin':u.pins=u.pins.filter(i=>i!==cmd.item);if(cmd.enabled)u.pins.push(cmd.item);break
   case 'track':if(!this.c.quests[cmd.quest])return BAD('NOT_FOUND',cmd.quest);if(cmd.enabled&&this.engine.world().progress.done.includes(cmd.quest)&&!rewardPending(this.engine.world(),this.c,cmd.quest))return BAD('NOT_READY',cmd.quest);if(cmd.enabled){if(!u.tracked.includes(cmd.quest))u.tracked.push(cmd.quest)}else u.tracked=u.tracked.filter(i=>i!==cmd.quest);break
   case 'preferences':u.prefs=cmd.prefs;break
   default:{
    const before=this.engine.world(),r=this.engine.execute(cmd as GameCommand);if(!r.ok)return r
    if(r.value.events.some(e=>e.type==='questDone'||e.type==='questRewardClaimed')){
     const tracked=advanceTracked(this.c,this.engine.world(),u.tracked,before)
     if(JSON.stringify(tracked)!==JSON.stringify(u.tracked)){u.tracked=tracked;r.value.changed.layout=true}
    }
    if(cmd.type==='place'){const e=r.value.events.find(e=>e.type==='placed');if(e?.type==='placed'){u.positions[e.node]={...cmd.at};r.value.changed.layout=true}}
    if(cmd.type==='dismantle'){delete u.positions[cmd.node];delete u.panes['node:'+cmd.node];r.value.changed.layout=true}
    this.ui=u;return{ok:true,value:this.commit(r.value.changed,r.value.events)}
   }
  }
  this.ui=u;ch.layout=true;return{ok:true,value:this.commit(ch)}
 }
 private document(p=this.payload()):SaveDocument{const data=structuredClone(p);if(data.clock.speed==='fast')data.clock=change(data.clock,this.resumeSpeed);return{format:'IdleGreg',schema:1,contentVersion:this.c.version,savedAtMs:Date.now(),data}}
 async save():Promise<Result<number>>{
  if(this.status==='readonly')return BAD('READ_ONLY');if(this.closed)return BAD('CLOSED');if(this.busy)return BAD('BUSY');if(this.pending)return this.pending
  this.wake();const doc=this.document()
  const job=(async():Promise<Result<number>>=>{try{this.record=await this.records.write(this.owner,this.epoch,this.record?.generation??0,doc,Math.max(this.record?.settledAtMs??0,doc.savedAtMs));this.emit({kind:'saved',generation:this.record.generation});return {ok:true,value:this.record.generation}}catch(e){const conflict=String(e).includes('SAVE_CONFLICT');if(conflict){this.status='readonly';this.releaseLock()}this.emit({kind:'status',fault:{code:conflict?'SAVE_CONFLICT':'STORAGE_FAILED'}});return BAD(conflict?'SAVE_CONFLICT':'STORAGE_FAILED')}})()
  this.pending=job;try{return await job}finally{this.pending=null}
 }
 exportJson():Result<string>{return {ok:true,value:JSON.stringify(this.document(),null,2)}}
 get hasLegacySave(){return this.legacy!==null}
 exportLegacyJson():Result<string>{return this.legacy?{ok:true,value:JSON.stringify(this.legacy,null,2)}:BAD('NOT_FOUND')}
 async importJson(text:string):Promise<Result<Commit>>{
  if(this.status==='readonly')return BAD('READ_ONLY');if(this.busy||this.closed)return BAD('BUSY')
  let doc:SaveDocument;try{doc=JSON.parse(text)}catch{return BAD('INVALID_SAVE')}
  if(!doc||doc.format!=='IdleGreg'||doc.schema!==1||doc.contentVersion!==this.c.version)return BAD('UNSUPPORTED_VERSION')
  this.busy=true
  try{
   let restored:Awaited<ReturnType<typeof restoreContent>>
   try{restored=await restoreContent(doc,this.c,this.creative,this.expansion)}catch{return BAD('CONTENT_LOAD_FAILED')}
   if(!restored)return BAD('INVALID_SAVE')
   const {catalog,payload:p}=restored
   if(this.pending)await this.pending
   normalizeRuntime(p.world,catalog);if(p.clock.speed==='fast')p.clock.speed='normal'
   const next=this.document(p)
   this.record=await this.records.write(this.owner,this.epoch,this.record?.generation??0,next,Math.max(this.record?.settledAtMs??0,next.savedAtMs))
   this.useCatalog(catalog,p.world);this.ui=p.ui;this.clock=p.clock;this.last=performance.now()
   const ch=emptyChanges();ch.reset=true;return{ok:true,value:this.commit(ch,[{type:'restored'}])}
  }catch{return BAD('STORAGE_FAILED')}finally{this.busy=false}
 }
 async hardReset():Promise<Result<Commit>>{
  if(this.status==='readonly')return BAD('READ_ONLY');if(this.closed)return BAD('CLOSED');if(this.busy)return BAD('BUSY')
  this.busy=true
  try{
   if(this.pending){const result=await this.pending;if(!result.ok)return result}
   const catalog=this.creative?this.c:this.expansion?.basic??this.c
   const p=resetProgress(catalog,this.ui,crypto.getRandomValues(new Uint32Array(1))[0]||1),doc=this.document(p)
   // Persist the fresh world and clear its previous backup in the same transaction.
   this.record=await this.records.write(this.owner,this.epoch,this.record?.generation??0,doc,doc.savedAtMs,'clear')
   this.useCatalog(catalog,p.world);this.ui=p.ui;this.clock=p.clock;this.last=performance.now()
   const ch=emptyChanges();ch.reset=true;return{ok:true,value:this.commit(ch,[{type:'hardReset'}])}
  }catch(e){
   const conflict=String(e).includes('SAVE_CONFLICT')
   if(conflict){this.status='readonly';this.releaseLock();this.emit({kind:'status',fault:{code:'SAVE_CONFLICT'}})}
   return BAD(conflict?'SAVE_CONFLICT':'STORAGE_FAILED')
  }finally{this.busy=false}
 }
 async restoreBackup(){if(!this.record?.backup)return BAD('NOT_FOUND');return this.importJson(JSON.stringify(this.record.backup))}
 async close():Promise<Result<void>>{if(this.closed)return{ok:true,value:undefined};if(this.status!=='readonly'){const s=await this.save();if(!s.ok)return s}this.closed=true;clearInterval(this.timer);clearInterval(this.saveTimer);document.removeEventListener('visibilitychange',this.visibility);window.removeEventListener('pagehide',this.leaving);this.releaseLock();this.status='closed';this.emit({kind:'status'});return{ok:true,value:undefined}}
}
export async function openSession(basic:Catalog,creative=false,allowConcurrent=import.meta.env?.DEV??false,loadExpansion?:()=>Promise<Catalog>):Promise<Session>{
 // v2.0 changes progression and fluid storage. Keep the previous slot
 // intact and use a versioned slot, rather than attempting a lossy migration.
 const expansion=loadExpansion?{basic,load:loadExpansion}:undefined
 const db=await openDb(),records=new Records(db,'main:'+basic.version,!allowConcurrent);let release=()=>{},writable=allowConcurrent
 const owner=crypto.randomUUID(),seed=crypto.getRandomValues(new Uint32Array(1))[0]||1
 if(!allowConcurrent){
  if(navigator.locks){await new Promise<void>((resolve,reject)=>{void navigator.locks.request('idlegreg:writer:'+records.slot,{mode:'exclusive',ifAvailable:true},async lock=>{if(!lock){resolve();return}writable=true;await new Promise<void>(unlock=>{release=unlock;resolve()})}).catch(reject)})}
  else throw Error('当前浏览器未提供 Web Locks；请使用现代 Chrome/Edge 或 localhost。')
 }
 try{const legacy=(await new Records(db,'main:m1.2.1').read())?.current??(await new Records(db).read())?.current??null;let record=await records.read();let p:Payload,epoch=0,c=basic;const now=Date.now()
 if(record){const restored=await restoreContent(record.current,basic,creative,expansion)??await restoreContent(record.backup,basic,creative,expansion);if(!restored)throw Error('存档无效且没有可恢复的备份');c=restored.catalog;p=restored.payload;if(writable)p.clock=offline(p.clock,now-record.settledAtMs)}
 else{if(creative&&expansion)c=await expansion.load();p=initial(c,seed)}
 normalizeRuntime(p.world,c);
 if(writable){if(!allowConcurrent)epoch=await records.claim(owner);const doc:SaveDocument={format:'IdleGreg',schema:1,contentVersion:c.version,savedAtMs:now,data:p};record=await records.write(owner,epoch,record?.generation??0,doc,Math.max(record?.settledAtMs??0,now),'keep')}
 return new Session(c,p,records,record,owner,epoch,release,!writable,creative,legacy,expansion)
 }catch(e){release();throw e}
}
