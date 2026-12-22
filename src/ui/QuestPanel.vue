<script setup lang="ts">
import {computed} from 'vue'
import {catalog} from '../content/compile.ts'
import {label} from '../content/catalog.ts'
import type {Snapshot} from '../contracts/state.ts'
import type {Command} from '../contracts/commands.ts'
import type {ItemId,TagId,ReadView} from '../contracts/model.ts'
import type {QuestView} from '../contracts/queries.ts'
import {buildQuestTree,questNode,type QuestTreeNode} from './questTree.ts'
import ItemIcon from './ItemIcon.vue'
import LineIcon from './LineIcon.vue'

const p=defineProps<{snapshot:Snapshot;views:readonly ReadView<QuestView>[];execute:(command:Command)=>boolean}>()
const emit=defineEmits<{browse:[ItemId,'source'|'uses'];browseTag:[TagId]}>()
const readonly=computed(()=>p.snapshot.status==='readonly')
const tree=computed(()=>buildQuestTree(catalog,p.views))
const pinned=computed(()=>p.snapshot.ui.tracked.flatMap(id=>{const v=p.views.find(q=>q.id===id&&(q.status!=='done'||q.rewardPending));return v?[questNode(v)]:[]}))
const panes=computed(()=>[{key:'pinned',title:'置顶任务',nodes:pinned.value},{key:'chapters',title:'章节',nodes:tree.value}])
type Row={node:QuestTreeNode;depth:number;key:string;expanded:boolean}
function collapsed(key:string,fallback=false){return p.snapshot.ui.panes[key]?.collapsed??fallback}
function toggle(key:string,fallback=false){const old=p.snapshot.ui.panes[key]??{collapsed:fallback,height:180,scroll:0};p.execute({type:'pane',key,state:{...old,collapsed:!old.collapsed}})}
// Keep a chapter open if the player has explicitly expanded a child. In particular,
// claiming its last reward must not close the details the player is looking at.
function expandedChild(pane:string,node:QuestTreeNode):boolean{
 return node.kind==='group'&&node.children.some(child=>{
  const saved=p.snapshot.ui.panes['tasks:'+pane+':'+child.key]
  return saved?!saved.collapsed:expandedChild(pane,child)
 })
}
const defaultCollapsed=(pane:string,node:QuestTreeNode)=>pane==='pinned'?false:node.kind==='quest'||node.key.endsWith('/optional')||node.status!=='open'&&!node.pending&&!expandedChild(pane,node)
function rows(pane:string,nodes:QuestTreeNode[],depth=0):Row[]{
 return nodes.flatMap(node=>{
  const key='tasks:'+pane+':'+node.key,expanded=!collapsed(key,defaultCollapsed(pane,node))
  const row:Row={node,depth,key,expanded}
  return node.kind==='group'&&expanded?[row,...rows(pane,node.children,depth+1)]:[row]
 })
}
const statusText={open:'进行中',done:'已完成',closed:'未完成前置任务'}
</script>
<template>
 <div class="side-content tasks">
  <template v-for="pane in panes" :key="pane.key">
   <button class="pane-heading task-pane-heading" :aria-expanded="!collapsed('tasks:'+pane.key)" @click="toggle('tasks:'+pane.key)"><span class="task-pane-title"><LineIcon :name="collapsed('tasks:'+pane.key)?'chevron-right':'chevron-down'"/>{{pane.title}}</span></button>
   <div v-if="!collapsed('tasks:'+pane.key)" class="task-tree">
    <div v-if="!pane.nodes.length" class="task-empty">无置顶任务</div>
    <template v-for="row in rows(pane.key,pane.nodes)" :key="row.key">
     <div class="task-tree-row" :class="[row.node.status,row.node.kind,{expanded:row.expanded,optional:row.node.key.endsWith('/optional')}]" :style="{'--depth':row.depth}">
      <button class="task-tree-title" :aria-expanded="row.expanded" :title="row.node.title" @click="toggle(row.key,defaultCollapsed(pane.key,row.node))"><LineIcon v-if="row.node.kind==='group'" :name="row.expanded?'chevron-down':'chevron-right'"/><span>{{row.node.title}}</span></button>
      <span class="task-row-actions">
       <i v-if="row.node.pending" class="task-reward-dot" title="有未领取的奖励" aria-label="有未领取的奖励"></i>
       <span class="task-state" :title="statusText[row.node.status]" :aria-label="statusText[row.node.status]"><LineIcon :name="row.node.status==='done'?'check':row.node.status==='open'?'circle':'lock'"/></span>
       <button v-if="row.node.kind==='quest'&&(row.node.status!=='done'||row.node.pending)" class="task-pin" :class="{active:row.node.view.tracked}" :disabled="readonly" :title="row.node.view.tracked?'取消置顶':'置顶任务'" :aria-label="row.node.view.tracked?'取消置顶':'置顶任务'" :aria-pressed="row.node.view.tracked" @click="execute({type:'track',quest:row.node.view.id,enabled:!row.node.view.tracked})"><LineIcon :name="row.node.view.tracked?'pin-filled':'pin'"/></button>
       <span v-else class="task-pin-space"></span>
      </span>
     </div>
     <div v-if="row.node.kind==='quest'" class="task-detail-collapse" :class="{expanded:row.expanded}" :inert="!row.expanded" :aria-hidden="!row.expanded"><div class="task-detail-clip"><div class="task-detail">
      <div class="task-detail-status" :class="row.node.status"><LineIcon :name="row.node.status==='done'?'check':row.node.status==='open'?'circle':'lock'"/>{{statusText[row.node.status]}}</div>
      <p>{{label(catalog.quests[row.node.view.id]!.textKey)}}</p>
      <div class="task-detail-section">
       <div class="task-section-label">完成所需物品</div>
       <button v-if="!catalog.quests[row.node.view.id]!.needs.length" class="task-complete" :disabled="readonly||row.node.status!=='open'" @click="execute({type:'completeQuest',quest:row.node.view.id})">{{row.node.status==='done'?'已完成':'点击完成任务'}}</button>
       <template v-for="(need,i) in catalog.quests[row.node.view.id]!.needs" :key="i">
        <button v-if="need.match.tag" class="item-line task-need" @click="emit('browseTag',need.match.tag)"><span class="item-symbol task-tag-symbol">#</span><span class="item-text">任意{{label(need.match.tag)}}</span><span :class="row.node.view.requirements[i]?.met?'green':'muted'">{{row.node.view.requirements[i]?.met?'✓ '+need.count:row.node.view.requirements[i]?.held+' / '+need.count}}</span></button>
        <button v-else-if="need.match.item" class="item-line task-need" @click="emit('browse',need.match.item,'source')" @contextmenu.prevent="emit('browse',need.match.item,'uses')"><ItemIcon :id="need.match.item"/><span :class="row.node.view.requirements[i]?.met?'green':'muted'">{{row.node.view.requirements[i]?.met?'✓ '+need.count:row.node.view.requirements[i]?.held+' / '+need.count}}</span></button>
       </template>
      </div>
      <div v-if="catalog.quests[row.node.view.id]!.rewards.length" class="task-detail-section">
       <div class="task-section-label">任务奖励</div>
       <button class="task-reward-block" :class="{pending:row.node.pending}" :disabled="readonly||!row.node.pending" :title="row.node.pending?'点击领取全部奖励':row.node.view.rewardClaimed?'奖励已领取':'完成任务后领取'" @click="execute({type:'claimQuest',quest:row.node.view.id})">
        <span v-for="(reward,i) in catalog.quests[row.node.view.id]!.rewards" :key="i" class="item-line"><ItemIcon :id="reward.item" :count="reward.count"/></span>
        <span class="task-claim-status">{{row.node.view.rewardClaimed?'已领取':row.node.pending?'点击领取全部':'完成后领取'}}</span>
       </button>
      </div>
     </div></div></div>
    </template>
   </div>
  </template>
 </div>
</template>
