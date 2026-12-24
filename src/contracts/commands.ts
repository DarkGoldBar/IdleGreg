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
  | { type: 'buy'; item: ItemId }
  | { type: 'drain'; node: NodeId; tank: string }
  | { type: 'completeQuest'; quest: QuestId }
  | { type: 'claimQuest'; quest: QuestId }
  | { type: 'collect'; node: NodeId; item?: never; count?: never }
  | { type: 'collect'; node: NodeId; item: ItemId; count: number }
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
  | 'UNSUPPORTED_VERSION' | 'STORAGE_FAILED' | 'CONTENT_LOAD_FAILED'
export interface Fault {
  code: ErrorCode; field?: string; subject?: string; need?: number; have?: number
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: Fault }
export type GameEvent =
  | { type: 'bagAdded'; cargo: Cargo }
  | { type: 'questDone'; quest: QuestId }
  | { type: 'questRewardClaimed'; quest: QuestId }
  | { type: 'eraOpened'; era: EraId }
  | { type: 'placed'; node: NodeId }
  | { type: 'connected'; edge: EdgeId }
  | { type: 'transferred'; edge: EdgeId; stack: Stack; tick: number }
  | { type: 'fluidTransferred'; edge: EdgeId; tick: number }
  | { type: 'boilerWarning'; node: NodeId }
  | { type: 'exploded'; node: NodeId }
  | { type: 'speedChanged'; speed: Speed }
  | { type: 'restored' }
  | { type: 'hardReset' }
export interface Changes {
  items: ItemId[]; nodes: NodeId[]; edges: EdgeId[]; quests: QuestId[]
  catalogFilter: boolean; layout: boolean; clock: boolean; reset: boolean
}
export type Commit = ReadView<{ revision: number; changed: Changes; events: GameEvent[] }>
