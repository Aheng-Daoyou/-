export * from './factions.ts';
export * from './promotion.ts';

import {
  computePlayerStats,
  getClassById,
  getClassGrowthTable,
  getEquippedIdList,
} from '../data.ts';
import type { FactEvent, PlayerState } from '../types.ts';

export interface LevelUpResult {
  readonly player: PlayerState;
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly leveledUp: boolean;
  readonly events: readonly FactEvent[];
}

/**
 * 纯函数经验结算与 Lv.1 ~ Lv.6 升级成长计算（基于 data/entities/classes.json）。
 * 升级时自动刷新上限并将当前生命与星素恢复至新上限。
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
  const equippedIds = getEquippedIdList(player.equipped);
  const newStats = computePlayerStats(player.classId, newLevel, equippedIds);

  const levelUpEvent: FactEvent = {
    turn: 0,
    type: 'PLAYER_LEVELED_UP',
    actor: 'PLAYER',
    message: `升级！${player.name}（${cls.name}）提升至 Lv.${newLevel}（生命 ${newStats.maxHp} / 星素 ${newStats.maxEther} / ATK ${newStats.atk} / MATK ${newStats.matk} / DEF ${newStats.def} / SPD ${newStats.spd}），状态已回满。`,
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
      hp: newStats.maxHp,
      ether: newStats.maxEther,
    },
    previousLevel: player.level,
    newLevel,
    leveledUp: true,
    events: [levelUpEvent],
  };
}
