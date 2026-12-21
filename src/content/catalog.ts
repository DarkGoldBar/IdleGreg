import recipeConfig from './config/recipes.json' with {type:'json'}
import questConfig from './config/quests.json' with {type:'json'}
import type {ItemId,DeviceId,RecipeId,QuestId,EraId,TagId,Match,Stack} from '../contracts/model.ts'
import type {Catalog,ContentSource,ItemDef,DeviceDef,RecipeDef,QuestDef,SlotDef,PortDef,Handler,CropDef} from '../contracts/content.ts'
export const item=(s:string)=>('item:'+s) as ItemId
export const device=(s:string)=>('device:'+s) as DeviceId
export const recipe=(s:string)=>('recipe:'+s) as RecipeId
export const quest=(s:string)=>('quest:'+s) as QuestId
export const era=(s:string)=>('era:'+s) as EraId
export const tag=(s:string)=>('tag:'+s) as TagId
export const stack=(s:string,count=1):Stack=>({item:item(s),count})
const source={origin:'idlegreg' as const,ref:'docs/IdleGreg-Plan-v1.0.md',reason:'M1 curated rules and initial balance'}
const items:ItemDef[]=[]
export const names:Record<string,string>={}
function add(s:string,name:string,kind:Omit<ItemDef,'id'|'nameKey'|'iconKey'|'source'>={} as never){items.push({id:item(s),nameKey:s,iconKey:s,source,...(kind.kind?kind:{kind:'resource'})} as ItemDef);names[item(s)]=name}
const resources: [string,string,number?][]=[
 ['cobble','圆石'],['stone','石头'],['gravel','砂砾'],['sand','沙子'],['dust','尘土'],['clay','黏土块'],['clay_ball','黏土球'],['brick','红砖'],['dirt','泥土'],['log','橡胶原木',300],['plank','木板',300],['stick','木棍',100],['leaf','橡胶树叶'],['sapling','橡胶树苗'],['resin','黏性树脂'],['raw_coal','粗煤'],['coal','煤炭',1600],['charcoal','木炭',1600],['raw_copper','粗铜'],['raw_tin','粗锡'],['raw_iron','粗铁'],['raw_lead','粗铅'],['raw_nickel','粗镍'],['copper','铜锭'],['tin','锡锭'],['iron','铁锭'],['lead','铅锭'],['nickel','镍锭'],['copper_dust','铜粉'],['tin_dust','锡粉'],['bronze_dust','青铜粉'],['bronze','青铜锭'],['flint','燧石'],['tin_plate','锡板'],['iron_plate','铁板'],['bucket','桶'],['water_bucket','水桶'],['lava_bucket','熔岩桶',20000],['hopper','漏斗']]
for(const [s,n,fuelMc] of resources)add(s,n,{kind:'resource',...(fuelMc?{fuelMc}:{})} as ItemDef)
for(const [s,n,maxDurability] of [['stone_hammer','石制粉碎锤',131],['mortar','石研钵',96],['saw','铁锯',256],['smith_hammer','铁锻造锤',256],['wrench','铁扳手',256]] as const)add(s,n,{kind:'tool',maxDurability} as ItemDef)
add('tin_pipe','锡物品管道',{kind:'pipe',medium:'item',unitsPerTick:1} as ItemDef)
const devices:DeviceDef[]=[]
const slot=(id:string,group:string,role:SlotDef['role'],capacity=64,accepts?:Match[]):SlotDef=>({id,group,role,capacity,...(accepts?{accepts}:{})})
const port=(id:string,direction:PortDef['direction'],group:string):PortDef=>({id,direction,group,medium:'item'})
function dev(s:string,n:string,handler:Handler,slots:SlotDef[]=[],ports:PortDef[]=[],generator?:DeviceDef['generator']){add(s,n,{kind:'device',device:device(s)} as ItemDef);devices.push({id:device(s),item:item(s),handler,slots,ports,source,...(generator?{generator}:{})});names[device(s)]=n}
dev('cobble_gen','原始刷石机','cobble',[slot('out.0','out','output')],[],{everyMc:20,output:stack('cobble')})
dev('planter','盆栽','planter')
dev('random_ore','随机矿石生成器','randomOre')
dev('sample_ore','样本矿石生成器','sampleOre',[slot('sample.0','sample','sample',1)])
dev('furnace','熔炉','furnace',[slot('in.0','in','input'),slot('fuel.0','fuel','fuel'),slot('out.0','out','output')],[port('in','in','in'),port('fuel','in','fuel'),port('out','out','out')])
dev('chest','箱子','chest',Array.from({length:9},(_,i)=>slot('store.'+i,'store','storage')),[port('in','in','store'),port('out','out','store')])
dev('hopper_planter','漏斗盆栽','hopperPlanter',Array.from({length:5},(_,i)=>slot('out.'+i,'out','output')),[port('out','out','out')])
const recipes=recipeConfig as RecipeDef[]
const ores=['coal','copper','tin','iron','lead','nickel'].map(s=>{add('ore_'+s,names[item('raw_'+s)]+'矿石');return {raw:item('raw_'+s),ore:item('ore_'+s),weight:1}})
const crop:CropDef={id:'crop:rubber',seed:item('sapling'),soil:{tag:tag('soil')},growthMc:2400,drops:[{item:item('log'),min:2,max:4,chanceBps:10000},{item:item('leaf'),min:0,max:2,chanceBps:10000},{item:item('resin'),min:1,max:1,chanceBps:6500},{item:item('sapling'),min:1,max:1,chanceBps:2500}],source}
const quests:QuestDef[]=questConfig.map(({title,text,...q})=>{names[q.titleKey]=title;names[q.textKey]=text;return q as QuestDef})
const startDefs=[['cobble_gen',80,90],['planter',310,90],['random_ore',80,270],['sample_ore',310,270]] as const
export const content:ContentSource={version:'m1.1',items,tags:{[tag('logs')]:[item('log')],[tag('planks')]:[item('plank')],[tag('leaves')]:[item('leaf')],[tag('soil')]:[item('dirt')]},devices,recipes,crops:[crop],ores,quests,eras:[{id:era('primitive'),rank:0},{id:era('bronze'),rank:1,marker:item('bronze')}],start:{era:era('primitive'),nodes:startDefs.map(([d,x,y],i)=>({id:`n:${i+1}`,device:device(d),position:{x,y},...(d==='planter'?{planted:{crop:crop.id,soil:item('dirt'),mature:true}}:{})}))}}
export const label=(id:string)=>names[id]??id.split(':').at(-1)??id
