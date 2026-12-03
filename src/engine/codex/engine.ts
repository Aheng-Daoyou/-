import {
  getMaterialById,
  getMonsterById,
  getNodeById,
  getRegionById,
  MONSTERS_DATA,
  REVERSE_INDEX_DATA,
} from '../data.ts';
import { getPityCount, type PityTracker } from '../rng.ts';
import type { MonsterCodexProgress } from '../types.ts';
import type {
  CodexDropDetail,
  CodexUnlockTier,
  MaterialReverseInfo,
  MonsterCodexView,
} from './types.ts';

export const CODEX_TIER2_KILLS = 3;
export const CODEX_TIER3_KILLS = 8;

export function getCodexUnlockTier(progress: MonsterCodexProgress | undefined): CodexUnlockTier {
  if (!progress || (!progress.encountered && progress.encounters <= 0 && progress.kills <= 0)) {
    return 0;
  }
  if (progress.kills >= CODEX_TIER3_KILLS || progress.samplesSubmitted >= 1) {
    return 3;
  }
  if (progress.kills >= CODEX_TIER2_KILLS) {
    return 2;
  }
  return 1;
}

export function recordMonsterEncounter(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  monsterId: string,
): Readonly<Record<string, MonsterCodexProgress>> {
  const existing = codex[monsterId];
  return {
    ...codex,
    [monsterId]: {
      monsterId,
      encountered: true,
      encounters: (existing?.encounters ?? 0) + 1,
      kills: existing?.kills ?? 0,
      samplesSubmitted: existing?.samplesSubmitted ?? 0,
    },
  };
}

export function recordMonsterKill(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  monsterId: string,
  killDelta = 1,
): Readonly<Record<string, MonsterCodexProgress>> {
  const existing = codex[monsterId];
  return {
    ...codex,
    [monsterId]: {
      monsterId,
      encountered: true,
      encounters: Math.max(1, existing?.encounters ?? 1),
      kills: (existing?.kills ?? 0) + (Number.isFinite(killDelta) ? Math.max(1, Math.floor(killDelta)) : 1),
      samplesSubmitted: existing?.samplesSubmitted ?? 0,
    },
  };
}

export function getMaterialReverseInfo(materialId: string): MaterialReverseInfo | null {
  return REVERSE_INDEX_DATA.materials[materialId] ?? null;
}

function summarizeMaterialUsages(materialId: string): readonly string[] {
  const info = getMaterialReverseInfo(materialId);
  if (!info) {
    return [];
  }
  const summary: string[] = [];
  for (const r of info.usages.recipes) {
    summary.push(`${r.recipeName}（需×${r.qtyRequired}）`);
  }
  for (const q of info.usages.quests) {
    summary.push(`委托「${q.questName}」（需×${q.qtyRequired}）`);
  }
  for (const s of info.usages.skills) {
    summary.push(`技能试剂「${s.skillName}」`);
  }
  for (const p of info.usages.promotions) {
    summary.push(`进阶「${p.className}」（需×${p.qtyRequired}）`);
  }
  for (const tag of info.usages.tags) {
    summary.push(tag);
  }
  return summary;
}

function findReverseDropDetail(
  materialId: string,
  monsterId: string,
  slot: 'A' | 'B' | 'C',
): string {
  const info = getMaterialReverseInfo(materialId);
  const found = info?.sources.monsters.find(
    (entry) => entry.monsterId === monsterId && entry.slot === slot,
  );
  if (found) {
    return found.dropRateDetail;
  }
  return `Slot ${slot}`;
}

/**
 * 构建单个魔物的渐进式《生态图鉴》只读视图，直接关联 data/generated/reverse_index.json 与保底进度。
 * - Tier 0（未遭遇）：仅显示所属区域
 * - Tier 1（初次遭遇）：解锁名称、描述、生态位、栖息地
 * - Tier 2（击杀 >= 3）：解锁属性、弱点/机制、Slot A/B 掉落与反向索引用途
 * - Tier 3（击杀 >= 8）：解锁 Slot C 稀有掉落、刷新周期与实时保底进度
 */
export function buildMonsterCodexEntry(
  monsterId: string,
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  pityTracker: PityTracker,
): MonsterCodexView {
  const monster = getMonsterById(monsterId);
  const progress = codex[monsterId];
  const tier = getCodexUnlockTier(progress);
  const region = getRegionById(monster.regionId);
  const encounters = progress?.encounters ?? 0;
  const kills = progress?.kills ?? 0;

  let nextTierLabel: string | null = null;
  if (tier === 0) {
    nextTierLabel = '初次遭遇后解锁基础生态记录';
  } else if (tier === 1) {
    nextTierLabel = `再击杀 ${Math.max(1, CODEX_TIER2_KILLS - kills)} 次解锁弱点与 Slot A/B 掉落`;
  } else if (tier === 2) {
    nextTierLabel = `再击杀 ${Math.max(1, CODEX_TIER3_KILLS - kills)} 次解锁 Slot C 稀有掉落与保底进度`;
  }

  const slotABDrops: CodexDropDetail[] = [];
  if (tier >= 2) {
    for (const entry of monster.loot.slotA) {
      const mat = getMaterialById(entry.materialId);
      slotABDrops.push({
        slot: 'A',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'A'),
        usagesSummary: summarizeMaterialUsages(mat.id),
      });
    }
    for (const entry of monster.loot.slotB.entries) {
      const mat = getMaterialById(entry.materialId);
      slotABDrops.push({
        slot: 'B',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'B'),
        usagesSummary: summarizeMaterialUsages(mat.id),
      });
    }
  }

  const slotCDrops: CodexDropDetail[] = [];
  if (tier >= 3) {
    for (const entry of monster.loot.slotC) {
      const mat = getMaterialById(entry.materialId);
      const pityCount = getPityCount(pityTracker, monster.id, entry.materialId);
      slotCDrops.push({
        slot: 'C',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'C'),
        usagesSummary: summarizeMaterialUsages(mat.id),
        pityCount,
        pityThreshold: entry.pityThreshold,
        guaranteedNext: pityCount + 1 >= entry.pityThreshold,
      });
    }
  }

  return {
    monsterId: monster.id,
    tier,
    encounters,
    kills,
    nextTierLabel,
    displayName: tier >= 1 ? monster.name : '？？？未知魔物',
    regionName: region.name,
    nicheLabel: tier >= 1 ? monster.nicheLabel : null,
    description: tier >= 1 ? monster.description : null,
    habitatNodeNames:
      tier >= 1 ? monster.habitatNodeIds.map((nid) => getNodeById(nid).name) : [],
    stats:
      tier >= 2
        ? {
            hp: monster.stats.hp,
            atk: monster.stats.atk,
            def: monster.stats.def,
            spd: monster.stats.spd,
            initialArmorStacks: monster.initialArmorStacks,
          }
        : null,
    mechanicSummary: tier >= 2 ? monster.mechanicSummary : null,
    traits: tier >= 2 ? monster.traits : [],
    respawnCooldownDays: tier >= 3 ? monster.respawnCooldownDays : null,
    slotABDrops,
    slotCDrops,
    hasSlotC: monster.loot.slotC.length > 0,
  };
}

export function buildAllMonsterCodexEntries(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  pityTracker: PityTracker,
): readonly MonsterCodexView[] {
  return MONSTERS_DATA.map((monster) => buildMonsterCodexEntry(monster.id, codex, pityTracker));
}
