# IdleGreg 细化接口规范 v1.0

对应 `IdleGreg-Plan-v1.0.md` 与 `IdleGreg-Architecture-v1.0.md` · 2026-12-20 · M0 至 M1

本文定义前端单机游戏的进程内接口。所有业务修改经 `GameSession.dispatch`，读取经 `snapshot`、`queries` 和 `subscribe`。存储及文件操作异步执行。无 HTTP、账号或云端接口。

每个 TypeScript 代码块第一行给出目标路径。第 1 至 7 节可分别作为七个纯类型文件，末尾示例是编译期调用检查。类型约束负责代码内部一致性，外部 JSON 仍须运行时解析与校验。

## 1. 基础模型 · model.ts

~~~ts
// src/contracts/model.ts
export type ItemId = `item:${string}`
export type TagId = `tag:${string}`
export type DeviceId = `device:${string}`
export type RecipeId = `recipe:${string}`
export type QuestId = `quest:${string}`
export type EraId = `era:${string}`
export type CropId = `crop:${string}`
export type NodeId = `n:${number}`
export type EdgeId = `e:${number}`
export type ToolId = `t:${number}`
export type PortId = string
export type SlotId = string
export type Dict<K extends string,V> = Partial<Record<K,V>>
export type ReadView<T> = T extends object
  ? { readonly [K in keyof T]: ReadView<T[K]> } : T

export interface Stack { item: ItemId; count: number }
export interface Tool { id: ToolId; item: ItemId; durability: number }
export type Cargo = { kind: 'stack'; stack: Stack } | { kind: 'tool'; tool: Tool }
export type Match = { item: ItemId; tag?: never } | { tag: TagId; item?: never }
export interface Need { match: Match; count: number }
export interface ToolUse { match: Match; wear: number }
export interface SlotRef { node: NodeId; slot: SlotId }
export interface Endpoint { node: NodeId; port: PortId }
export interface Point { x: number; y: number }
export interface Viewport extends Point { zoom: number }
export type Medium = 'item' | 'fluid' | 'power'
export type Speed = 'normal' | 'fast' | 'paused'
export interface Source { origin: 'pack' | 'idlegreg'; ref: string; reason?: string }
~~~

- ID 是稳定标识。运行时节点、边、工具使用存档内持久化的递增序号，排序比较数字后缀，删除后不重用。内容 ID 的冒号后可保留源命名空间，如 `item:minecraft:cobblestone`。显示名称只在翻译表中解析。
- `Stack.count` 为正安全整数，0 表示删除键或清空槽。工具按实例保存，不堆叠。物品槽的空值是 `null`，字典未命中是 `undefined`。背包无限容量仍需拒绝整数溢出。
- 数量、耐久、权重、缓存、时间和序号在边界校验。世界坐标为有限数，缩放比大于 0。逻辑时间使用整数，带 `Ms` 的字段为毫秒，带 `Mc` 的字段为 MC tick。`ReadView` 只约束调用方，运行时不得暴露可写内核引用。

## 2. 内容定义与索引 · content.ts

~~~ts
// src/contracts/content.ts
import type { ItemId, TagId, DeviceId, RecipeId, QuestId, EraId, CropId, NodeId,
  PortId, SlotId, Dict, Stack, Match, Need, ToolUse, Point, Medium, Source,
  ReadView } from './model'

export type ItemKind =
  | { kind: 'resource' }
  | { kind: 'tool'; maxDurability: number }
  | { kind: 'device'; device: DeviceId }
  | { kind: 'pipe'; medium: Medium; unitsPerTick: number }
export type ItemDef = ItemKind & {
  id: ItemId; nameKey: string; iconKey: string; fuelMc?: number; source: Source
}
export interface Drop {
  item: ItemId; min: number; max: number; chanceBps: number
}
export interface CropDef {
  id: CropId; seed: ItemId; soil: Match; growthMc: number; drops: Drop[]; source: Source
}
export interface OreDef { raw: ItemId; ore: ItemId; weight: number }
export interface SlotDef {
  id: SlotId; group: string; role: 'input' | 'output' | 'fuel' | 'storage' | 'sample'
  capacity: number; accepts?: Match[]
}
export interface PortDef {
  id: PortId; direction: 'in' | 'out'; medium: Medium; group: string
}
export type Handler = 'cobble' | 'planter' | 'hopperPlanter' | 'randomOre'
  | 'sampleOre' | 'waterTap' | 'lavaTap' | 'furnace' | 'chest'
export interface DeviceDef {
  id: DeviceId; item: ItemId; handler: Handler; slots: SlotDef[]; ports: PortDef[]
  generator?: { everyMc: number; output: Stack }; source: Source
}
export type Process =
  | { kind: 'hand'; tools: ToolUse[] }
  | { kind: 'furnace'; device: DeviceId; durationMc: number }
  | { kind: 'tap'; device: DeviceId }
export type RecipeDef = Process & {
  id: RecipeId; era: EraId; inputs: Need[]; outputs: Stack[]; source: Source
}
export interface QuestDef {
  id: QuestId; titleKey: string; textKey: string; chapter: string
  line: 'main' | 'side'; after: QuestId[]; needs: Need[]; unlock?: EraId
}
export interface EraDef { id: EraId; rank: number; marker?: ItemId }
export interface StartNode {
  id: NodeId; device: DeviceId; position: Point; planted?: { crop: CropId; soil: ItemId; mature: boolean }
}
export interface ContentSource {
  version: string; items: ItemDef[]; tags: Dict<TagId, ItemId[]>; devices: DeviceDef[]
  recipes: RecipeDef[]; crops: CropDef[]; ores: OreDef[]; quests: QuestDef[]
  eras: EraDef[]; start: { era: EraId; nodes: StartNode[] }
}
export type Catalog = ReadView<{
  version: string; items: Dict<ItemId,ItemDef>; devices: Dict<DeviceId,DeviceDef>
  recipes: Dict<RecipeId,RecipeDef>; tags: Dict<TagId,ItemId[]>
  quests: Dict<QuestId,QuestDef>; eras: Dict<EraId,EraDef>
  crops: Dict<CropId,CropDef>; ores: OreDef[]; start: ContentSource['start']
  producers: Dict<ItemId,RecipeId[]>; consumers: Dict<ItemId,RecipeId[]>
  byDevice: Dict<DeviceId,RecipeId[]>; dependents: Dict<QuestId,QuestId[]>
}>
export interface ContentIssue { path: string; rule: string; message: string }
export type CompileContent = (src: ContentSource) =>
  { ok: true; catalog: Catalog } | { ok: false; issues: ContentIssue[] }
~~~

### 2.1 加载约束

| 对象 | 约束 | 失败行为 |
| --- | --- | --- |
| 物品与标签 | 引用存在，标签非空、成员去重，设备物品反向指向同一模板 | 返回定位到数组项和字段的 `ContentIssue` |
| 配方 | 每个结果为正数。工具消耗只允许手工配方。M1 熔炉只接收一种进料，避免同输入同设备出现多个未指定优先级的结果 | 拒绝含义不明确的配方，不依赖数组顺序选中 |
| 掉落 | `chanceBps` 为 0–10000 整数，10000 表示必定，数量为闭区间。每项独立判定，零产量不建堆叠 | 空矿池、无效范围或普通开局树不能保证 2–4 原木时失败 |
| 装置 | 端口、槽 ID 在模板内唯一，端口组必须有可用槽。`ports.length` 为 0 即不可接线。刷石机有生成周期但无端口 | 初始六台的类型、端口、初始成熟状态和 64 缓存逐项验证 |
| 任务与时代 | 所有前置均须完成，依赖图无环。除初始时代外，每时代只有一个主线入口，需求包含标志物，其前置链在旧时代可达 | 检查可达性时包括采集来源、燃料、工具和设备本身；支线不得成为首块青铜的硬前置 |
| 检索 | 编译时展开标签建立用途索引。读取来源、用途、搜索与配方详情时统一按已解锁时代过滤 | 缺料仍显示，锁定配方不经反查泄露 |

`source.ref` 使用本地相对路径或项目规则编号。`origin: 'idlegreg'` 的改动需给出 `reason`。例如，熔炉按项目规则使用 8 个圆石，不能被整合包中带燧石的原配方覆盖。

### 2.2 关键模板的稳定槽位与端口

| 模板处理器 | 槽位及组 | 允许接线的端口 |
| --- | --- | --- |
| `cobble` | `out.0`，容量 64 | 无 |
| `randomOre`、`waterTap`、`lavaTap` | 手动结果直接入包，无自动槽 | 无 |
| `sampleOre` | `sample.0`，限 1 份合法粗矿 | 无 |
| `planter` | 生长状态保存待收获批次 | 无 |
| `hopperPlanter` | `out.0` 至 `out.4` 共用 out 组 | `out`，物品输出 |
| `furnace` | `in.0`、`fuel.0`、`out.0` 各一组 | `in`、`fuel` 输入，`out` 输出 |
| `chest` | `store.0` 起，全部归 store 组 | `in` 与 `out` 共用 store 组 |

同一槽组可供多个端口访问。槽位数量与库存上限独立配置。`accepts` 未指定时仍需通过处理器校验，例如燃料槽必须关联正热值，样本槽必须在粗矿白名单内。

## 3. 运行状态与存档载荷 · state.ts

~~~ts
// src/contracts/state.ts
import type { ItemId, RecipeId, DeviceId, QuestId, EraId, CropId, ToolId, NodeId,
  EdgeId, SlotId, Dict, Stack, Tool, Endpoint, Point, Viewport, Speed, ReadView } from './model'

export interface Inventory { counts: Dict<ItemId,number>; tools: Dict<ToolId,Tool> }
export interface Batch {
  recipe: RecipeId; locked: Stack[]; products: Stack[]
  remainingMc: number; phase: 'working' | 'blocked'
}
export type Runtime =
  | { kind: 'cobble'; elapsedMc: number }
  | { kind: 'planter' | 'hopperPlanter'; crop: CropId | null; soil: ItemId | null; elapsedMc: number;
      harvest: Stack[] | null }
  | { kind: 'furnace'; fuelMc: number; batch: Batch | null; carryMc: number }
  | { kind: 'sampleOre' | 'randomOre' | 'waterTap' | 'lavaTap' | 'chest' }
export interface Machine {
  id: NodeId; device: DeviceId; slots: Dict<SlotId,Stack | null>; runtime: Runtime
}
export interface Pipe {
  id: EdgeId; from: Endpoint; to: Endpoint; material: ItemId
}
export interface Rotation {
  lastEdge: Dict<string,EdgeId>; lastSlot: Dict<string,SlotId>
  lastSender: Dict<string,EdgeId>
}
export interface Progress {
  done: QuestId[]; met: Dict<QuestId,number[]>; eras: EraId[]
}
export interface World {
  tick: number; randomState: number; next: { node: number; edge: number; tool: number }
  bag: Inventory; nodes: Dict<NodeId,Machine>; edges: Dict<EdgeId,Pipe>
  rotation: Rotation; progress: Progress
}
export type Directory = 'tasks' | 'inventory' | 'recipes' | 'settings'
export interface Workspace {
  positions: Dict<NodeId,Point>; viewport: Viewport
  active: Directory; sidebar: { open: boolean; width: number }
  panes: Dict<string,{ collapsed: boolean; height: number; scroll: number }>
  pins: ItemId[]; tracked: QuestId[]; prefs: { textOnly: boolean; motion: boolean }
}
export interface ClockState {
  speed: Speed; credits: number; fractionMs: number; offlineRemainderMs: number
}
export interface Payload { world: World; ui: Workspace; clock: ClockState }
export type SessionStatus = 'ready' | 'readonly' | 'saving' | 'recovering' | 'closed'
export type Snapshot = ReadView<Payload & { revision: number; status: SessionStatus }>
~~~

- `World` 不含坐标。新建、放置、拆机和恢复时，节点集合与 `ui.positions` 必须相符。布局改变不得影响随机数、轮询次序或耗料。
- `met[questId]` 保存已满足的需求下标，按定义顺序稳定。`done` 和 `eras` 为去重集合的数组表示。若内容版本重排需求，迁移需显式转换下标。索引、查询缓存、动画和长按状态不序列化。
- `rotation` 的输出键为 `nodeId/portId`，目标仲裁键为 `nodeId/group`。组名和端口 ID 不含斜杠。游标保存最后成功项，下次从其后开始。删除连接后移除相关失效值。
- `harvest === null` 表示尚未成熟。成熟时一次性抽取并锁定掉落。手动收取或漏斗盆栽成功提交到五个槽后才开始下一轮。满槽等待期间不重抽。`crop` 和 `soil` 同时存在或同时为 null，分别记录种植物和实际投入的土壤，样本真值只存 `sample.0`。
- `locked` 已从进料槽移出。`remainingMc === 0` 且无法完整出槽时为 `blocked`，不继续烧燃料。工作中拆机退原料，已完工堵塞退产物，两者不能同时发放。已点燃燃料不还原成物品。
- 每个逻辑 tick 有 4 个 MC tick 的推进量。`carryMc` 仅保留同一连续生产周期内的余量，缺料、堵塞或等待期间不能积累未来加工时间。工具不能通过物品堆叠改变耐久或复制，M1 机器槽仅处理可堆叠物。

## 4. 命令、结果与事件 · commands.ts

~~~ts
// src/contracts/commands.ts
import type { ItemId, RecipeId, CropId, ToolId, NodeId, EdgeId, SlotRef,
  Endpoint, Point, Viewport, Speed, QuestId, EraId, Stack, Cargo, Dict, ReadView } from './model'
import type { Directory, Workspace } from './state'

export interface Choices {
  ingredients?: Dict<string,ItemId>
  tools?: Dict<string,ToolId>
}
export interface Link { from: Endpoint; to: Endpoint; material: ItemId }
export type GameCommand =
  | { type: 'craft'; recipe: RecipeId; choices?: Choices }
  | { type: 'collect'; node: NodeId }
  | { type: 'convert'; node: NodeId; recipe: RecipeId; choices?: Choices }
  | { type: 'plant'; node: NodeId; crop: CropId; soil: ItemId }
  | { type: 'uproot'; node: NodeId }
  | { type: 'deposit'; target: SlotRef; stack: Stack }
| { type: 'swap'; target: SlotRef; stack: Stack; expectedItem: ItemId }
  | { type: 'withdraw'; source: SlotRef; count: number }
  | { type: 'place'; item: ItemId; at: Point }
  | { type: 'dismantle'; node: NodeId }
  | ({ type: 'connect' } & Link)
  | ({ type: 'reconnect'; edge: EdgeId } & Link)
  | { type: 'disconnect'; edge: EdgeId }
export type UiCommand =
  | { type: 'move'; node: NodeId; at: Point }
  | { type: 'view'; viewport: Viewport }
  | { type: 'sidebar'; active: Directory; open: boolean; width: number }
  | { type: 'pane'; key: string; state: NonNullable<Workspace['panes'][string]> }
  | { type: 'pin'; item: ItemId; enabled: boolean }
  | { type: 'track'; quest: QuestId; enabled: boolean }
  | { type: 'preferences'; prefs: Workspace['prefs'] }
export type Command = GameCommand | UiCommand | { type: 'speed'; speed: Speed }
export interface Request { command: Command; expectedRevision?: number }

export type ErrorCode =
  | 'INVALID' | 'NOT_FOUND' | 'LOCKED' | 'WRONG_ACTION' | 'STALE'
  | 'MISSING_INPUT' | 'TOOL_REQUIRED' | 'TOOL_WORN' | 'OVERFLOW'
  | 'SLOT_FULL' | 'SLOT_EMPTY' | 'REJECTED_ITEM' | 'NOT_READY'
  | 'BAD_PORT' | 'BAD_DIRECTION' | 'MEDIUM_MISMATCH' | 'DUPLICATE_EDGE'
  | 'PIPE_REQUIRED' | 'NO_CREDITS' | 'BACKGROUND' | 'PAUSED'
  | 'READ_ONLY' | 'BUSY' | 'CLOSED' | 'SAVE_CONFLICT' | 'INVALID_SAVE'
  | 'UNSUPPORTED_VERSION' | 'STORAGE_FAILED'
export interface Fault {
  code: ErrorCode; field?: string; subject?: string; need?: number; have?: number
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: Fault }
export type GameEvent =
  | { type: 'bagAdded'; cargo: Cargo }
  | { type: 'questDone'; quest: QuestId }
  | { type: 'eraOpened'; era: EraId }
  | { type: 'placed'; node: NodeId }
  | { type: 'connected'; edge: EdgeId }
  | { type: 'transferred'; edge: EdgeId; stack: Stack; tick: number }
  | { type: 'speedChanged'; speed: Speed }
  | { type: 'restored' }
export interface Changes {
  items: ItemId[]; nodes: NodeId[]; edges: EdgeId[]; quests: QuestId[]
  catalogFilter: boolean; layout: boolean; clock: boolean; reset: boolean
}
export type Commit = ReadView<{ revision: number; changed: Changes; events: GameEvent[] }>
~~~

### 4.1 调用约定

`dispatch({ command, expectedRevision? })` 同步返回 `Result<Commit>`。先结清已过去的模拟时间，再校验当前操作。版本前置条件只用于必须基于同一版本的操作，普通按钮与拖动默认省略，执行时重新检查实体。命令失败不修改世界、消耗随机数或广播成功事件；此前自然流逝的 tick 不回滚。不得在订阅回调内重入写操作。

单次成功提交最多增加一个会话修订号。相同界面状态的重复设置可返回同版本空变更。`Changes` 包含新增、更新和已删除的 ID，消费者查最新快照判断存在性。`bagAdded` 用于观察已提交净增，任务检测在事务内部完成，订阅者不能再次推进任务。

### 4.2 游戏命令表

| 命令 | 校验与提交 | 主要失败码 |
| --- | --- | --- |
| `craft` | 仅已解锁手工配方。每次一批，工具在背包扣耐久，产物统一入包 | LOCKED、MISSING_INPUT、TOOL_REQUIRED、TOOL_WORN |
| `collect` | 仅刷石机、普通盆栽和两台起步矿机。刷石机取当前全部缓存，盆栽取一轮，矿机每次 1 份 | NOT_READY、SLOT_EMPTY、WRONG_ACTION |
| `convert` | 配方为 tap，选中的龙头与配方匹配。扣玩家本次提交的输入，结果入包 | WRONG_ACTION、LOCKED、MISSING_INPUT |
| `plant` / `uproot` | 空盆按作物定义扣 1 份种植物和 1 份兼容土壤，拔出返还原种植物和土壤。若成熟，先结清锁定收成 | NOT_READY、REJECTED_ITEM、MISSING_INPUT |
| `deposit` | 玩家明确指定槽、物品和数量。一次移动全量，同种物品可叠加。样本槽只允许 1 个粗矿 | SLOT_FULL、REJECTED_ITEM、MISSING_INPUT |
| `swap` | 同一次事务取回可放入槽位中的全部异种物品，再放入指定数量的新物品；检查预期旧物品、接收规则和容量。UI 左键放入至容量，右键放手持一半，交换后至多手持 64 个旧物品，其余或未放入的物品留在物品栏 | STALE、SLOT_FULL、REJECTED_ITEM、MISSING_INPUT |
| `withdraw` | 指定槽手动取出确切数量，样本也走此入口，不能取出已锁定的在制品 | SLOT_EMPTY、MISSING_INPUT |
| `place` | 校验设备物品与位置，扣 1 个，分配新 ID 和空槽，在同一提交中创建坐标并发出 placed | INVALID、MISSING_INPUT |
| `dismantle` | 断开关联边并各退一次管道，收回机器、库存、样本、栽种投入和应退批次，移除坐标 | NOT_FOUND、OVERFLOW |
| `connect` | 验证出入方向、端口、兼容性与管材库存。扣 1 个管材，返回 connected 事件 | BAD_PORT、BAD_DIRECTION、MEDIUM_MISMATCH、DUPLICATE_EDGE、PIPE_REQUIRED |
| `reconnect` | 保留 edge ID。相同材料直接改接，换材则原子退旧扣新。校验时排除自身旧边，失败原边不动 | NOT_FOUND、BAD_PORT、PIPE_REQUIRED |
| `disconnect` | 删除存在的边、清理轮询游标、归还 1 个管材。再次调用不得重复返还 | NOT_FOUND |

`choices.ingredients`、`choices.tools` 的键为十进制输入下标，如 `"0"`。指定材料或工具后不擅自替换。未指定时先安排精确物品，再匹配标签；多个标签共享候选时用确定性回溯或等价分配，绝不把同一份材料计入两次。一个标签允许混用符合条件的物品。工具按剩余耐久足够且最少、再按实例 ID 排序。耐久恰好用尽时本次成功，随后删除实例。

预检不消耗随机数。`from` 和 `to` 完全相同的重复线路被拒绝；不同目标可以共享输出端口，同一目标可接受多条不同来源线路。允许跨设备回路，M1 拒绝同一节点自连。非自动化设备不因有内部缓存而自动获得端口。

### 4.3 工作区与时间命令

`move`、`view` 只在拖动完成时提交持久坐标，过程使用临时预览。`sidebar` 整体设置当前目录、显隐和宽度，`pane` 保存单窗格。`pin` 与 `track` 以目标值设置，重复调用无副作用，只有支线可手动固定。`preferences` 不改变逻辑结果。

`speed` 的目标为 normal、fast 或 paused。高速需要前台且有余额。暂停仅冻结 tick、自动生产、物流、事故与额度；允许手动采集、转换、合成、物品取放及工厂改建，手动操作正常结算任务。只读会话允许本地浏览与导出，不向共享存档写入工作区。存盘期间允许继续操作，恢复或导入期间返回 BUSY。

## 5. 查询与只读投影 · queries.ts

~~~ts
// src/contracts/queries.ts
import type { ItemId, RecipeId, DeviceId, QuestId, ToolId, NodeId, EdgeId, CropId,
  Stack, SlotId, Dict, ReadView } from './model'
import type { RecipeDef } from './content'
import type { Choices, Fault, Link, Result } from './commands'

export type Acquisition =
  | { kind: 'recipe'; recipe: RecipeId }
  | { kind: 'gather'; device: DeviceId; crop?: CropId }
export interface ItemRow {
  id: ItemId; held: number; pinned: boolean; canCraft: boolean
}
export interface CraftPlan {
  take: Stack[]; wear: { tool: ToolId; amount: number }[]; give: Stack[]
}
export interface RecipeView {
  definition: RecipeDef; candidates: ItemId[][]; issues: Fault[]
  canCraft: boolean
}
export interface QuestView {
  id: QuestId; status: 'closed' | 'open' | 'done'; tracked: boolean
  requirements: { index: number; held: number; required: number; met: boolean }[]
}
export interface MachineView {
  node: NodeId; device: DeviceId; burning: boolean
  status: 'idle' | 'working' | 'ready' | 'waitingInput' | 'waitingFuel' | 'blocked'
  slots: Dict<SlotId,Stack | null>; progress: number | null; reason?: string
}
export interface Queries {
  search(text: string, offset?: number, limit?: number): ReadView<ItemRow[]>
  sources(item: ItemId): ReadView<Acquisition[]>
  uses(item: ItemId): readonly RecipeId[]
  recipe(id: RecipeId, choices?: Choices): Result<ReadView<RecipeView>>
  previewCraft(id: RecipeId, choices?: Choices): Result<ReadView<CraftPlan>>
  previewLink(link: Link, replacing?: EdgeId): Result<null>
  quests(): ReadView<QuestView[]>
  machine(node: NodeId): Result<ReadView<MachineView>>
}
~~~

| 查询 | 语义与失效条件 |
| --- | --- |
| `search` | 规范化空白和大小写，匹配中文、ID 或以 # 开头的标签。默认 offset 0、limit 60，限制在 1–200。置顶优先，同组稳定排序。持有量只计背包，工具按实例计数 |
| `sources` / `uses` | 左键与右键查询。采集来源独立于配方，圆石显示刷石机。用途含标签匹配，按配方 ID 去重。未找到或尚不可见时为空 |
| `recipe` | 读取已开放详情。缺料返回成功和缺项列表，锁定返回 LOCKED。仅手工配方可有 `canCraft=true` |
| `previewCraft` | 返回一批的精确扣料、耐久与产物，复用实际执行算法。失败返回首项原因，详细列表看 `recipe` |
| `previewLink` | 悬停校验端口、逻辑和管材。改接传旧边 ID，考虑已占用的管材。无预扣、无预留 |
| `quests` | 按章节和主线顺序显示已满足与当前库存。closed 项不泄露未来配方。已完成需求不能因库存减少复位 |
| `machine` | 计算当前状态，进度为 0–1 或 null。可显示缺料、燃尽和阻塞原因，不把内部槽位并入背包 |

读取应能从 `Snapshot` 和 `Catalog` 重建。缓存仅为优化，时代变化、导入及读档必须使旧目录过滤结果失效。`queries` 始终读取当前会话，不得在导入后继续指向旧内核。

## 6. 内部事务、物流与内核 · engine.ts

~~~ts
// src/contracts/engine.ts
import type { ItemId, ToolId, QuestId, EdgeId, SlotRef, Stack, Cargo,
  ReadView, Dict } from './model'
import type { Catalog } from './content'
import type { World, Rotation } from './state'
import type { GameCommand, Result, Changes, GameEvent } from './commands'
import type { Queries } from './queries'

export interface InventoryTx {
  add(cargo: Cargo): Result<void>
  take(stack: Stack): Result<void>
  wear(id: ToolId, amount: number): Result<void>
  addedIds(): readonly ItemId[]
}
export interface Transaction {
  readonly before: ReadView<World>
  readonly draft: World
  readonly inventory: InventoryTx
  nextInt(exclusiveMax: number): number
  emit(event: GameEvent): void
}
export interface RequirementRef { quest: QuestId; index: number }
export type DemandIndex = Dict<ItemId,RequirementRef[]>
export interface QuestIndex {
  rebuild(world: ReadView<World>, catalog: Catalog): DemandIndex
  settle(tx: Transaction, open: ReadView<DemandIndex>, increased: readonly ItemId[]):
    Result<DemandIndex>
}
export interface Transfer {
  edge: EdgeId; source: SlotRef; target: SlotRef; stack: Stack
}
export interface TransferPlan { moves: Transfer[]; nextRotation: Rotation }
export interface Logistics {
  plan(world: ReadView<World>, catalog: Catalog): TransferPlan
  apply(tx: Transaction, plan: ReadView<TransferPlan>): Result<void>
}
export interface StepResult {
  changed: Changes; events: GameEvent[]
}
export interface Engine {
  world(): ReadView<World>
  execute(command: GameCommand): Result<StepResult>
  step(): StepResult
}
export interface EngineFactory {
  create(catalog: Catalog, seed: number): Engine
  restore(catalog: Catalog, world: ReadView<World>): Result<Engine>
  queries(catalog: Catalog, current: () => ReadView<World>,
    pinned: () => readonly ItemId[], tracked: () => readonly QuestId[]): Queries
}
~~~

### 6.1 一次事务

1. 为首次写入的分支建立草稿，保留只读旧世界。禁止绕过 `inventory` 写 `draft.bag`。`nextInt` 仅更新草稿，不使用 `Math.random()`。
2. 先校验并规划输入，再提交扣料、工具损耗、实例分配和全部产物。手工工具产物按数量逐个建立 Tool。所有来源统一调用 `add`；调用方不得同时触发任务或直接发 `bagAdded`。
3. 提交前由 `addedIds()` 收集最终持有量大于事务前的 ID。`settle` 只扫描对应开放需求。对于标签按兼容物品的背包总量判定，已满足的需求不重复计数。完成任务后仅补查新开放的需求，允许连续完成。先提交主线进度，再开放相应时代。
4. 任务索引、世界状态、随机数和事件一起发布。任一步失败，全部丢弃。失败不递增工具序号、不改变轮询位置。`restore` 验证快照并重建索引，不使用 `add` 模拟载入。
5. 会话负责将 `place.at` 与 `placed.node` 配对并更新布局，拆机同时移除坐标。坐标先校验，布局和内核变化只对外发布一次。不可恢复的断言错误停止会话并保留最后有效存档，不能当作普通堵塞吞掉。

**可重放的顺序。** M1 的模拟随机源统一采用 xorshift32，状态按无符号 32 位整数保存。新档零种子替换为 1。每次依次执行 `x ^= x << 13`、`x ^= x >>> 17`、`x ^= x << 5`，再以 `x >>> 0` 写回状态。`nextInt(n)` 的 n 为 1 到 2³² 之间的整数，结果取 `floor(unsigned / 4294967296 * n)`。该随机源只用于游戏模拟。机器按节点序号、掉落按定义顺序求值，UI 预览和装饰动画不能消耗该序列。种子 1 的前三个状态应为 270369、67634689、2647435461。

### 6.2 固定步长与传输

| 顺序 | 操作 | 必须成立的约束 |
| --- | --- | --- |
| 1 | 在命令之间开始一个 tick，取运输快照 | `world.tick` 单调增长，按数字 ID 与持久游标确定顺序 |
| 2 | `plan` 枚举有货槽位和目标，以输出端口、来源槽、目标组游标轮转 | 来源可用量仅含步初库存。不能用本步新进材料再次供货 |
| 3 | 每次为兼容请求预留 1 个单位，按剩余带宽重复，直到无进展或容量耗尽 | 同一边所有槽位共享带宽。目标空槽首次被预留后固定物品类型。本步搬走所释放的容量下步再用 |
| 4 | `apply` 统一先扣后加，提交成功游标和运输事件 | 来源不足、目标超容为内核错误，不得部分提交。相同边、物品和 tick 的事件可合并 |
| 5 | 先处理已完工堵塞批次，再运行生产处理器，最后发布 | 新产物下个 tick 才能跨边。机器运行不读取玩家背包。普通缺料、缺燃料、满仓均是可恢复状态 |

**竞争裁决。** 同一目标槽组有多条候选边时，从 `lastSender` 的下一条有资格的边开始。每轮每个输出端口先按 `lastEdge` 提出一份请求，多槽位用 `lastSlot` 轮流选货。失败的候选在本轮跳过，尝试其他可接收物品或线路。只有成功转移才推进持久游标。整轮没有可传输单位时退出，禁止空转。物流全程不读取节点坐标。

**机器细节。** 熔炉只有在存在合法进料和可用热量时才开工。余热不足时可继续点燃下一个燃料，耗尽则保留加工进度等待补充。产物整批能放下才交付。刷石机满仓后冻结生成进度，未收取时不累计额外产物。普通盆栽等手动收获，漏斗盆栽按五槽总空间检查整批掉落，能容纳时一次提交。采样矿机不消耗样本。

### 6.3 错误处理约定

| 分类 | 错误码 | UI 处理 |
| --- | --- | --- |
| 输入或状态过期 | INVALID、NOT_FOUND、STALE、WRONG_ACTION、LOCKED | 刷新目标和上下文，禁止重放可能扣料的旧命令 |
| 材料与耐久 | MISSING_INPUT、TOOL_REQUIRED、TOOL_WORN、OVERFLOW | 停止连做，根据 subject、need、have 显示缺项 |
| 设备 | SLOT_FULL、SLOT_EMPTY、REJECTED_ITEM、NOT_READY | 保留手持意图和原库存，显示原因 |
| 建线 | BAD_PORT、BAD_DIRECTION、MEDIUM_MISMATCH、DUPLICATE_EDGE、PIPE_REQUIRED | 撤销临时视觉连接，保持上一次有效拓扑 |
| 时间与会话 | NO_CREDITS、BACKGROUND、PAUSED、READ_ONLY、BUSY、CLOSED | 停止对应输入，按状态禁用控制，不静默写入 |
| 持久化 | SAVE_CONFLICT、INVALID_SAVE、UNSUPPORTED_VERSION、STORAGE_FAILED | 不覆盖有效快照，提供导出或恢复路径；失去写入权转只读 |

## 7. 会话与持久化 · session.ts

~~~ts
// src/contracts/session.ts
import type { ReadView, Speed } from './model'
import type { Payload, Snapshot, ClockState } from './state'
import type { Commit, Request, Result, Fault } from './commands'
import type { Queries } from './queries'

export interface SaveDocument {
  format: 'IdleGreg'; schema: 1; contentVersion: string
  savedAtMs: number; data: Payload
}
export interface StoredRecord {
  slot: string; generation: number; settledAtMs: number
  current: SaveDocument; backup: SaveDocument | null
}
export interface WriterToken { slot: string; owner: string; epoch: number }
export interface WriterPort {
  acquire(slot: string, lost: () => void): Promise<Result<WriterToken>>
  release(token: WriterToken): Promise<void>
}
export interface StoragePort {
  read(slot: string): Promise<Result<ReadView<StoredRecord> | null>>
  write(token: WriterToken, expectedGeneration: number, document: ReadView<SaveDocument>,
    settledAtMs: number): Promise<Result<number>>
  resume(token: WriterToken, expectedGeneration: number, nowMs: number):
    Promise<Result<ReadView<StoredRecord>>>
}
export interface TimePort {
  monotonicMs(): number
  epochMs(): number
  hidden(): boolean
  listen(wake: () => void, visibility: (hidden: boolean) => void,
    leaving: () => void): () => void
}
export interface ClockPlan { normalSteps: number; fastSteps: number; next: ClockState }
export interface Clock {
  advance(state: ReadView<ClockState>, elapsedMs: number): ClockPlan
  offline(state: ReadView<ClockState>, elapsedMs: number): ClockState
  change(state: ReadView<ClockState>, target: Speed, hidden: boolean): Result<ClockState>
}
export type Notice =
  | { kind: 'commit'; commit: Commit }
  | { kind: 'status'; fault?: Fault }
export interface GameSession {
  readonly queries: Queries
  snapshot(): Snapshot
  dispatch(request: Request): Result<Commit>
  subscribe(listener: (state: Snapshot, notice: Notice) => void): () => void
  save(): Promise<Result<number>>
  exportJson(): Result<string>
  importJson(text: string): Promise<Result<Commit>>
  restoreBackup(): Promise<Result<Commit>>
  close(): Promise<Result<void>>
}
export interface OpenOptions {
  slot: string; seed: number; time: TimePort; storage: StoragePort; writer: WriterPort
}
export type OpenSession = (options: OpenOptions) => Promise<Result<GameSession>>
~~~

### 7.1 会话生命周期

`main.ts` 将已编译的目录和 EngineFactory 绑定为 `OpenSession`。`seed` 只用于真正的新档。无现有记录才创建新档，读取失败不能走新档分支。

| 调用 | 语义 |
| --- | --- |
| `openSession` | 获取写入权，读取并验证，迁移后进行一次离线结算或建立新档。另一标签页已持有写权时，仅读取现有记录，建立 readonly 会话，不结算、不推进 |
| `snapshot` | 同版本返回稳定的只读视图。revision 是当前会话发布序号，与存储 generation 独立 |
| `subscribe` | 注册后由调用方先读取当前快照，后续接收提交或状态通知，返回幂等取消函数。导入成功时 reset 为 true |
| `save` | 保存最新一致快照，成功返回新的存储 generation。仅允许一个正在进行的写入，后续请求合并到最新版本 |
| `exportJson` | 导出当前已提交状态的 `SaveDocument` 文本。只读也可导出。无写入令牌、离线结算权或浏览器对象 |
| `importJson` | 解析 unknown、逐层校验、迁移、建立候选引擎、校验布局、持久化成功后再切换。失败保留原会话，不按导出文件历史时间发放高速额度 |
| `restoreBackup` | 用上一份有效快照走同样的验证与原子替换流程，不以备份日期计离线时间 |
| `close` | 停止输入并结清在线步数，尝试最终保存，释放写入权与监听器。只读关闭不写盘。正常关闭失败应允许重试或导出 |

### 7.2 时钟与故障恢复

- `TimePort` 只提供事实。可见性切换先用旧状态结清过去时间，再切换到前台或后台规则。唤醒频率不决定产量，按单调时间差计算。常速每 200 ms 一步，高速每 20 ms 一步。暂停不计时。切换速率时按已完成步长的比例转换余量，不凭空增加步数。
- `advance` 先消耗可执行的高速步数，余额不足时剩余的真实时间按常速推进。每实际执行一个高速步扣 1。处理大段已在线时间可分块让出渲染，不丢步，不把未执行的步数当作已保存。后台强制退出高速，重开不自动开始高速。
- `offline` 在真正关闭后的恢复路径执行。令 `d = max(0, nowMs - settledAtMs) + offlineRemainderMs`，增加 `floor(d / 1000)` 个额度，保存 `d % 1000`。时钟倒退不后移结算基点。暂停的在线时间不累计，关闭后的离线区间独立计算。工厂 tick、机器状态和随机数不变。
- `resume` 在同一 IndexedDB 读写事务中比较令牌与 generation，执行上述纯计算，写回额度、余量、结算基点与新版 generation。只读、导入、回滚备份和另一个仍在线会话的接管不重复执行离线奖励。
- `write` 用单事务核对写入权和 generation，首次写入期望值为 0，其后每次成功加 1。当前有效版本转为备份，恢复时不能用损坏记录覆盖有效备份。旧页面的迟到写入返回 SAVE_CONFLICT，并停止该页自动保存。
- 在线运行周期性保存，有修改时合并写入，隐藏和正常离开时额外尝试刷新。刷新时间与该快照对应，不能以异步落盘完成时间替代。浏览器强制终止时只能从最近一次成功写入恢复，不能精确判断未保存区间的在线时长。
- 存档必须校验格式、内容版本、可识别 ID、非负安全整数、边端点、槽容量、运行时变体、在制品与游标。失效视图位置可恢复默认，不可静默删除未知物品或批次。迁移完成并通过全部校验前不覆盖原件。

### 7.3 浏览器存储约定

IndexedDB 数据库名为 `idlegreg`，初始版本 1。数据库结构版本、JSON 的 schema、内容版本 contentVersion 和并发写入 generation 独立管理。首版默认 slot 为 `main`。

| 对象仓库 | 主键 | 记录与行为 |
| --- | --- | --- |
| records | slot | 每个存档一条 StoredRecord。保存与恢复都以同一笔事务修改快照、备份、时间和 generation |
| writers | slot | 保存当前 owner 和递增 epoch。取得独占权时更换 owner 并增加 epoch。释放只清空当前 owner，不重置 epoch |

独占控制优先采用同源 Web Locks，锁名为 `idlegreg:writer:<slot>`。取得锁后再签发 WriterToken。每次写入在覆盖上述两个仓库的同一读写事务中检查 owner、epoch 和 generation。锁不可用时采用 IndexedDB 唯一所有者记录与续租，失效后换发更高 epoch，旧持有者下一次写入必然失败。生命周期监听器只负责通知会话，不能直接写入快照。

导入的 JSON 只识别 SaveDocument，拒绝将内部 StoredRecord 当作导入文件。读取成功后先在候选会话中校验。格式错误使用 INVALID_SAVE，未来版本使用 UNSUPPORTED_VERSION，事务失败使用 STORAGE_FAILED。失败结果包含字段路径，避免将整份存档内容写入错误文本。

## 8. 视图接入契约

| 文件 | 输入 | 输出与取消条件 |
| --- | --- | --- |
| `useSession.ts` | 根组件注入 GameSession | 暴露快照、queries、dispatch 和存档操作。卸载时注销订阅 |
| `ItemIcon.vue` | item、上下文、数量、可用性 | 配方语境发出 source(item) 或 uses(item)，背包语境发出 select(item)，任务语境发出 source(item)。图标本身不合成 |
| `RecipeCard.vue` | recipe、choices、issues、canCraft | 扳手绑定按压控制器，状态更新后发现缺料立即停止。切换配方销毁旧控制器 |
| `useCraftHold.ts` | 当前 recipe、choices、可用状态、一次执行函数 | 主键按下执行一次，首轮等待默认 500 ms，之后每轮乘 0.85，最短 80 ms。按钮显示本轮进度，释放不响应后续合成 click |
| `FactoryCanvas.vue` | nodes、edges、positions、viewport 的只读投影 | 拖动结束提交 move，放置提交 place，接线提交 connect 或 reconnect。取消拖动不创建边 |
| `DeviceNode.vue` | node、MachineView、端口定义 | 操作区域发出 collect 或打开详情。拖动标题、端口和按钮分别隔离指针事件 |
| `DeviceDetails.vue` | 当前节点、槽位、背包选择与模板 | deposit、withdraw、convert、plant、uproot、dismantle。关闭时不自动补料 |
| `PipeEdge.vue` | edge、路径和 transferred 事件 | 同一 tick 同一边绘制一次脉冲。后台和低动效下可省略绘制，重开后不补画 |
| `ClockControls.vue` | 当前 speed、credits、status | 提交 speed。暂停、失焦和打开其他配方时终止长按，不补偿漏掉的输入 |

长按仅限手工扳手，不能自动重复矿机、投料或拆机。`pointerup`、`pointercancel`、`lostpointercapture`、页面隐藏、窗口失焦和组件卸载均清理按压计时。键盘激活执行一次，不能让键盘重复和指针重复叠加。以上毫秒值为首版交互默认值，可由试玩调整。

## 9. 可编译的调用示例

以下函数接受已创建的会话和有效的内容 ID，不假设存档中的炉子固定编号。示例中没有绕过背包或写入测试资源。第一个函数在执行前预检；第二个函数使用两台已放置的熔炉和玩家持有的锡管；第三个函数示范错误分支与取消监听。

~~~ts
// checks/usage.ts
import type { GameSession } from '../src/contracts/session'
import type { ItemId, NodeId, RecipeId } from '../src/contracts/model'
import type { Link, Result, Commit } from '../src/contracts/commands'

export function craftOne(s: GameSession, recipe: RecipeId): Result<Commit> {
  const plan = s.queries.previewCraft(recipe)
  if (!plan.ok) return plan
  return s.dispatch({ command: { type: 'craft', recipe } })
}

export function supplyFuel(s: GameSession, a: NodeId, b: NodeId,
  tinPipe: ItemId): Result<Commit> {
  const link: Link = {
    from: { node: a, port: 'out' },
    to: { node: b, port: 'fuel' },
    material: tinPipe
  }
  const preview = s.queries.previewLink(link)
  if (!preview.ok) return preview
  return s.dispatch({ command: { type: 'connect', ...link } })
}

export function observe(s: GameSession, onChange: (id: ItemId) => void) {
  return s.subscribe((_state, notice) => {
    if (notice.kind !== 'commit') return
    for (const id of notice.commit.changed.items) onChange(id)
  })
}

export async function saveCurrent(s: GameSession): Promise<number | string> {
  const result = await s.save()
  return result.ok ? result.value : result.error.code
}
~~~

## 10. 首版接口验收用例

| 编号 | 操作或夹具 | 预期 |
| --- | --- | --- |
| C01 | 背包有 6 圆石与 1 木棍，craft 石锤两次 | 第一次增加一个满耐久工具并完成开放需求，第二次 MISSING_INPUT。无第二次消耗 |
| C02 | 一个配方同时需要特定原木与任意原木，背包只有一份特定原木 | 不允许同一物品占用两次。补另一种兼容原木后预检与实际结果一致 |
| C03 | 耐久恰够最后一次锯切，持续按住已选择的锯切配方 | 获得 4 块木板并移除工具，停止连做，不切换成徒手配方 |
| Q01 | 青铜锭已在熔炉内，时代入口主线开放 | 时代仍锁定。withdraw 入包后完成主线并永久开放。消耗青铜锭后不回退 |
| Q02 | 主线尚未开放时先获得标志物 | 不能越级。前置完成后仅补查当前持有量，仍有物品才达成 |
| L01 | A 输出 6 份煤，两条同规格线到 B、C，两边容量足够 | 每侧 3 份。B 满后 C 继续接收，全部满后剩余留在 A |
| L02 | 两个来源争夺容量为 1 的空槽，或箱子首尾相连成环 | 总共只进入 1 份，下一轮按游标仲裁。单一物品一步不穿过两条边 |
| L03 | 改接到不可连的刷石机 I，再拆原边两次 | 改接失败不退料或扣料。第一次拆线退 1 管，第二次 NOT_FOUND |
| L04 | 漏斗盆栽的首槽有树脂，后槽有可接收原木，目标只收原木 | 不兼容树脂不阻断原木，五槽共用一条边的带宽 |
| S01 | 完工待出槽时存盘、重开、拆机 | 产物只退一次，不同时退在制原料，不重新抽取副产物 |
| T01 | 相同存档推进常速 720 秒和满速 72 秒，后者初始额度 3600 | 两份 World 均推进 3600 步且内容一致，高速余额扣 3600，界面与时钟单独比较 |
| T02 | 高速仅剩 2 额度，初始余量 0，经过 240 ms | 执行 2 个高速步和 1 个常速步，余额为零。暂停期间再等 1 秒没有新增步数 |
| P01 | 同一快照离线 3600 秒，连续两次以相同 nowMs 打开 | 仅增加 3600 高速额度，无离线生产。第二页面不能重复结算或写入 |
| P02 | 导入未来格式、坏连线、未知物品，或用过期 generation 保存 | 原有效世界保持不变，返回结构化错误。旧页面不能覆盖新档 |
| E01 | 按真实新档命令分别走手工和半自动青铜路线 | 两条路线均能开时代。关闭侧栏、移动节点和刷新不会产生额外物品或强制引导 |

这些用例定义后续实现的验收条件。接口声明可进行静态类型检查，行为用例要在对应模块完成后实际运行。
