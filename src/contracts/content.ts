// src/contracts/content.ts
import type { ItemId, TagId, DeviceId, RecipeId, QuestId, EraId, CropId, NodeId,
  PortId, SlotId, Dict, Stack, Match, Need, ToolUse, Point, Medium, Source,
  ReadView } from './model'

export type ColorSlot = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
export interface IconDefinition {
  icon: string
  colorplate: Partial<Record<ColorSlot, string>>
}

export type ItemKind =
  | { kind: 'resource' }
  | { kind: 'tool'; maxDurability: number }
  | { kind: 'device'; device: DeviceId }
  | { kind: 'pipe'; medium: Medium; unitsPerTick: number }
export type ItemDef = ItemKind & IconDefinition & {
  id: ItemId; nameKey: string; fuelMc?: number; source: Source
}
export interface Drop {
  item: ItemId; min: number; max: number; chanceBps: number
}
export interface CropDef {
  id: CropId; seed: ItemId; soil: Match; growthMc: number; drops: Drop[]; source: Source
}
export interface OreDef { raw: ItemId; ore: ItemId; weight: number; era?: EraId }
export interface SlotDef {
  id: SlotId; group: string; role: 'input' | 'output' | 'fuel' | 'storage' | 'sample'
  capacity: number; accepts?: Match[]
}
export type Fluid = 'water' | 'steam' | 'creosote'
export interface TankDef { id: string; capacity: number; accepts: Fluid[] }
export interface PortDef {
  id: PortId; direction: 'in' | 'out'; medium: Medium; group: string
}
export type Handler = 'cobble' | 'planter' | 'hopperPlanter' | 'randomOre'
  | 'sampleOre' | 'furnace' | 'chest' | 'process' | 'pump' | 'boiler' | 'tank' | 'autoOre'
export interface DeviceDef extends IconDefinition {
  id: DeviceId; item: ItemId; handler: Handler; slots: SlotDef[]; ports: PortDef[]
  tags?: string[]
  tanks?: TankDef[]; multiblock?: boolean; steamRate?: number
  generator?: { everyMc: number; output: Stack }; source: Source
}
export type TapSurface = 'water' | 'lava' | 'creosote'
export type Process =
  | { kind: 'hand'; tools: ToolUse[] }
  | { kind: 'furnace'; device: DeviceId; durationMc: number }
  | { kind: 'process'; device: DeviceId; durationMc: number; steamPerMc?: number; fluidOutput?: {fluid:Fluid;amount:number} }
  | { kind: 'tap'; device: DeviceId; surface: TapSurface }
export type RecipeDef = Process & {
  id: RecipeId; era: EraId; inputs: Need[]; outputs: Stack[]; source: Source
  after?: QuestId[]; catalysts?: Need[]; chanceOutputs?: (Stack & {chanceBps:number})[]
}
export interface QuestDef {
  id: QuestId; titleKey: string; textKey: string; chapter: EraId
  line: 'main' | 'side'; branch?: string[]; after: QuestId[]; needs: Need[]
  rewards: Stack[]; unlock?: EraId
}
export interface EraDef { id: EraId; rank: number; marker?: ItemId }
export interface StartNode {
  id: NodeId; device: DeviceId; position: Point; planted?: { crop: CropId; soil: ItemId; mature: boolean }
}
export interface ContentSource {
  version: string; items: ItemDef[]; tags: Dict<TagId, ItemId[]>; devices: DeviceDef[]
  tagPinyin?: Dict<TagId, string>
  recipes: RecipeDef[]; crops: CropDef[]; ores: OreDef[]; quests: QuestDef[]
  eras: EraDef[]; start: { era: EraId; nodes: StartNode[] }
}
export type Catalog = ReadView<{
  version: string; items: Dict<ItemId,ItemDef>; devices: Dict<DeviceId,DeviceDef>
  recipes: Dict<RecipeId,RecipeDef>; tags: Dict<TagId,ItemId[]>; tagPinyin: Dict<TagId,string>
  quests: Dict<QuestId,QuestDef>; eras: Dict<EraId,EraDef>
  crops: Dict<CropId,CropDef>; ores: OreDef[]; start: ContentSource['start']
  producers: Dict<ItemId,RecipeId[]>; consumers: Dict<ItemId,RecipeId[]>
  byDevice: Dict<DeviceId,RecipeId[]>; dependents: Dict<QuestId,QuestId[]>
}>
export interface ContentIssue { path: string; rule: string; message: string }
export type CompileContent = (src: ContentSource) =>
  { ok: true; catalog: Catalog } | { ok: false; issues: ContentIssue[] }
