// src/contracts/queries.ts
import type { ItemId, RecipeId, DeviceId, QuestId, ToolId, NodeId, EdgeId, CropId,
  Stack, SlotId, Dict, ReadView } from './model'
import type { RecipeDef } from './content'
import type { Choices, Fault, Link, Result } from './commands'

export type Acquisition =
  | { kind: 'recipe'; recipe: RecipeId }
  | { kind: 'gather'; device: DeviceId; crop?: CropId }
  | { kind: 'market'; item: ItemId }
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
  rewardPending: boolean; rewardClaimed: boolean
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
  processes(device: DeviceId): readonly RecipeId[]
  recipe(id: RecipeId, choices?: Choices): Result<ReadView<RecipeView>>
  previewCraft(id: RecipeId, choices?: Choices): Result<ReadView<CraftPlan>>
  previewLink(link: Link, replacing?: EdgeId): Result<null>
  quests(): ReadView<QuestView[]>
  machine(node: NodeId): Result<ReadView<MachineView>>
}
