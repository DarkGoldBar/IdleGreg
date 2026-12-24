// src/contracts/session.ts
import type { ReadView, Speed } from './model'
import type { Payload, Snapshot, ClockState } from './state'
import type { Commit, Request, Result, Fault } from './commands'
import type { Queries } from './queries'
import type { Catalog } from './content'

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
  | { kind: 'saved'; generation: number }
  | { kind: 'status'; fault?: Fault }
export interface GameSession {
  readonly catalog: Catalog
  readonly creative: boolean
  readonly hasLegacySave: boolean
  readonly queries: Queries
  snapshot(): Snapshot
  dispatch(request: Request): Result<Commit>
  subscribe(listener: (state: Snapshot, notice: Notice) => void): () => void
  save(): Promise<Result<number>>
  exportJson(): Result<string>
  exportLegacyJson(): Result<string>
  importJson(text: string): Promise<Result<Commit>>
  restoreBackup(): Promise<Result<Commit>>
  hardReset(): Promise<Result<Commit>>
  close(): Promise<Result<void>>
}
export interface OpenOptions {
  slot: string; seed: number; time: TimePort; storage: StoragePort; writer: WriterPort
}
export type OpenSession = (options: OpenOptions) => Promise<Result<GameSession>>
