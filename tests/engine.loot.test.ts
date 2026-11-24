import { describe, expect, it } from 'vitest';
import {
  createPityTracker,
  createRngState,
  getAllPityProgress,
  getMonsterById,
  getPityCount,
  MONSTERS_DATA,
  resolveLoot,
  setPityCount,
} from '../src/engine/index.ts';

describe('M2 三层掉落与保底引擎（src/engine/loot）', () => {
  it('1000 次模拟：所有 7 种魔物 Slot A 必须 100% 必掉且数量落在配置区间内', () => {
    for (const monster of MONSTERS_DATA) {
      let rng = createRngState(`slot-a-${monster.id}`);
      let pity = createPityTracker();

      for (let i = 0; i < 1000; i += 1) {
        const out = resolveLoot(monster, { brokenKill: false }, pity, rng);
        rng = out.rng;
        pity = out.pityTracker;

        const slotADrops = out.result.drops.filter((d) => d.slot === 'A');
        expect(slotADrops).toHaveLength(monster.loot.slotA.length);

        for (const expected of monster.loot.slotA) {
          const found = slotADrops.find((d) => d.materialId === expected.materialId);
          expect(found).toBeDefined();
          expect(found!.qty).toBeGreaterThanOrEqual(expected.minQty);
          expect(found!.qty).toBeLessThanOrEqual(expected.maxQty);
        }
      }
    }
  });

  it('1000 次模拟：破防击杀（brokenKill: true）必须 100% 移除 Slot B 空槽权重', () => {
    const beetle = getMonsterById('mon_moss_beetle'); // emptyWeight: 65, starmoss weight: 35
    let rngNormal = createRngState('slot-b-normal');
    let rngBroken = createRngState('slot-b-broken');
    let pityNormal = createPityTracker();
    let pityBroken = createPityTracker();

    let normalEmptyCount = 0;
    let brokenEmptyCount = 0;
    let brokenSlotBDropCount = 0;

    for (let i = 0; i < 1000; i += 1) {
      const normalOut = resolveLoot(beetle, { brokenKill: false }, pityNormal, rngNormal);
      rngNormal = normalOut.rng;
      pityNormal = normalOut.pityTracker;
      if (normalOut.result.slotBRolledEmpty) {
        normalEmptyCount += 1;
      }

      const brokenOut = resolveLoot(beetle, { brokenKill: true }, pityBroken, rngBroken);
      rngBroken = brokenOut.rng;
      pityBroken = brokenOut.pityTracker;
      expect(brokenOut.result.slotBEmptyRemoved).toBe(true);
      expect(brokenOut.result.slotBRolledEmpty).toBe(false);
      if (brokenOut.result.slotBRolledEmpty) {
        brokenEmptyCount += 1;
      }
      if (brokenOut.result.drops.some((d) => d.slot === 'B')) {
        brokenSlotBDropCount += 1;
      }
    }

    // 常规击杀 65% 空槽权重在 1000 次中应有大量空槽（大致 580~720 次）
    expect(normalEmptyCount).toBeGreaterThan(500);
    expect(normalEmptyCount).toBeLessThan(800);

    // 破防击杀 1000 次全出 Slot B，0 次轮空
    expect(brokenEmptyCount).toBe(0);
    expect(brokenSlotBDropCount).toBe(1000);
  });

  it('1000 次模拟：Slot C 达阈值必触发保底并清零（棘角古鹿 4 次保底 / 铁甲岩熊双 3 次保底 / 噬矿地鼠 7 次保底）', () => {
    const monstersWithSlotC = MONSTERS_DATA.filter((m) => m.loot.slotC.length > 0);
    expect(monstersWithSlotC.length).toBeGreaterThanOrEqual(4);

    for (const monster of monstersWithSlotC) {
      let rng = createRngState(`slot-c-sim-${monster.id}`);
      let pity = createPityTracker();

      const consecutiveMisses = new Map<string, number>();
      const maxGapObserved = new Map<string, number>();
      const pityTriggerCount = new Map<string, number>();
      const totalDrops = new Map<string, number>();

      for (const entry of monster.loot.slotC) {
        consecutiveMisses.set(entry.materialId, 0);
        maxGapObserved.set(entry.materialId, 0);
        pityTriggerCount.set(entry.materialId, 0);
        totalDrops.set(entry.materialId, 0);
      }

      for (let i = 0; i < 1000; i += 1) {
        const out = resolveLoot(monster, { brokenKill: false }, pity, rng);
        rng = out.rng;
        pity = out.pityTracker;

        for (const detail of out.result.slotCDetails) {
          const id = detail.materialId;
          if (detail.dropped) {
            // 只要掉落，无论概率命中还是保底触发，保底计数必须清零
            expect(detail.pityAfter).toBe(0);
            expect(getPityCount(pity, monster.id, id)).toBe(0);
            totalDrops.set(id, (totalDrops.get(id) ?? 0) + 1);
            if (detail.triggeredPity) {
              pityTriggerCount.set(id, (pityTriggerCount.get(id) ?? 0) + 1);
            }
            consecutiveMisses.set(id, 0);
          } else {
            const misses = (consecutiveMisses.get(id) ?? 0) + 1;
            consecutiveMisses.set(id, misses);
            maxGapObserved.set(id, Math.max(maxGapObserved.get(id) ?? 0, misses));
            expect(detail.pityAfter).toBe(detail.pityBefore + 1);
            // 连续未出次数严格小于阈值（意味着第 threshold 次必出）
            expect(misses).toBeLessThan(detail.pityThreshold);
            expect(detail.pityAfter).toBeLessThan(detail.pityThreshold);
          }
        }
      }

      for (const entry of monster.loot.slotC) {
        const id = entry.materialId;
        // 1000 次击杀内至少应掉落 floor(1000 / pityThreshold) 次
        expect(totalDrops.get(id)!).toBeGreaterThanOrEqual(Math.floor(1000 / entry.pityThreshold));
        expect(pityTriggerCount.get(id)!).toBeGreaterThan(0);
        expect(maxGapObserved.get(id)!).toBeLessThan(entry.pityThreshold);
      }
    }
  });

  it('保底边界精确测试：棘角古鹿累计 3 次未出时，第 4 次必定触发保底掉落「棘角枝杈」并清零', () => {
    const stag = getMonsterById('mon_thorn_stag');
    const initialPity = setPityCount(
      createPityTracker(),
      'mon_thorn_stag',
      'mat_thorn_antler_branch',
      3,
    );

    const progressBefore = getAllPityProgress(initialPity).find(
      (r) => r.monsterId === 'mon_thorn_stag' && r.materialId === 'mat_thorn_antler_branch',
    );
    expect(progressBefore?.guaranteedNext).toBe(true);

    const out = resolveLoot(stag, { brokenKill: false }, initialPity, createRngState(12345));

    // 原 PityTracker 不可变
    expect(getPityCount(initialPity, 'mon_thorn_stag', 'mat_thorn_antler_branch')).toBe(3);

    const slotCDrop = out.result.drops.find(
      (d) => d.slot === 'C' && d.materialId === 'mat_thorn_antler_branch',
    );
    expect(slotCDrop).toBeDefined();
    expect(slotCDrop?.triggeredPity).toBe(true);
    expect(slotCDrop?.qty).toBe(1);

    // 清零验证
    expect(getPityCount(out.pityTracker, 'mon_thorn_stag', 'mat_thorn_antler_branch')).toBe(0);
    expect(out.result.slotCDetails[0]).toMatchObject({
      pityBefore: 3,
      pityAfter: 0,
      pityThreshold: 4,
      triggeredPity: true,
      dropped: true,
    });
  });

  it('固定 Seed 的掉落结算结果应完全可复现', () => {
    const bear = getMonsterById('mon_ironclad_bear');
    const outA = resolveLoot(bear, { brokenKill: true }, createPityTracker(), createRngState(8888));
    const outB = resolveLoot(bear, { brokenKill: true }, createPityTracker(), createRngState(8888));

    expect(outA).toEqual(outB);
  });
});
