import { recordMonsterEncounter } from './codex/engine.ts';
import { createCombatState } from './combat/index.ts';
import {
  computePlayerStats,
  getClassGrowthTable,
  getCompanionById,
  getEquippedIdList,
  getMonsterById,
  getRegionById,
} from './data.ts';
import {
  applyMonsterKillToEcology,
  evolveAllRegionsEcology,
  generateDailyEcologyBriefings,
  getRegionPrimaryPredatorId,
  updateRegionEventsAndRoads,
} from './ecology/index.ts';
import { refreshDailyMarket, resolveUnlockedEquipmentTier } from './economy/index.ts';
import { getEquippedInstanceList } from './equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from './logs.ts';
import { syncStoryUnlocks } from './narrative/index.ts';
import { addFactionReputation, applyExpAndLevelUp } from './progression/index.ts';
import {
  recordQuestMonsterKill,
  syncQuestReadiness,
  syncTriggeredEmergencyQuests,
} from './quest/engine.ts';
import type { EngineActionOutcome, FactEvent, GameState } from './types.ts';

export const MORNING_HOUR = 8;

export interface WorldTickOptions {
  readonly targetHour?: number;
}

export interface WorldTickResultMeta {
  readonly fromDay: number;
  readonly toDay: number;
  readonly daysAdvanced: number;
}

/**
 * 跨日推进唯一总入口（纯函数、零副作用）：
 * 严格按固定顺序执行：
 *   1. 生态演进（4 层种群密度与重生冷却）
 *   2. 区域互斥事件与道路状态更新（OPEN / HAZARD / BLOCKED）
 *   3. 动态物价与每日限量库存刷新（含封路停补与稀缺修正）
 *   4. 公会紧急委托同步解锁与《每日生态简报》生成
 */
export function advanceWorldDay(
  state: GameState,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法推进世界日。', state, events: [] };
  }

  const fromDay = state.world.day;
  const nextDay = fromDay + 1;
  const nextHour =
    options?.targetHour !== undefined
      ? Math.max(0, Math.min(23, Math.floor(options.targetHour)))
      : MORNING_HOUR;

  // Step 1: 生态演进
  const evolved = evolveAllRegionsEcology(state.ecology, state.rng);

  // Step 2: 区域互斥事件与道路状态更新
  const roadPhase = updateRegionEventsAndRoads(
    evolved.ecology,
    state.world.edgeStatuses,
    nextDay,
  );

  // Step 3: 动态物价与库存刷新（同步刷新商行每日精选装备货架与盲盒）
  const marketPhase = refreshDailyMarket(
    state.market,
    roadPhase.ecology,
    roadPhase.edgeStatuses,
    nextDay,
    {
      maxTier: resolveUnlockedEquipmentTier(state),
      playerClassId: state.player.classId,
      rng: evolved.rng,
    },
  );

  const dayEvent: FactEvent = {
    turn: 0,
    type: 'WORLD_DAY_ADVANCED',
    actor: 'SYSTEM',
    message: `晨光越过灰棘堡城墙，世界进入第 ${nextDay} 日 ${String(nextHour).padStart(2, '0')}:00。`,
    payload: {
      fromDay,
      toDay: nextDay,
      hour: nextHour,
    },
  };

  const maxStamina = state.player.maxStamina ?? 12;
  const curStamina = state.player.stamina ?? maxStamina;
  const passiveStaminaRegen = state.world.currentNodeId === 'town_greythorn' ? 6 : 4;
  const nextStamina = Math.min(maxStamina, curStamina + passiveStaminaRegen);

  let workingState: GameState = {
    ...state,
    rng: marketPhase.rng ?? evolved.rng,
    player: {
      ...state.player,
      stamina: nextStamina,
      maxStamina,
    },
    world: {
      ...state.world,
      day: nextDay,
      hour: nextHour,
      edgeStatuses: roadPhase.edgeStatuses,
      shopDailyPurchased: {
        day: nextDay,
        materials: {},
        consumables: {},
      },
      nodeDailyGatherCounts: {},
      dailyWildChestClaimedCount: 0,
    },
    ecology: roadPhase.ecology,
    market: marketPhase.market,
  };

  // Step 4a: 公会紧急委托解锁/同步
  const questPhase = syncTriggeredEmergencyQuests(workingState);
  workingState = questPhase.state;

  // Step 4b: 生成 2–3 条《每日生态简报》
  const briefings = generateDailyEcologyBriefings(workingState);
  const briefingEvent: FactEvent = {
    turn: 0,
    type: 'DAILY_BRIEFING_GENERATED',
    actor: 'SYSTEM',
    message: `星环公会张贴了第 ${nextDay} 日《每日生态简报》（共 ${briefings.length} 条）。`,
    payload: {
      day: nextDay,
      count: briefings.length,
    },
  };

  const orderedEvents: FactEvent[] = [
    dayEvent,
    ...roadPhase.events,
    ...marketPhase.events,
    ...questPhase.events,
    briefingEvent,
  ];

  workingState = {
    ...workingState,
    dailyBriefings: briefings,
  };

  // questPhase.events 已经通过 syncTriggeredEmergencyQuests 写入了 logs，此处仅追加其余未落日志的事件
  const logsToAppend: FactEvent[] = [
    dayEvent,
    ...roadPhase.events,
    ...marketPhase.events,
    briefingEvent,
  ];
  workingState = appendFactLogs(workingState, logsToAppend);

  const storySynced = syncStoryUnlocks(workingState, { appendToLogs: true });
  workingState = storySynced.state;
  orderedEvents.push(...storySynced.events);

  if (workingState.activeCompanion) {
    const nextCompDays = workingState.activeCompanion.remainingDays - 1;
    const comp = getCompanionById(workingState.activeCompanion.companionId);
    if (nextCompDays <= 0) {
      const expireEvent: FactEvent = {
        turn: 0,
        type: 'COMPANION_EXPIRED',
        actor: 'SYSTEM',
        message: `🤝 酒馆同伴「${comp.name}」的 3 日同行契约已满期，在灰棘堡暂别离队。`,
        payload: { companionId: comp.id },
      };
      workingState = appendFactLogs(
        {
          ...workingState,
          activeCompanion: null,
        },
        [expireEvent],
      );
      orderedEvents.push(expireEvent);
    } else {
      workingState = {
        ...workingState,
        activeCompanion: {
          ...workingState.activeCompanion,
          remainingDays: nextCompDays,
        },
      };
    }
  }

  return {
    ok: true,
    state: workingState,
    events: orderedEvents,
    meta: {
      fromDay,
      toDay: nextDay,
      daysAdvanced: 1,
    },
  };
}

/**
 * 连续推进多个游戏日（供 100 天模拟测试与制作人调试抽屉使用）。
 */
export function advanceWorldDays(
  state: GameState,
  days: number,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  const safeDays = Math.max(0, Math.floor(days));
  if (safeDays === 0) {
    return {
      ok: true,
      state,
      events: [],
      meta: { fromDay: state.world.day, toDay: state.world.day, daysAdvanced: 0 },
    };
  }

  let current = state;
  const allEvents: FactEvent[] = [];
  for (let i = 0; i < safeDays; i += 1) {
    const res = advanceWorldDay(current, options);
    if (!res.ok) {
      return {
        ok: false,
        reason: res.reason,
        state: current,
        events: allEvents,
      };
    }
    current = res.state;
    allEvents.push(...res.events);
  }

  return {
    ok: true,
    state: current,
    events: allEvents,
    meta: {
      fromDay: state.world.day,
      toDay: current.world.day,
      daysAdvanced: safeDays,
    },
  };
}

/**
 * 制作人验收调试纯函数：模拟在指定野外区域连续清剿底层魔物（例如 5 只长耳岩兔），
 * 使底层生态密度骤降至 25 以下，便于在 1 分钟内观测次日外溢与封路连锁反应。
 */
export function debugSimulatePreyCull(
  state: GameState,
  regionId: string,
  kills = 5,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const preyId =
    region.monsterNiches.prey.find((id) => id === 'mon_rock_hare') ?? region.monsterNiches.prey[0];
  if (!preyId) {
    return { ok: false, reason: `区域「${region.name}」没有底层魔物。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.max(1, Math.min(10, Math.floor(kills)));
  for (let i = 0; i < count; i += 1) {
    const res = applyMonsterKillToEcology(working, preyId);
    working = res.state;
    events.push(...res.events);
  }

  const preyName = getMonsterById(preyId).name;
  const preyAfter = working.ecology[regionId]?.density.prey ?? 0;
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】已在「${region.name}」模拟清剿 ${count} 只「${preyName}」，当前底层生态密度降至 ${preyAfter}（< 25 将于次日触发掠食者饥饿外溢）。`,
    payload: { regionId, monsterId: preyId, kills: count, preyAfter },
  };
  working = appendFactLogs(working, [debugEvent]);

  return {
    ok: true,
    state: working,
    events: [...events, debugEvent],
  };
}

/**
 * 制作人验收调试纯函数：模拟指定区域中层掠食者激增至 84（>= 80 阈值），便于次日立即验证 BLOCKED 封路与断货联动。
 */
export function debugSimulatePredatorSurge(
  state: GameState,
  regionId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const eco = state.ecology[regionId];
  if (!eco) {
    return { ok: false, reason: `区域「${region.name}」无生态数据。`, state, events: [] };
  }

  const nextPredator = Math.max(84, eco.density.predator);
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】「${region.name}」中层掠食者密度激增至 ${nextPredator}（>= 80 将于次日立即触发商路封锁 BLOCKED）。`,
    payload: { regionId, predatorAfter: nextPredator },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      ecology: {
        ...state.ecology,
        [regionId]: {
          ...eco,
          density: {
            ...eco.density,
            predator: nextPredator,
          },
        },
      },
    },
    [debugEvent],
  );

  return { ok: true, state: nextState, events: [debugEvent] };
}

/**
 * 制作人验收调试纯函数：模拟清剿指定区域的 4 只中层掠食者（同步推进委托击杀进度与生态压制）。
 */
export function debugSimulatePredatorClearance(
  state: GameState,
  regionId: string,
  kills = 4,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const predatorId = getRegionPrimaryPredatorId(regionId);
  if (!predatorId) {
    return { ok: false, reason: `区域「${region.name}」没有中层掠食者。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.max(1, Math.min(10, Math.floor(kills)));
  for (let i = 0; i < count; i += 1) {
    const ecoRes = applyMonsterKillToEcology(working, predatorId);
    working = ecoRes.state;
    events.push(...ecoRes.events);

    const questRes = recordQuestMonsterKill(working, predatorId);
    working = questRes.state;
    events.push(...questRes.events);
  }

  const predName = getMonsterById(predatorId).name;
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】已在「${region.name}」模拟清剿 ${count} 只「${predName}」，已同步更新生态密度与疏通委托进度。`,
    payload: { regionId, monsterId: predatorId, kills: count },
  };
  working = appendFactLogs(working, [debugEvent]);

  return { ok: true, state: working, events: [...events, debugEvent] };
}

/**
 * M5 制作人验收调试纯函数：
 * 一键模拟升至 Lv.5 + 星环公会声望达「青铜」(100) + 发放「古代锻炉残片」×1（并补齐基础补给），
 * 便于快速验收赤铁矿谷 Boss 战与星环公会二转考核闭环。
 */
export function debugPreparePromotionExam(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }

  const events: FactEvent[] = [];
  let working = state;

  // 1. 升至 Lv.5
  const growthTable = getClassGrowthTable(working.player.classId);
  const lv5Entry = growthTable.find((g) => g.level === 5);
  const expNeeded = lv5Entry ? Math.max(0, lv5Entry.expRequired - working.player.exp) : 0;
  if (expNeeded > 0) {
    const levelRes = applyExpAndLevelUp(working.player, expNeeded);
    working = {
      ...working,
      player: levelRes.player,
    };
    events.push(...levelRes.events);
  }

  // 2. 星环公会声望提升至青铜门槛（>= 100）
  const currentAstralRep = working.reputation['faction_astral_ring'] ?? 0;
  if (currentAstralRep < 100) {
    const repRes = addFactionReputation(working, 'faction_astral_ring', 100 - currentAstralRep, {
      appendToLogs: false,
    });
    working = repRes.state;
    events.push(...repRes.events);
  }

  // 3. 补齐「古代锻炉残片」（幂等：仅不足 1 份时补发，防止反复点击刷钱）及测试补给与状态
  const curShards = working.player.inventory.materials['mat_ancient_forge_shard'] ?? 0;
  const nextMaterials =
    curShards < 1
      ? adjustRecordCount(working.player.inventory.materials, 'mat_ancient_forge_shard', 1 - curShards)
      : working.player.inventory.materials;
  const curSalve = working.player.inventory.consumables['cons_hemostatic_salve'] ?? 0;
  const curVial = working.player.inventory.consumables['cons_starmoss_vial'] ?? 0;
  let nextConsumables = working.player.inventory.consumables;
  if (curSalve < 3) {
    nextConsumables = adjustRecordCount(nextConsumables, 'cons_hemostatic_salve', 3 - curSalve);
  }
  if (curVial < 3) {
    nextConsumables = adjustRecordCount(nextConsumables, 'cons_starmoss_vial', 3 - curVial);
  }

  const stats = computePlayerStats(
    working.player.classId,
    working.player.level,
    getEquippedInstanceList(working.player),
  );

  const debugEvent: FactEvent = {
    turn: 0,
    type: 'GAME_STARTED',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已将 ${working.player.name} 提升至 Lv.${working.player.level}、星环公会声望达「青铜」（${working.reputation['faction_astral_ring'] ?? 0}），并发放「古代锻炉残片」×1 及满状态补给。`,
    payload: {
      level: working.player.level,
      astralRep: working.reputation['faction_astral_ring'] ?? 0,
      grantedMaterialId: 'mat_ancient_forge_shard',
    },
  };

  working = {
    ...working,
    player: {
      ...working.player,
      hp: stats.maxHp,
      ether: stats.maxEther,
      inventory: {
        ...working.player.inventory,
        materials: nextMaterials,
        consumables: nextConsumables,
      },
    },
  };
  working = appendFactLogs(working, [...events, debugEvent]);

  const synced = syncQuestReadiness(working);
  return {
    ok: true,
    state: synced.state,
    events: [...events, debugEvent, ...synced.events],
  };
}

/**
 * M5 制作人验收调试纯函数：
 * 快捷传送至崩塌竖井（gorge_shaft），清除领主重生冷却并立即进入「铁甲岩熊」Boss 战。
 */
export function debugStartBossEncounter(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '你已经在战斗中。', state, events: [] };
  }

  const boss = getMonsterById('mon_ironclad_bear');
  const equippedInstances = getEquippedInstanceList(state.player);
  const stats = computePlayerStats(state.player.classId, state.player.level, equippedInstances);

  // 清除铁甲岩熊冷却（若处于冷却期）并确保领主生态位为 100
  const prevGorgeEco = state.ecology['region_red_iron_gorge'];
  const nextEcology = prevGorgeEco
    ? {
        ...state.ecology,
        region_red_iron_gorge: {
          ...prevGorgeEco,
          density: {
            ...prevGorgeEco.density,
            lord: 100,
          },
          eliteRespawnDaysLeft: Object.fromEntries(
            Object.entries(prevGorgeEco.eliteRespawnDaysLeft).filter(
              ([id]) => id !== 'mon_ironclad_bear',
            ),
          ),
        },
      }
    : state.ecology;

  const combatState = createCombatState({
    classId: state.player.classId,
    level: state.player.level,
    monsterId: boss.id,
    equippedIds: getEquippedIdList(state.player.equipped),
    equippedInstances,
    initialCopper: state.player.copper,
    initialHp: stats.maxHp,
    initialEther: stats.maxEther,
    consumables: state.player.inventory.consumables,
    reagents: state.player.inventory.materials,
  });

  const debugBossEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已快捷抵达「崩塌竖井」并开启区域领主「${boss.name}」Boss 战（初始 4 层岩甲，蓄力重拍可破防打断）！`,
    payload: {
      nodeId: 'gorge_shaft',
      monsterId: boss.id,
      debugTriggered: true,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: stats.maxHp,
        ether: stats.maxEther,
      },
      world: {
        ...state.world,
        currentNodeId: 'gorge_shaft',
      },
      ecology: nextEcology,
      codex: recordMonsterEncounter(state.codex, boss.id),
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [debugBossEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [debugBossEvent],
  };
}
