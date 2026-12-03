import { getMaterialById, getMonsterById, MONSTERS_DATA } from '../data.ts';
import {
  getPityCount,
  incrementPityCount,
  nextInt,
  pickWeighted,
  resetPityCount,
  rollChance,
  type PityTracker,
  type RngState,
  type WeightedCandidate,
} from '../rng.ts';
import type { FactEvent, MonsterData, MonsterLootSlotBEntry } from '../types.ts';
import type {
  LootDropItem,
  LootResolutionOptions,
  LootResolutionOutput,
  PityProgressRow,
  SlotCResolutionDetail,
} from './types.ts';

/**
 * 纯函数三层掉落结算：
 * - Slot A：100% 必掉基础槽
 * - Slot B：权重池槽（若本场触发破防击杀或携带生态追踪哨，则移除空槽权重）
 * - Slot C：独立稀有概率 + (monsterId, itemId) 持久保底计数（达阈值必出并清零）
 */
export function resolveLoot(
  monsterOrId: MonsterData | string,
  options: LootResolutionOptions,
  pityTracker: PityTracker,
  rng: RngState,
  turn = 0,
): LootResolutionOutput {
  const monster = typeof monsterOrId === 'string' ? getMonsterById(monsterOrId) : monsterOrId;
  const removeEmptySlot = Boolean(options.brokenKill || options.hasEcologyWhistle);

  let currentRng = rng;
  let currentPity = pityTracker;
  const drops: LootDropItem[] = [];
  const slotCDetails: SlotCResolutionDetail[] = [];

  // 铜币奖励
  const [copperReward, rngAfterCopper] = nextInt(
    currentRng,
    monster.copperReward.min,
    monster.copperReward.max,
  );
  currentRng = rngAfterCopper;

  // === Slot A：必掉基础槽 ===
  for (const entry of monster.loot.slotA) {
    const [qty, nextRng] = nextInt(currentRng, entry.minQty, entry.maxQty);
    currentRng = nextRng;
    const material = getMaterialById(entry.materialId);
    drops.push({
      slot: 'A',
      materialId: material.id,
      materialName: material.name,
      rarityLabel: material.rarityLabel,
      qty,
      triggeredPity: false,
    });
  }

  // === Slot B：权重池槽 ===
  let slotBRolledEmpty = false;
  const slotB = monster.loot.slotB;
  if (slotB.entries.length > 0) {
    const effectiveEmptyWeight = removeEmptySlot ? 0 : slotB.emptyWeight;
    const candidates: WeightedCandidate<MonsterLootSlotBEntry | null>[] = [];

    if (effectiveEmptyWeight > 0) {
      candidates.push({ item: null, weight: effectiveEmptyWeight });
    }
    for (const entry of slotB.entries) {
      candidates.push({ item: entry, weight: entry.weight });
    }

    const [picked, rngAfterPick] = pickWeighted(currentRng, candidates);
    currentRng = rngAfterPick;

    if (picked === null) {
      slotBRolledEmpty = true;
    } else {
      const [qty, rngAfterQty] = nextInt(currentRng, picked.minQty, picked.maxQty);
      currentRng = rngAfterQty;
      const material = getMaterialById(picked.materialId);
      drops.push({
        slot: 'B',
        materialId: material.id,
        materialName: material.name,
        rarityLabel: material.rarityLabel,
        qty,
        triggeredPity: false,
      });
    }

    // 势力白银权益（如星环公会「银翼讨伐官」额外掉落判定 +10%）
    const extraChance = options.extraSlotBRollChance ?? 0;
    if (extraChance > 0) {
      const [bonusTriggered, rngAfterBonusRoll] = rollChance(currentRng, extraChance);
      currentRng = rngAfterBonusRoll;
      if (bonusTriggered) {
        const bonusCandidates: WeightedCandidate<MonsterLootSlotBEntry>[] = slotB.entries.map(
          (entry) => ({ item: entry, weight: entry.weight }),
        );
        const [bonusPicked, rngAfterBonusPick] = pickWeighted(currentRng, bonusCandidates);
        currentRng = rngAfterBonusPick;
        if (bonusPicked) {
          const [bonusQty, rngAfterBonusQty] = nextInt(
            currentRng,
            bonusPicked.minQty,
            bonusPicked.maxQty,
          );
          currentRng = rngAfterBonusQty;
          const bonusMat = getMaterialById(bonusPicked.materialId);
          drops.push({
            slot: 'B',
            materialId: bonusMat.id,
            materialName: bonusMat.name,
            rarityLabel: bonusMat.rarityLabel,
            qty: bonusQty,
            triggeredPity: false,
          });
        }
      }
    }
  }

  // === Slot C：独立稀有概率 + 保底计数 ===
  for (const entry of monster.loot.slotC) {
    const material = getMaterialById(entry.materialId);
    const pityBefore = getPityCount(currentPity, monster.id, entry.materialId);
    const isPityGuaranteed = pityBefore + 1 >= entry.pityThreshold;

    let dropped = false;
    let triggeredPity = false;

    if (isPityGuaranteed) {
      dropped = true;
      triggeredPity = true;
    } else {
      const [rolled, rngAfterRoll] = rollChance(currentRng, entry.baseChance);
      currentRng = rngAfterRoll;
      dropped = rolled;
    }

    let qty = 0;
    let pityAfter = pityBefore;

    if (dropped) {
      const [rolledQty, rngAfterQty] = nextInt(currentRng, entry.minQty, entry.maxQty);
      currentRng = rngAfterQty;
      qty = rolledQty;
      currentPity = resetPityCount(currentPity, monster.id, entry.materialId);
      pityAfter = 0;

      drops.push({
        slot: 'C',
        materialId: material.id,
        materialName: material.name,
        rarityLabel: material.rarityLabel,
        qty,
        triggeredPity,
      });
    } else {
      currentPity = incrementPityCount(currentPity, monster.id, entry.materialId);
      pityAfter = pityBefore + 1;
    }

    slotCDetails.push({
      materialId: material.id,
      materialName: material.name,
      dropped,
      qty,
      baseChance: entry.baseChance,
      pityBefore,
      pityAfter,
      pityThreshold: entry.pityThreshold,
      triggeredPity,
    });
  }

  const dropText = drops
    .map(
      (d) =>
        `[Slot ${d.slot}] ${d.materialName}×${d.qty}${d.triggeredPity ? '（保底必出！）' : ''}`,
    )
    .join('、');

  const expReward = options.expRewardOverride ?? monster.expReward;
  const lootEvent: FactEvent = {
    turn,
    type: 'LOOT_RESOLVED',
    actor: 'SYSTEM',
    message: `战利品结算（+${expReward} EXP，+${copperReward} 铜币）：${dropText || '无材料掉落'}。`,
    payload: {
      monsterId: monster.id,
      expReward,
      copperReward,
      slotBEmptyRemoved: removeEmptySlot,
      slotBRolledEmpty,
      drops,
      slotCDetails,
    },
  };

  return {
    result: {
      monsterId: monster.id,
      monsterName: monster.name,
      expReward,
      copperReward,
      drops,
      slotBEmptyRemoved: removeEmptySlot,
      slotBRolledEmpty,
      slotCDetails,
    },
    pityTracker: currentPity,
    rng: currentRng,
    events: [lootEvent],
  };
}

/**
 * 列出所有配置了 Slot C 稀有掉落的魔物与当前保底计数进度（供 UI 与测试读取）。
 */
export function getAllPityProgress(pityTracker: PityTracker): readonly PityProgressRow[] {
  const rows: PityProgressRow[] = [];
  for (const monster of MONSTERS_DATA) {
    for (const entry of monster.loot.slotC) {
      const material = getMaterialById(entry.materialId);
      const pityCount = getPityCount(pityTracker, monster.id, entry.materialId);
      rows.push({
        monsterId: monster.id,
        monsterName: monster.name,
        materialId: material.id,
        materialName: material.name,
        baseChance: entry.baseChance,
        pityCount,
        pityThreshold: entry.pityThreshold,
        guaranteedNext: pityCount + 1 >= entry.pityThreshold,
      });
    }
  }
  return rows;
}
