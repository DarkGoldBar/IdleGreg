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
  | { kind: 'furnace'; fuelMc: number; fuelTotalMc?: number; batch: Batch | null; carryMc: number }
  | { kind: 'randomOre'; nextOre?: ItemId }
  | { kind: 'sampleOre' | 'chest' }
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
