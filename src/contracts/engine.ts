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
