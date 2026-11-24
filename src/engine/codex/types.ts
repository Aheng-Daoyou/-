import type { ReverseIndexMaterialEntry } from '../types.ts';

export type CodexUnlockTier = 0 | 1 | 2 | 3;

export interface CodexDropDetail {
  readonly slot: 'A' | 'B' | 'C';
  readonly materialId: string;
  readonly materialName: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly dropRateDetail: string;
  readonly usagesSummary: readonly string[];
  readonly pityCount?: number;
  readonly pityThreshold?: number;
  readonly guaranteedNext?: boolean;
}

export interface MonsterCodexView {
  readonly monsterId: string;
  readonly tier: CodexUnlockTier;
  readonly encounters: number;
  readonly kills: number;
  readonly nextTierLabel: string | null;
  readonly displayName: string;
  readonly regionName: string;
  readonly nicheLabel: string | null;
  readonly description: string | null;
  readonly habitatNodeNames: readonly string[];
  readonly stats: {
    readonly hp: number;
    readonly atk: number;
    readonly def: number;
    readonly spd: number;
    readonly initialArmorStacks: number;
  } | null;
  readonly mechanicSummary: string | null;
  readonly traits: readonly string[];
  readonly respawnCooldownDays: number | null;
  readonly slotABDrops: readonly CodexDropDetail[];
  readonly slotCDrops: readonly CodexDropDetail[];
  readonly hasSlotC: boolean;
}

export type MaterialReverseInfo = ReverseIndexMaterialEntry;
