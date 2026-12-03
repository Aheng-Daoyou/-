import type { PityTracker, RngState } from '../rng.ts';
import type { EquipmentInstance, FactEvent } from '../types.ts';

export type LootSlotKind = 'A' | 'B' | 'C';

export interface LootDropItem {
  readonly slot: LootSlotKind;
  readonly materialId: string;
  readonly materialName: string;
  readonly rarityLabel: string;
  readonly qty: number;
  readonly triggeredPity: boolean;
}

export interface SlotCResolutionDetail {
  readonly materialId: string;
  readonly materialName: string;
  readonly dropped: boolean;
  readonly qty: number;
  readonly baseChance: number;
  readonly pityBefore: number;
  readonly pityAfter: number;
  readonly pityThreshold: number;
  readonly triggeredPity: boolean;
}

export interface LootResult {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly expReward: number;
  readonly copperReward: number;
  readonly drops: readonly LootDropItem[];
  readonly equipmentDrops?: readonly EquipmentInstance[];
  readonly slotBEmptyRemoved: boolean;
  readonly slotBRolledEmpty: boolean;
  readonly slotCDetails: readonly SlotCResolutionDetail[];
}

export interface LootResolutionOptions {
  readonly brokenKill?: boolean;
  readonly hasEcologyWhistle?: boolean;
  readonly extraSlotBRollChance?: number;
  readonly expRewardOverride?: number;
}

export interface LootResolutionOutput {
  readonly result: LootResult;
  readonly pityTracker: PityTracker;
  readonly rng: RngState;
  readonly events: readonly FactEvent[];
}

export interface PityProgressRow {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly materialId: string;
  readonly materialName: string;
  readonly baseChance: number;
  readonly pityCount: number;
  readonly pityThreshold: number;
  readonly guaranteedNext: boolean;
}
