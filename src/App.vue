<script setup lang="ts">
import {computed,ref,shallowRef,onMounted,onBeforeUnmount,watch} from 'vue'
import type {Snapshot,Directory,Machine} from './contracts/state.ts'
import type {ItemId,NodeId,EdgeId,QuestId,RecipeId} from './contracts/model.ts'
import type {Command,ErrorCode} from './contracts/commands.ts'
import type {TapSurface} from './contracts/content.ts'
import type {GameSession} from './contracts/session.ts'
import {catalog,matches} from './content/compile.ts'
import {item,label} from './content/catalog.ts'
import {openSession} from './app/session.ts'
import ItemIcon from './ui/ItemIcon.vue'
import RecipeCard from './ui/RecipeCard.vue'
import FactoryCanvas from './ui/FactoryCanvas.vue'
import DeviceDetails from './ui/DeviceDetails.vue'
import LineIcon from './ui/LineIcon.vue'
import ToastStack from './ui/ToastStack.vue'
import NotificationDot from './ui/NotificationDot.vue'
import {useToastQueue} from './ui/useToastQueue.ts'
import {useInventoryNotices} from './ui/useInventoryNotices.ts'
import {amount,chooseHand,clampHand,useHand,acquireHand,takeQuantity,placeQuantity,type Hand} from './ui/hand.ts'
import {room,compatible} from './core/slots.ts'
const session=shallowRef<GameSession|null>(null),snapshot=shallowRef<Snapshot|null>(null)
const error=ref(''),loading=ref(true),selected=ref<NodeId|null>(null),selectedEdge=ref<EdgeId|null>(null),hand=ref<Hand|null>(null),cursor=ref({x:0,y:0,flipX:false,flipY:false}),canvas=ref<InstanceType<typeof FactoryCanvas>|null>(null)
const search=ref(''),focus=ref<ItemId|null>(null),mode=ref<'source'|'uses'>('source'),history=ref<{id:ItemId;mode:'source'|'uses'}[]>([])
const flashes=ref<Record<string,number>>({})
const inventoryNotices=useInventoryNotices()
const {timestamps:recent,latest:inventoryNotice}=inventoryNotices
function returnHandOnInventoryBackground(e:MouseEvent,half=false){
 if(hand.value&&e.target instanceof Element&&!e.target.closest('button,.pane-heading'))consumeHand(placeQuantity(hand.value.count,half))
}
function pointer(e:PointerEvent){cursor.value={x:e.clientX,y:e.clientY,flipX:e.clientX>window.innerWidth-220,flipY:e.clientY>window.innerHeight-55}}
const placing=computed(()=>hand.value&&catalog.items[hand.value.item]?.kind==='device'?hand.value.item:null)

const fileInput=ref<HTMLInputElement|null>(null);let un=()=>{}
const notices=useToastQueue()
const canvasGeneration=ref(0)
const resetDialog=ref<HTMLDialogElement|null>(null),resetOpen=ref(false),resetting=ref(false),resetError=ref('')
const fastHold=ref<{before:'normal'|'paused';input:number|string}|null>(null)
const faultText:Partial<Record<ErrorCode,string>>={STALE:'状态已变化，请重试',MISSING_INPUT:'材料不足',TOOL_REQUIRED:'需要工具',TOOL_WORN:'工具耐久不足',SLOT_FULL:'槽位已满',SLOT_EMPTY:'槽位为空',REJECTED_ITEM:'槽位不接受该物品',NOT_READY:'尚未就绪',BAD_PORT:'该装置没有可用端口',BAD_DIRECTION:'需要从出料口连接到进料口',DUPLICATE_EDGE:'连接已经存在',PIPE_REQUIRED:'缺少锡物品管道',NOT_FOUND:'对象不存在',PAUSED:'模拟已暂停',NO_CREDITS:'高速 Tick 不足',READ_ONLY:'另一个标签页拥有写入权',INVALID_SAVE:'存档数据无效',UNSUPPORTED_VERSION:'不支持此存档版本',STORAGE_FAILED:'保存失败',SAVE_CONFLICT:'存档写入冲突'}
function message(s:string){notices.push(s)}
function execute(c:Command){const r=session.value?.dispatch({command:c});if(!r)return false;if(!r.ok){message((faultText[r.error.code]??r.error.code)+(r.error.subject?' · '+label(r.error.subject):''));return false}return true}
function beginFast(input:number|string){
 const current=snapshot.value
 if(fastHold.value||!current||current.status==='readonly'||!current.clock.credits||current.clock.speed==='fast')return false
 fastHold.value={before:current.clock.speed,input}
 if(!execute({type:'speed',speed:'fast'})){fastHold.value=null;return false}
 return true
}
function endFast(input?:number|string){
 const held=fastHold.value
 if(!held||(input!==undefined&&input!==held.input))return
 fastHold.value=null
 if(snapshot.value?.clock.speed==='fast')execute({type:'speed',speed:held.before})
}
function pressFast(e:PointerEvent){
 if(e.button!==0||!e.isPrimary)return
 if(beginFast(e.pointerId))(e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId)
}
function fastKeyDown(e:KeyboardEvent){if(!e.repeat)beginFast(e.key)}
function releaseFast(){endFast()}
function visibilityFast(){if(document.hidden)endFast()}
function playback(speed:'normal'|'paused'){fastHold.value=null;execute({type:'speed',speed})}
onMounted(async()=>{try{session.value=await openSession(catalog);snapshot.value=session.value.snapshot();inventoryNotices.reset(snapshot.value.world.bag);un=session.value.subscribe((s,n)=>{snapshot.value=s;if(n.kind==='commit'){if(n.commit.changed.reset){fastHold.value=null;selected.value=null;selectedEdge.value=null;hand.value=null;focus.value=null;search.value='';history.value=[];mode.value='source';canvasGeneration.value++;flashes.value={};inventoryNotices.reset(s.world.bag);notices.clear()}for(const ev of n.commit.events)if(ev.type==='transferred')flashes.value[ev.edge]=ev.tick;else if(ev.type==='questDone')notices.push(label(ev.quest)+' 任务完成','quest')}else if(n.kind==='saved')message('存档已保存');else if(n.fault)message(faultText[n.fault.code]??n.fault.code)});window.addEventListener('keydown',key);window.addEventListener('pointermove',pointer);window.addEventListener('blur',releaseFast);document.addEventListener('visibilitychange',visibilityFast)}catch(e){error.value=String(e)}finally{loading.value=false}})
onBeforeUnmount(()=>{endFast();un();window.removeEventListener('keydown',key);window.removeEventListener('pointermove',pointer);window.removeEventListener('blur',releaseFast);document.removeEventListener('visibilitychange',visibilityFast);inventoryNotices.reset();notices.clear();void session.value?.close()})
const s=computed(()=>snapshot.value!)
const playbackSpeed=computed(()=>fastHold.value?.before??s.value.clock.speed)
const directory=computed(()=>s.value.ui.active)
const dirs:{id:Directory;icon:string;name:string}[]=[{id:'tasks',icon:'tasks',name:'任务'},{id:'inventory',icon:'inventory',name:'物品'},{id:'recipes',icon:'recipes',name:'配方'}]
function show(id:Directory,force=false){execute({type:'sidebar',active:id,open:force||id!==directory.value||!s.value.ui.sidebar.open,width:s.value.ui.sidebar.width})}
function key(e:KeyboardEvent){if(!snapshot.value||resetOpen.value)return;if(e.ctrlKey&&e.key.toLowerCase()==='b'&&!['INPUT','TEXTAREA'].includes((e.target as HTMLElement)?.tagName)){e.preventDefault();show(directory.value)}if(e.key==='Escape'){hand.value=null;selected.value=null;selectedEdge.value=null}}
function browse(id:ItemId,m:'source'|'uses'='source'){if(focus.value&&(focus.value!==id||mode.value!==m))history.value.push({id:focus.value,mode:mode.value});focus.value=id;mode.value=m;show('recipes',true)}
function back(){const b=history.value.pop();focus.value=b?.id??null;mode.value=b?.mode??'source'}
const qviews=computed(()=>{void s.value.revision;return session.value?.queries.quests()??[]})
const currentMain=computed(()=>qviews.value.find(q=>q.status==='open'&&catalog.quests[q.id]?.line==='main'))
const currentSides=computed(()=>qviews.value.filter(q=>q.status==='open'&&q.tracked))
const questGroups=computed(()=>{
 const groups=new Map<string,{line:'main'|'side';chapter:string;rows:Array<(typeof qviews.value)[number]>}>()
 for(const q of qviews.value){const d=catalog.quests[q.id]!;const k=d.line+':'+d.chapter;if(!groups.has(k))groups.set(k,{line:d.line,chapter:d.chapter,rows:[]});groups.get(k)!.rows.push(q)}
 return [...groups.values()]
})
const bag=computed(()=>{const counts=Object.entries(s.value.world.bag.counts).filter(([,n])=>(n??0)>0).map(([id,count])=>({id:id as ItemId,count:count!}));for(const t of Object.values(s.value.world.bag.tools)){if(!t)continue;const row=counts.find(r=>r.id===t.item);if(row)row.count++;else counts.push({id:t.item,count:1})}return counts.sort((a,b)=>label(a.id).localeCompare(label(b.id),'zh-CN'))})
const groups=computed(()=>[{name:'工具',list:bag.value.filter(i=>catalog.items[i.id]?.kind==='tool')},{name:'装置',list:bag.value.filter(i=>catalog.items[i.id]?.kind==='device')},{name:'其他资源',list:bag.value.filter(i=>!['tool','device'].includes(catalog.items[i.id]?.kind??''))}])
const results=computed(()=>{void s.value.revision;return session.value?.queries.search(search.value,0,120)??[]})
const acquisitions=computed(()=>{void s.value.revision;return focus.value?session.value!.queries.sources(focus.value):[]})
const recipeIds=computed(()=>focus.value?(mode.value==='uses'?session.value!.queries.uses(focus.value):acquisitions.value.flatMap(x=>x.kind==='recipe'?[x.recipe]:[])):[])
const gatherSources=computed(()=>mode.value==='source'?acquisitions.value.filter(x=>x.kind==='gather'):[])
const selectedNode=computed(()=>selected.value?s.value.world.nodes[selected.value]:null)
const edge=computed(()=>selectedEdge.value?s.value.world.edges[selectedEdge.value]:null)
const doneCount=computed(()=>qviews.value.filter(q=>q.status==='done'&&catalog.quests[q.id]?.line==='main').length)
const totalMain=computed(()=>qviews.value.filter(q=>catalog.quests[q.id]?.line==='main').length)
// Hand is a reservation of backpack stock; it never creates a second inventory.
function choose(id:ItemId,event:MouseEvent,half=false){
 pointer(event as PointerEvent)
 if(event.altKey){browse(id,half?'uses':'source');return}
 if(hand.value)consumeHand(placeQuantity(hand.value.count,half))
 else hand.value=chooseHand(s.value.world.bag,id,half)
 selected.value=null;selectedEdge.value=null
}
watch(()=>snapshot.value?.world.bag,bag=>{if(bag)hand.value=clampHand(bag,hand.value)})
// Observe both changes together: acquiring into the hand also changes the backing bag.
watch([()=>snapshot.value?.world.bag,hand],([bag,h])=>{if(bag)inventoryNotices.sync(bag,h)})
function consumeHand(count:number){hand.value=useHand(hand.value,count)}
function gain(cmd:Command,preferred?:ItemId){
 const before=s.value.world.bag
 if(!execute(cmd))return false
 const after=s.value.world.bag
 const gains=(Object.keys(catalog.items) as ItemId[]).map(id=>({id,count:amount(after,id)-amount(before,id)})).filter(x=>x.count>0)
 const g=(preferred&&gains.find(x=>x.id===preferred))||gains[0]
 if(g)hand.value=acquireHand(after,hand.value,g.id,g.count)
 return true
}
function buffer(node:NodeId,slotId:string,half=false){
 const m=s.value.world.nodes[node];if(!m)return
 const slot=catalog.devices[m.device]!.slots.find(x=>x.id===slotId);if(!slot)return
 const st=m.slots[slotId],h=hand.value
 if(slot.role==='output'||!h){
  if(st)gain({type:'withdraw',source:{node,slot:slotId},count:takeQuantity(st.count,half)},st.item)
  return
 }
 if(!compatible(catalog,m as Machine,slot,h.item)){message('槽位不接受 '+label(h.item));return}
 if(st&&st.item!==h.item){
  const count=Math.min(placeQuantity(h.count,half),slot.capacity,s.value.world.bag.counts[h.item]??0)
  if(count)gain({type:'swap',target:{node,slot:slotId},stack:{item:h.item,count},expectedItem:st.item},st.item)
  return
 }
 const count=Math.min(placeQuantity(h.count,half),room(catalog,m as Machine,slot,h.item),s.value.world.bag.counts[h.item]??0)
 if(!count){message('槽位已满或物品不匹配');return}
 if(execute({type:'deposit',target:{node,slot:slotId},stack:{item:h.item,count}}))consumeHand(count)
}
function collect(node:NodeId,id:ItemId,available:number,half=false){const count=takeQuantity(available,half);if(count)gain({type:'collect',node,item:id,count},id)}
function tap(node:NodeId,surface:TapSurface){
 const m=s.value.world.nodes[node],h=hand.value
 const surfaceName=surface==='lava'?'熔岩':'水'
 if(!m||!h){message('请先手持可转换的物品');return}
 const rec=(catalog.byDevice[m.device]??[]).map(id=>catalog.recipes[id]!).find(r=>r.kind==='tap'&&r.surface===surface&&r.inputs.length===1&&matches(r.inputs[0].match,h.item,catalog))
 if(!rec||h.count<rec.inputs[0].count){message(surfaceName+'不接受 '+label(h.item));return}
 const count=rec.inputs[0].count,before=s.value.world.bag
 if(execute({type:'convert',node,recipe:rec.id,choices:{ingredients:{'0':h.item}}})){
  consumeHand(count)
  if(!hand.value){const out=rec.outputs[0];if(out)hand.value=acquireHand(s.value.world.bag,null,out.item,amount(s.value.world.bag,out.item)-amount(before,out.item))}
 }
}
function plant(node:NodeId){
 const h=hand.value
 if(execute({type:'plant',node,crop:'crop:rubber',soil:item('dirt')})&&h&&(h.item===item('sapling')||h.item===item('dirt')))consumeHand(1)
}
function chooseNode(id:NodeId|null){selected.value=id;selectedEdge.value=null}
function chooseEdge(id:EdgeId){selectedEdge.value=id;selected.value=null}
function togglePin(id:ItemId){execute({type:'pin',item:id,enabled:!s.value.ui.pins.includes(id)})}
function togglePane(k:string){const state=s.value.ui.panes[k]??{collapsed:false,height:180,scroll:0};execute({type:'pane',key:k,state:{...state,collapsed:!state.collapsed}})}
const isCollapsed=(k:string)=>s.value.ui.panes[k]?.collapsed??false
function sizeSide(e:PointerEvent){e.preventDefault();const start=e.clientX,width=s.value.ui.sidebar.width;let last=width;const move=(x:PointerEvent)=>{last=width+x.clientX-start;execute({type:'sidebar',active:directory.value,open:true,width:last})};const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end)};window.addEventListener('pointermove',move);window.addEventListener('pointerup',end)}
async function save(){const r=await session.value!.save();if(!r.ok&&r.error.code!=='STORAGE_FAILED'&&r.error.code!=='SAVE_CONFLICT')message(faultText[r.error.code]??r.error.code)}
function exportSave(){const r=session.value!.exportJson();if(!r.ok){message(faultText[r.error.code]??r.error.code);return}const u=URL.createObjectURL(new Blob([r.value],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='IdleGreg-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);message('存档导出已开始')}
async function importSave(e:Event){const input=e.target as HTMLInputElement,f=input.files?.[0];if(!f)return;try{const r=await session.value!.importJson(await f.text());message(r.ok?'存档导入成功':faultText[r.error.code]??r.error.code)}catch{message('读取存档文件失败')}finally{input.value=''}}
async function backup(){const r=await session.value!.restoreBackup();message(r.ok?'已恢复备份':faultText[r.error.code]??r.error.code)}
const reload=()=>window.location.reload()
const confirmRestore=ref(false)
function openReset(){
 if(!resetDialog.value||s.value.status==='readonly')return
 resetError.value='';resetOpen.value=true;resetDialog.value.showModal()
}
function cancelReset(e?:Event){e?.preventDefault();if(!resetting.value)resetDialog.value?.close()}
async function hardReset(){
 if(!session.value||resetting.value)return
 resetting.value=true;resetError.value=''
 try{
  const result=await session.value.hardReset()
  if(result.ok){
   confirmRestore.value=false;resetDialog.value?.close();message('进度已重置')
  }else resetError.value=faultText[result.error.code]??result.error.code
 }catch{resetError.value='重置失败，请重试。'}
 finally{resetting.value=false}
}
function needId(n:any):ItemId{return n.match.item??catalog.tags[n.match.tag as keyof typeof catalog.tags]?.[0]}
</script>
<template>
 <main v-if="loading||error" class="boot"><div class="brand-large">IdleGreg</div><div>{{error||'正在打开工厂…'}}</div><button v-if="error" @click="reload()">重新打开</button></main>
 <div v-else-if="snapshot&&session" class="workbench">
 <aside class="activity"><div class="brand-mark" title="IdleGreg">IG</div><button v-for="d in dirs" :key="d.id" :class="{active:directory===d.id&&s.ui.sidebar.open}" :title="d.name" :aria-label="d.name" @click="show(d.id)"><LineIcon :name="d.icon"/><NotificationDot v-if="d.id==='inventory'&&inventoryNotice!==undefined" :at="inventoryNotice" class="activity-dot"/></button><div class="activity-spacer" @click="returnHandOnInventoryBackground($event)" @contextmenu.prevent="returnHandOnInventoryBackground($event,true)"></div><button title="设置" aria-label="设置" :class="{active:directory==='settings'&&s.ui.sidebar.open}" @click="show('settings')"><LineIcon name="settings"/></button></aside>
 <aside v-if="s.ui.sidebar.open" class="sidebar" :style="{width:s.ui.sidebar.width+'px'}">
  <header class="side-title"><span>{{dirs.find(d=>d.id===directory)?.name??'设置'}}</span><button class="icon-button" title="收起侧栏 Ctrl+B" @click="show(directory)">‹</button></header>
  <div v-if="directory==='tasks'" class="side-content tasks">
   <div class="pane-heading" @click="togglePane('current')"><span>{{isCollapsed('current')?'▸':'▾'}} 当前目标</span><span class="muted">{{doneCount}} / {{totalMain}}</span></div>
   <div v-if="!isCollapsed('current')" class="pane-body"><template v-if="currentMain"><div class="current-title">{{label(currentMain.id)}}</div><p>{{label(catalog.quests[currentMain.id]!.textKey)}}</p><button v-for="(r,i) in catalog.quests[currentMain.id]!.needs" :key="i" class="task-item item-line" @click="browse(needId(r))" @contextmenu.prevent="browse(needId(r),'uses')"><ItemIcon :id="needId(r)"/><span :class="currentMain.requirements[i]?.met?'green':'muted'">{{currentMain.requirements[i]?.met?'✓':currentMain.requirements[i]?.held+'/'+r.count}}</span><span class="muted">›</span></button></template><div v-else class="milestone"><strong>青铜时代</strong><span>M1 主线已完成</span></div><div v-for="q in currentSides" :key="q.id" class="tracked"><strong>{{label(q.id)}}</strong><button v-for="n in catalog.quests[q.id]!.needs" class="item-line" @click="browse(needId(n))"><ItemIcon :id="needId(n)" :count="n.count"/></button></div></div>
   <div class="pane-heading" @click="togglePane('chapters')"><span>{{isCollapsed('chapters')?'▸':'▾'}} 章节</span></div>
   <div v-if="!isCollapsed('chapters')" class="pane-body chapter-list"><div v-for="g in questGroups" :key="g.line+g.chapter"><div class="section-label">{{g.chapter}}</div><div v-for="q in g.rows" :key="q.id" class="quest-row" :class="q.status"><span class="quest-status">{{q.status==='done'?'✓':q.status==='open'?'○':'·'}}</span><button @click="browse(needId(catalog.quests[q.id]!.needs[0]))">{{label(q.id)}}</button><button v-if="g.line==='side'" class="icon-button" :title="q.tracked?'取消固定':'固定支线'" @click="execute({type:'track',quest:q.id,enabled:!q.tracked})">{{q.tracked?'◆':'◇'}}</button><span v-if="q.status==='done'" class="muted">完成</span></div></div></div>
  </div>
  <div v-else-if="directory==='inventory'" class="side-content" @click="returnHandOnInventoryBackground($event)" @contextmenu.prevent="returnHandOnInventoryBackground($event,true)"><template v-for="g in groups" :key="g.name"><div class="pane-heading" @click="togglePane(g.name)"><span>{{isCollapsed(g.name)?'▸':'▾'}} {{g.name}}</span><span class="muted">{{g.list.length}}</span></div><div v-if="!isCollapsed(g.name)" class="pane-body inventory-list"><div v-if="!g.list.length" class="empty">空</div><button v-for="r in g.list" :key="r.id" class="item-line inventory-item" :class="{chosen:hand?.item===r.id}" @click="choose(r.id,$event)" @contextmenu.prevent.stop="choose(r.id,$event,true)" title="空手：左键取最多64，右键取一半；手持：左键归还，右键归还一半 · Alt+左键来源 · Alt+右键用途"><ItemIcon :id="r.id" :count="r.count-(hand?.item===r.id?hand.count:0)" :notice="recent[r.id]"/><span v-if="catalog.items[r.id]?.kind==='tool'" class="muted">{{Object.values(s.world.bag.tools).filter(t=>t?.item===r.id).map(t=>t!.durability).join(',')}} 耐久</span></button></div></template></div>
  <div v-else-if="directory==='recipes'" class="side-content recipe-panel">
   <div class="pane-heading" @click="togglePane('pins')"><span>{{isCollapsed('pins')?'▸':'▾'}} 置顶</span><span class="muted">{{s.ui.pins.length}}</span></div><div v-if="!isCollapsed('pins')" class="pins"><button v-for="id in s.ui.pins" :key="id" class="item-line" @click="browse(id)" @contextmenu.prevent="browse(id,'uses')"><ItemIcon :id="id"/></button><span v-if="!s.ui.pins.length" class="muted">无置顶物品</span></div>
   <div class="search-box"><input v-model="search" placeholder="搜索物品 / #标签" aria-label="搜索物品" @input="focus=null"><button v-if="search" class="icon-button" @click="search=''">×</button></div>
   <div v-if="focus" class="recipe-focus"><div class="focus-title"><button class="icon-button" @click="back" title="返回">‹</button><ItemIcon :id="focus"/><button class="icon-button" @click="togglePin(focus)" title="置顶">{{s.ui.pins.includes(focus)?'◆':'◇'}}</button></div><div class="tab-row"><button :class="{active:mode==='source'}" @click="mode='source'">来源</button><button :class="{active:mode==='uses'}" @click="mode='uses'">用途</button><button @click="focus=null">全部物品</button></div>
    <div v-for="g in gatherSources" :key="g.device" class="gather"><span>装置采集</span><strong>{{label(g.device)}}</strong><button @click="()=>{const n=Object.values(s.world.nodes).find(n=>n?.device===g.device);if(n)canvas?.locate(n.id)}">定位</button></div>
    <RecipeCard v-for="id in recipeIds" :key="id" :recipe="catalog.recipes[id]!" :session="session" :snapshot="s" :execute="execute" @browse="browse"/><div v-if="!recipeIds.length&&!gatherSources.length" class="empty">暂无当前时代的配方或来源</div>
   </div><div v-else class="search-results"><button v-for="r in results" :key="r.id" class="item-line result-item" @click="browse(r.id)" @contextmenu.prevent="browse(r.id,'uses')"><ItemIcon :id="r.id"/><span v-if="r.canCraft" class="craftable" title="可合成">⚒</span><span class="muted">{{r.held||''}}</span></button><div v-if="!results.length" class="empty">无匹配物品</div></div>
  </div>
  <div v-else class="side-content settings"><div class="pane-heading">显示</div><label><input type="checkbox" :checked="s.ui.prefs.textOnly" @change="execute({type:'preferences',prefs:{...s.ui.prefs,textOnly:!s.ui.prefs.textOnly}})">画布文字模式</label><label><input type="checkbox" :checked="s.ui.prefs.motion" @change="execute({type:'preferences',prefs:{...s.ui.prefs,motion:!s.ui.prefs.motion}})">物流动效</label><div class="pane-heading">存档</div><button @click="save">立即保存</button><button @click="exportSave">导出 JSON</button><button @click="fileInput?.click()">导入 JSON</button><input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importSave"><button v-if="!confirmRestore" @click="confirmRestore=true">恢复上一份备份</button><div v-else class="row"><button class="danger" @click="backup();confirmRestore=false">确认恢复</button><button @click="confirmRestore=false">取消</button></div><button class="danger" :disabled="s.status==='readonly'" @click="openReset">硬重置进度</button><div class="pane-heading">关于</div><p>IdleGreg · M1.1<br>本地单机工厂模拟</p></div>
  <div class="resize-grip" @pointerdown="sizeSide"></div>
 </aside>
 <section class="main-area">
  <header class="workbar"><div class="file-tab"><span class="tiny-grid">▦</span> 工厂 <span class="muted">/</span> {{s.world.progress.eras.includes('era:bronze')?'青铜':'起步'}}</div><div class="clock-controls">
   <button :class="{active:playbackSpeed==='normal'}" @click="playback('normal')" title="正常运行" aria-label="正常运行" :aria-pressed="playbackSpeed==='normal'"><LineIcon name="play"/></button>
   <button :class="{active:playbackSpeed==='paused'}" @click="playback('paused')" title="暂停" aria-label="暂停" :aria-pressed="playbackSpeed==='paused'"><LineIcon name="pause"/></button>
   <span class="clock-rate">{{s.status==='readonly'||s.clock.speed==='paused'?0:s.clock.speed==='fast'?50:5}} tick/s</span>
   <div class="clock-boost"><button :class="{active:s.clock.speed==='fast'}" :disabled="s.status==='readonly'||(!s.clock.credits&&!fastHold)" @pointerdown.prevent="pressFast" @pointerup="endFast($event.pointerId)" @pointercancel="endFast($event.pointerId)" @lostpointercapture="endFast($event.pointerId)" @keydown.space.prevent="fastKeyDown" @keydown.enter.prevent="fastKeyDown" @keyup.space.prevent="endFast($event.key)" @keyup.enter.prevent="endFast($event.key)" @blur="releaseFast" @contextmenu.prevent title="按住快进，松开恢复" aria-label="高速模拟（按住快进）" :aria-pressed="s.clock.speed==='fast'"><LineIcon name="fast-forward"/></button><span class="credits" title="可主动消耗的高速 Tick">{{s.clock.credits.toLocaleString()}} tick</span></div>
  </div></header>
  <div class="canvas-wrap"><FactoryCanvas :key="canvasGeneration" ref="canvas" :snapshot="s" :session="session" :execute="execute" :placing="placing" :hand="hand" :selected="selected" :flashes="flashes" @select="chooseNode" @select-edge="chooseEdge" @placed="consumeHand(1)" @cancel="hand=null" @buffer="buffer" @collect="collect" @tap="tap" @plant="plant"/>
   <DeviceDetails v-if="selectedNode" :node="selectedNode" :snapshot="s" :session="session" :execute="execute" @close="selected=null" @browse="browse"/>
   <aside v-else-if="edge" class="device-details"><div class="details-title"><strong>锡物品管道</strong><button class="icon-button" @click="selectedEdge=null">×</button></div><p>{{label(s.world.nodes[edge.from.node]!.device)}} → {{label(s.world.nodes[edge.to.node]!.device)}}</p><div class="row"><button @click="canvas?.beginReconnect(edge.id);selectedEdge=null">改接</button><button class="danger" @click="execute({type:'disconnect',edge:edge.id});selectedEdge=null">拆线</button></div></aside>
   <div v-if="s.status==='readonly'" class="readonly-banner">只读 · 另一个标签页正在运行</div><ToastStack :entries="notices.entries.value"/>
  </div>
 </section>
 <dialog ref="resetDialog" class="reset-dialog" aria-labelledby="reset-title" aria-describedby="reset-description" @cancel="cancelReset" @close="resetOpen=false">
  <h2 id="reset-title">确认硬重置进度？</h2>
  <p id="reset-description">这将清空当前工厂、物品、任务、高速 Tick 以及本地备份，并重新开始游戏。此操作不可撤销。显示设置将保留。</p>
  <p v-if="resetError" class="reset-error" role="alert">{{resetError}}</p>
  <div class="modal-actions"><button autofocus :disabled="resetting" @click="cancelReset()">取消</button><button class="danger confirm-reset" :disabled="resetting" @click="hardReset">{{resetting?'正在重置…':'确认重置'}}</button></div>
 </dialog>
 <div v-if="hand&&!resetOpen" class="hand-cursor item-line" :style="{left:cursor.x+16+'px',top:cursor.y+18+'px',transform:(cursor.flipX?'translateX(calc(-100% - 32px)) ':'')+(cursor.flipY?'translateY(calc(-100% - 36px))':'')}"><ItemIcon :id="hand.item" :count="hand.count"/></div></div></template>
