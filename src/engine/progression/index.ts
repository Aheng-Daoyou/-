export * from './factions.ts';
export * from './promotion.ts';

import {
  computePlayerStats,
  getClassById,
  getClassGrowthTable,
} from '../data.ts';
import { getEquippedInstanceList } from '../equipment/instances.ts';
import type { FactEvent, MonsterData, PlayerState } from '../types.ts';

export interface LevelUpResult {
  readonly player: PlayerState;
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly leveledUp: boolean;
  readonly events: readonly FactEvent[];
}

/**
 * 计算考虑跨级经验衰减后的单只魔物经验产出（纯确定性函数）：
 * - 玩家等级 <= 魔物推荐等级 + 1：100%
 * - 高出 2 级：70%
 * - 高出 3 级：40%
 * - 高出 >= 4 级：15%（保底 1 EXP）
 */
export function computeAdjustedMonsterExp(playerLevel: number, monster: MonsterData): number {
  const baseExp = Math.max(1, Math.floor(monster.expReward));
  const recLevel = monster.recommendedLevel ?? 1;
  const diff = Math.floor(playerLevel) - recLevel;
  if (diff <= 1) return baseExp;
  if (diff === 2) return Math.max(1, Math.round(baseExp * 0.7));
  if (diff === 3) return Math.max(1, Math.round(baseExp * 0.4));
  return Math.max(1, Math.round(baseExp * 0.15));
}

/**
 * 纯函数经验结算与 Lv.1 ~ Lv.10 升级成长计算（基于 data/entities/classes.json）。
 * 升级时提升属性上限，并回复「新增上限差额 + 35% 新上限」的生命与星素（避免野外无脑永动机全满）。
 */
export function applyExpAndLevelUp(player: PlayerState, expGain: number): LevelUpResult {
  const safeGain = Math.max(0, Math.floor(expGain));
  if (safeGain === 0) {
    return {
      player,
      previousLevel: player.level,
      newLevel: player.level,
      leveledUp: false,
      events: [],
    };
  }

  const growthTable = getClassGrowthTable(player.classId);
  const newExp = player.exp + safeGain;
  let newLevel = player.level;

  for (const entry of growthTable) {
    if (entry.level > newLevel && newExp >= entry.expRequired) {
      newLevel = entry.level;
    }
  }

  if (newLevel === player.level) {
    return {
      player: {
        ...player,
        exp: newExp,
      },
      previousLevel: player.level,
      newLevel: player.level,
      leveledUp: false,
      events: [],
    };
  }

  const cls = getClassById(player.classId);
  const equippedInstances = getEquippedInstanceList(player);
  const prevStats = computePlayerStats(player.classId, player.level, equippedInstances);
  const newStats = computePlayerStats(player.classId, newLevel, equippedInstances);

  const hpGain = Math.max(0, newStats.maxHp - prevStats.maxHp) + Math.round(newStats.maxHp * 0.35);
  const etherGain =
    Math.max(0, newStats.maxEther - prevStats.maxEther) + Math.round(newStats.maxEther * 0.35);
  const nextHp = Math.min(newStats.maxHp, player.hp + hpGain);
  const nextEther = Math.min(newStats.maxEther, player.ether + etherGain);

  const levelUpEvent: FactEvent = {
    turn: 0,
    type: 'PLAYER_LEVELED_UP',
    actor: 'PLAYER',
    message: `升级！${player.name}（${cls.name}）提升至 Lv.${newLevel}（生命 ${newStats.maxHp} / 星素 ${newStats.maxEther} / ATK ${newStats.atk} / MATK ${newStats.matk} / DEF ${newStats.def} / SPD ${newStats.spd}），生命与星素得到提振。`,
    payload: {
      previousLevel: player.level,
      newLevel,
      exp: newExp,
      stats: {
        maxHp: newStats.maxHp,
        maxEther: newStats.maxEther,
        atk: newStats.atk,
        matk: newStats.matk,
        def: newStats.def,
        spd: newStats.spd,
      },
    },
  };

  return {
    player: {
      ...player,
      level: newLevel,
      exp: newExp,
      hp: nextHp,
      ether: nextEther,
    },
    previousLevel: player.level,
    newLevel,
    leveledUp: true,
    events: [levelUpEvent],
  };
}
