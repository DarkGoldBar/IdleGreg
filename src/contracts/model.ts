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
