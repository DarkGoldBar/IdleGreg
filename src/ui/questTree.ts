import type {Catalog} from '../contracts/content.ts'
import type {QuestView} from '../contracts/queries.ts'
import type {ReadView} from '../contracts/model.ts'
import {label} from '../content/labels.ts'

type View=ReadView<QuestView>
export type QuestTreeNode=
 | {kind:'quest';key:string;title:string;view:View;status:View['status'];pending:boolean}
 | {kind:'group';key:string;title:string;children:QuestTreeNode[];status:View['status'];pending:boolean}
export type QuestTreeRow={node:QuestTreeNode;depth:number;key:string;expanded:boolean;children:QuestTreeRow[]}
type Group=Extract<QuestTreeNode,{kind:'group'}>

export const questNode=(view:View):QuestTreeNode=>({kind:'quest',key:view.id,title:label(view.id),view,status:view.status,pending:view.rewardPending})
const group=(key:string,title:string):Group=>({kind:'group',key,title,children:[],status:'closed',pending:false})
function summarize(node:Group){
 for(const ch of node.children)if(ch.kind==='group')summarize(ch)
 node.status=node.children.length&&node.children.every(ch=>ch.status==='done')?'done':node.children.some(ch=>ch.status!=='closed')?'open':'closed'
 node.pending=node.children.some(ch=>ch.pending)
}

/** JSON order controls presentation, while the dependency graph controls availability. */
export function buildQuestTree(c:Catalog,views:readonly View[]):Group[]{
 const byId=new Map(views.map(v=>[v.id,v]))
 return Object.values(c.eras).filter(e=>!!e).sort((a,b)=>a!.rank-b!.rank).map(era=>{
  const chapter=group(era!.id,label(era!.id)),optional=group(era!.id+'/optional','可选任务')
  const quests=Object.values(c.quests).filter(q=>q?.chapter===era!.id)
  for(const q of quests){
   const v=byId.get(q!.id);if(!v)continue
   if(q!.line==='side'){optional.children.push(questNode(v));continue}
   let parent=chapter
   for(const b of q!.branch??[]){
    const key=parent.key+'/branch:'+encodeURIComponent(b)
    let branch=parent.children.find((n):n is Group=>n.kind==='group'&&n.key===key)
    if(!branch){branch=group(key,b);parent.children.push(branch)}
    parent=branch
   }
   parent.children.push(questNode(v))
  }
  // Optional work never blocks completing an era; its unclaimed rewards still light the era.
  summarize(chapter)
  if(optional.children.length){summarize(optional);chapter.children.push(optional);chapter.pending||=optional.pending}
  return chapter
 })
}
