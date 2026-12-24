<script setup lang="ts">
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import type {Snapshot} from '../contracts/state.ts'
import type {Command} from '../contracts/commands.ts'
import type {TapSurface} from '../contracts/content.ts'
import type {NodeId,EdgeId,Endpoint,ItemId,Point,DeviceId} from '../contracts/model.ts'
import {useCatalog} from './useCatalog.ts'
import {item,label} from '../content/labels.ts'
import MachineRows from './MachineRows.vue'
import LineIcon from './LineIcon.vue'
import deviceColors from '../content/config/device-colors.ts'
import type {Hand} from './hand.ts'
import type {GameSession} from '../contracts/session.ts'
const catalog=useCatalog()
const p=defineProps<{snapshot:Snapshot;session:GameSession;execute:(c:Command)=>boolean;placing:ItemId|null;hand:Hand|null;selected:NodeId|null;flashes:Record<string,number>}>()
const emit=defineEmits<{select:[NodeId|null];placed:[];selectEdge:[EdgeId];browseRecipes:[ItemId];cancel:[];buffer:[NodeId,string,boolean];collect:[NodeId,ItemId,number,boolean];tap:[NodeId,TapSurface];pipeUsed:[ItemId]}>()
const host=ref<HTMLElement|null>(null),temp=ref<{node:NodeId;at:Point}|null>(null),tempView=ref<{x:number;y:number;zoom:number}|null>(null)
const view=computed(()=>tempView.value??p.snapshot.ui.viewport)
const nodes=computed(()=>Object.values(p.snapshot.world.nodes).filter(m=>!!m))
const edges=computed(()=>Object.values(p.snapshot.world.edges).filter(e=>!!e))
const portStart=ref<Endpoint|null>(null),pointer=ref<Point|null>(null)
const activeEdge=ref<EdgeId|null>(null)
watch(()=>p.snapshot.world.nodes,()=>{if(portStart.value&&!p.snapshot.world.nodes[portStart.value.node]||activeEdge.value&&!p.snapshot.world.edges[activeEdge.value]){portStart.value=null;activeEdge.value=null;pointer.value=null}})
const pos=(id:NodeId)=>temp.value?.node===id?temp.value.at:p.snapshot.ui.positions[id]??{x:0,y:0}
const width=(id:NodeId)=>catalog.value.devices[p.snapshot.world.nodes[id]!.device]?.multiblock?327:218
const collapsed=(id:NodeId)=>p.snapshot.ui.panes['node:'+id]?.collapsed??false
function toggleNode(id:NodeId){const key='node:'+id,old=p.snapshot.ui.panes[key]??{collapsed:false,height:0,scroll:0};p.execute({type:'pane',key,state:{...old,collapsed:!old.collapsed}})}
function height(id:NodeId){return host.value?.querySelector<HTMLElement>(`[data-node-id="${id}"]`)?.offsetHeight??(collapsed(id)?34:180)}
function titleColor(d:DeviceId){const colors=deviceColors.tags as Record<string,string>;return catalog.value.devices[d]?.tags?.map(t=>colors[t]).find(Boolean)??deviceColors.defaultColor}
function portY(node:NodeId,portId:string){const d=catalog.value.devices[p.snapshot.world.nodes[node]!.device]!,port=d.ports.find(p=>p.id===portId)!,group=port.group;const r=p.snapshot.world.nodes[node]!.runtime;if(collapsed(node)){const peers=d.ports.filter(p=>p.direction===port.direction);return 17+(peers.indexOf(port)-(peers.length-1)/2)*12}if(r.kind==='furnace')return group==='fuel'?156:group==='out'?189:57;if(r.kind==='hopperPlanter')return 156;if(r.kind==='chest')return 57;const slots=d.slots.filter(s=>s.role!=='output'),tanks=d.tanks??[];const idx=port.medium==='fluid'?slots.length+tanks.findIndex(t=>t.id===group):port.direction==='in'?slots.findIndex(s=>s.group===group):slots.length+tanks.length+Number(['process','boiler','autoOre'].includes(r.kind));return 57+Math.max(0,idx)*33}
const point=(evt:PointerEvent|WheelEvent):Point=>{const r=host.value!.getBoundingClientRect();return{x:(evt.clientX-r.left-view.value.x)/view.value.zoom,y:(evt.clientY-r.top-view.value.y)/view.value.zoom}}
function portPos(e:Endpoint){const m=p.snapshot.world.nodes[e.node]!,d=catalog.value.devices[m.device]!,q=d.ports.find(x=>x.id===e.port),v=pos(e.node);return{x:v.x+(q?.direction==='out'?width(e.node):0),y:v.y+portY(e.node,e.port)}}
function line(a:Point,b:Point){const d=Math.max(45,Math.abs(b.x-a.x)*.48);return `M ${a.x} ${a.y} C ${a.x+d} ${a.y}, ${b.x-d} ${b.y}, ${b.x} ${b.y}`}
function finishPort(node:NodeId,port:string){if(!portStart.value)return;const from=portStart.value;const source=p.snapshot.world.nodes[from.node];if(!source)return;const medium=catalog.value.devices[source.device]!.ports.find(q=>q.id===from.port)?.medium;const held=p.hand?catalog.value.items[p.hand.item]:null;const old=activeEdge.value?p.snapshot.world.edges[activeEdge.value]:null;const material=held?.kind==='pipe'&&held.medium===medium?held.id:old?.material??(medium==='fluid'?item('bronze_fluid_pipe'):(p.snapshot.world.bag.counts[item('tin_pipe')]??0)>0?item('tin_pipe'):item('nickel_pipe'));const l={from,to:{node,port},material};const ok=p.execute(activeEdge.value?{type:'reconnect',edge:activeEdge.value,...l}:{type:'connect',...l});if(ok){if(held?.id===material&&old?.material!==material)emit('pipeUsed',material);portStart.value=null;pointer.value=null;activeEdge.value=null}}
let cleanup:()=>void=()=>{}
function track(move:(ev:PointerEvent)=>void,up:(ev:PointerEvent)=>void){cleanup();const finish=(ev:PointerEvent)=>{cleanup();if(ev.type==='pointercancel'){temp.value=null;tempView.value=null;portStart.value=null;activeEdge.value=null;return}up(ev)};window.addEventListener('pointermove',move);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);cleanup=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish)}}
onBeforeUnmount(()=>cleanup())
function outputStart(ev:PointerEvent,node:NodeId,port:string){if(ev.button!==0)return;ev.stopPropagation();portStart.value={node,port};pointer.value=point(ev);track(e=>{pointer.value=point(e)},e=>{const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-input-port]');if(target&&target.dataset.node&&target.dataset.inputPort)finishPort(target.dataset.node as NodeId,target.dataset.inputPort)})}
function moveNode(ev:PointerEvent,node:NodeId){if(ev.button!==0)return;ev.stopPropagation();const begin=point(ev),origin={...pos(node)};let moved=false;track(e=>{const q=point(e);if(Math.abs(q.x-begin.x)+Math.abs(q.y-begin.y)>3)moved=true;if(moved)temp.value={node,at:{x:origin.x+q.x-begin.x,y:origin.y+q.y-begin.y}}},()=>{if(moved&&temp.value)p.execute({type:'move',node,at:temp.value.at});else emit('select',node);temp.value=null})}
function dismantle(node:NodeId){const edge=activeEdge.value?p.snapshot.world.edges[activeEdge.value]:null;if(!p.execute({type:'dismantle',node}))return;if(portStart.value?.node===node||edge?.from.node===node||edge?.to.node===node){portStart.value=null;activeEdge.value=null;pointer.value=null}emit('select',null)}
function background(ev:PointerEvent){if(ev.target!==host.value&&!(ev.target as HTMLElement).classList.contains('canvas-world')&&!(ev.target as HTMLElement).classList.contains('edge-layer'))return
 if(p.placing&&ev.button===0){const q=point(ev);if(p.execute({type:'place',item:p.placing,at:{x:Math.round(q.x/10)*10,y:Math.round(q.y/10)*10}}))emit('placed');return}
 if(portStart.value){portStart.value=null;activeEdge.value=null;return}emit('select',null)
 if(ev.button!==0&&ev.button!==1)return;const start={x:ev.clientX,y:ev.clientY},old={...view.value};track(e=>{tempView.value={...old,x:old.x+e.clientX-start.x,y:old.y+e.clientY-start.y}},()=>{if(tempView.value)p.execute({type:'view',viewport:tempView.value});tempView.value=null})
}
function zoom(ev:WheelEvent){ev.preventDefault();const r=host.value!.getBoundingClientRect(),v=view.value,k=Math.max(.35,Math.min(1.8,v.zoom*Math.exp(-ev.deltaY*.0015))),x=ev.clientX-r.left,y=ev.clientY-r.top;p.execute({type:'view',viewport:{zoom:k,x:x-(x-v.x)*k/v.zoom,y:y-(y-v.y)*k/v.zoom}})}
function fit(){const rect=host.value!.getBoundingClientRect(),all=nodes.value.map(m=>pos(m!.id));if(!all.length)return;const minX=Math.min(...all.map(v=>v.x)),minY=Math.min(...all.map(v=>v.y)),maxX=Math.max(...nodes.value.map(m=>pos(m!.id).x+width(m!.id))),maxY=Math.max(...nodes.value.map(m=>pos(m!.id).y+height(m!.id)));const z=Math.max(.35,Math.min(1,(rect.width-82)/(maxX-minX),(rect.height-82)/(maxY-minY)));p.execute({type:'view',viewport:{zoom:z,x:40-minX*z,y:40-minY*z}})}
function state(id:NodeId){const q=p.session.queries.machine(id);return q.ok?q.value:null}
function beginReconnect(edge:EdgeId){const e=p.snapshot.world.edges[edge];if(e){portStart.value={...e.from};activeEdge.value=edge;pointer.value=portPos(e.to)}}
function locate(id:NodeId){const rect=host.value!.getBoundingClientRect(),v=pos(id),zoom=view.value.zoom;p.execute({type:'view',viewport:{zoom,x:rect.width/2-(v.x+width(id)/2)*zoom,y:rect.height/2-(v.y+height(id)/2)*zoom}});emit('select',id)}
defineExpose({fit,beginReconnect,locate})
</script>
<template><div ref="host" class="factory-canvas" :class="{placing:placing,connecting:portStart}" @pointerdown="background" @pointermove="portStart&&(pointer=point($event))" @wheel="zoom" @contextmenu.prevent @keydown.esc="portStart=null;emit('cancel')" tabindex="0" :style="{'--grid-size':(24*view.zoom)+'px','--grid-x':view.x+'px','--grid-y':view.y+'px'}">
 <div class="canvas-world" :style="{transform:'translate('+view.x+'px,'+view.y+'px) scale('+view.zoom+')'}">
  <svg class="edge-layer" width="1" height="1" overflow="visible"><g v-for="edge in edges" :key="edge!.id"><path :d="line(portPos(edge!.from),portPos(edge!.to))" class="edge-hit" @pointerdown.stop @click.stop="emit('selectEdge',edge!.id)"/><path :d="line(portPos(edge!.from),portPos(edge!.to))" class="edge-visible" :class="{fluid:edge!.material==='item:bronze_fluid_pipe'}"/><circle v-if="snapshot.ui.prefs.motion&&flashes[edge!.id]&&snapshot.world.tick-flashes[edge!.id]<3" :key="flashes[edge!.id]" r="4" fill="#b3caaf"><animateMotion dur=".34s" fill="freeze" :path="line(portPos(edge!.from),portPos(edge!.to))"/></circle></g><path v-if="portStart&&pointer&&snapshot.world.nodes[portStart.node]" :d="line(portPos(portStart),pointer)" class="edge-preview"/></svg>
  <section v-for="m in nodes" :key="m!.id" :data-node-id="m!.id" class="device-node" :class="{selected:selected===m!.id,collapsed:collapsed(m!.id)}" :style="{left:pos(m!.id).x+'px',top:pos(m!.id).y+'px',width:width(m!.id)+'px','--node-title':titleColor(m!.device)}" @pointerdown.stop @contextmenu.prevent.stop="emit('select',m!.id)">
   <header @pointerdown="moveNode($event,m!.id)" :title="label(m!.device)+' · 拖动移动'">
    <span class="node-dot" :class="{live:state(m!.id)?.burning}"></span>
    <span class="node-title">{{label(m!.device)}}</span>
    <div class="node-controls" @pointerdown.stop>
     <button :title="collapsed(m!.id)?'展开节点':'折叠节点'" :aria-label="(collapsed(m!.id)?'展开 ':'折叠 ')+label(m!.device)" :aria-expanded="!collapsed(m!.id)" @click.stop="toggleNode(m!.id)"><LineIcon name="minus"/></button>
     <button title="查看装置配方" :aria-label="'查看 '+label(m!.device)+' 的处理配方'" @click.stop="emit('browseRecipes',catalog.devices[m!.device]!.item)"><LineIcon name="recipe-grid"/></button>
     <button class="node-remove" :disabled="snapshot.status==='readonly'" :title="'拆除 '+label(m!.device)+' 并返还物品'" :aria-label="'拆除 '+label(m!.device)" @click.stop="dismantle(m!.id)"><LineIcon name="close"/></button>
    </div>
   </header>
   <MachineRows v-if="!collapsed(m!.id)" :node="m!" :plain="snapshot.ui.prefs.textOnly" :hand="hand" @buffer="(node,slot,half)=>emit('buffer',node,slot,half)" @collect="(node,id,count,half)=>emit('collect',node,id,count,half)" @tap="(node,surface)=>emit('tap',node,surface)" @drain="(node,tank)=>execute({type:'drain',node,tank})"/>
   <template v-for="port in catalog.devices[m!.device]!.ports" :key="port.id"><button v-if="port.direction==='in'" class="port input" :class="{fluid:port.medium==='fluid'}" :style="{top:portY(m!.id,port.id)+'px'}" :data-input-port="port.id" :data-node="m!.id" :title="port.medium==='fluid'?port.group+' · 流体入口':port.group==='fuel'?'燃料入口':'物品入口'" @pointerdown.stop @click.stop="finishPort(m!.id,port.id)"></button><button v-else class="port output" :class="{fluid:port.medium==='fluid'}" :style="{top:portY(m!.id,port.id)+'px'}" :title="port.medium==='fluid'?port.group+' · 流体输出（拖动连线）':'物品输出（拖动连线）'" @pointerdown="outputStart($event,m!.id,port.id)"></button></template>
  </section>
 </div>
 <div v-if="placing||portStart" class="placement-info">{{placing?'放置 '+label(placing)+' · 点击空白处':'选择目标输入端口 · 每条线占用一根对应管道'}} <button @click.stop="portStart=null;activeEdge=null;emit('cancel')">取消</button></div>
 </div></template>
