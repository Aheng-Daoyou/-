import { recordMonsterEncounter } from './codex/engine.ts';
import { computePlayerStats, getClassGrowthTable, getMonsterById, getRegionById } from './data.ts';
import { applyMonsterKillToEcology, getRegionPrimaryPredatorId } from './ecology/index.ts';
import { getEquippedInstanceList } from './equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from './logs.ts';
import { syncStoryUnlocks } from './narrative/index.ts';
import { addFactionReputation, applyExpAndLevelUp } from './progression/index.ts';
import { recordQuestMonsterKill, syncQuestReadiness } from './quest/engine.ts';
import type { EngineActionOutcome, FactEvent, GameState } from './types.ts';
import { buildWildernessCombatState } from './world/engine.ts';

function getDebugBlockReason(state: GameState, combatReason = '战斗中无法执行调试指令。'): string | null {
  if (state.pendingWildEvent) return '请先处理当前的荒野奇遇抉择。';
  if (state.activeCombat) return combatReason;
  return null;
}

function findDebugRegion(regionId: string) {
  try {
    return getRegionById(regionId);
  } catch {
    return null;
  }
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
  const blocked = getDebugBlockReason(state);
  if (blocked) return { ok: false, reason: blocked, state, events: [] };
  if (!Number.isFinite(kills) || kills < 1) {
    return { ok: false, reason: '清剿数量必须为至少 1 的有限数字。', state, events: [] };
  }
  const region = findDebugRegion(regionId);
  if (!region) return { ok: false, reason: `未知区域「${regionId}」。`, state, events: [] };
  const preyId =
    region.monsterNiches.prey.find((id) => id === 'mon_rock_hare') ?? region.monsterNiches.prey[0];
  if (!preyId) {
    return { ok: false, reason: `区域「${region.name}」没有底层魔物。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.min(10, Math.floor(kills));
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
  const blocked = getDebugBlockReason(state);
  if (blocked) return { ok: false, reason: blocked, state, events: [] };
  const region = findDebugRegion(regionId);
  if (!region) return { ok: false, reason: `未知区域「${regionId}」。`, state, events: [] };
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
  const blocked = getDebugBlockReason(state);
  if (blocked) return { ok: false, reason: blocked, state, events: [] };
  if (!Number.isFinite(kills) || kills < 1) {
    return { ok: false, reason: '清剿数量必须为至少 1 的有限数字。', state, events: [] };
  }
  const region = findDebugRegion(regionId);
  if (!region) return { ok: false, reason: `未知区域「${regionId}」。`, state, events: [] };
  const predatorId = getRegionPrimaryPredatorId(regionId);
  if (!predatorId) {
    return { ok: false, reason: `区域「${region.name}」没有中层掠食者。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.min(10, Math.floor(kills));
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
  const blocked = getDebugBlockReason(state);
  if (blocked) return { ok: false, reason: blocked, state, events: [] };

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
  const grantedShardQty = Math.max(0, 1 - curShards);
  const nextMaterials =
    grantedShardQty > 0
      ? adjustRecordCount(working.player.inventory.materials, 'mat_ancient_forge_shard', grantedShardQty)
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
    type: 'DEBUG_ACTION',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已将 ${working.player.name} 提升至 Lv.${working.player.level}、星环公会声望达「青铜」（${working.reputation['faction_astral_ring'] ?? 0}）${grantedShardQty > 0 ? '；补发「古代锻炉残片」×1' : '；已持有「古代锻炉残片」'}，并补齐状态与基础补给。`,
    payload: {
      level: working.player.level,
      astralRep: working.reputation['faction_astral_ring'] ?? 0,
      grantedMaterialId: 'mat_ancient_forge_shard',
      grantedMaterialQty: grantedShardQty,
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

  const questSynced = syncQuestReadiness(working);
  const storySynced = syncStoryUnlocks(questSynced.state, { appendToLogs: true });
  return {
    ok: true,
    state: storySynced.state,
    events: [...events, debugEvent, ...questSynced.events, ...storySynced.events],
  };
}

/**
 * M5 制作人验收调试纯函数：
 * 快捷传送至崩塌竖井（gorge_shaft），清除领主重生冷却并立即进入「铁甲岩熊」Boss 战。
 */
export function debugStartBossEncounter(state: GameState): EngineActionOutcome {
  const blocked = getDebugBlockReason(state, '你已经在战斗中。');
  if (blocked) return { ok: false, reason: blocked, state, events: [] };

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

  const nodeId = 'gorge_shaft';
  const prepared: GameState = {
    ...state,
    player: { ...state.player, hp: stats.maxHp, ether: stats.maxEther },
    world: { ...state.world, currentNodeId: nodeId },
    visitedNodeIds: state.visitedNodeIds.includes(nodeId)
      ? state.visitedNodeIds
      : [...state.visitedNodeIds, nodeId],
    ecology: nextEcology,
  };
  const combatState = buildWildernessCombatState(prepared, { monsterId: boss.id });

  const debugBossEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已快捷抵达「崩塌竖井」并开启区域领主「${boss.name}」Boss 战（初始 ${boss.initialArmorStacks} 层岩甲，蓄力重拍可破防打断）！`,
    payload: {
      nodeId,
      monsterId: boss.id,
      debugTriggered: true,
    },
  };

  const nextState = appendFactLogs(
    {
      ...prepared,
      codex: recordMonsterEncounter(state.codex, boss.id),
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [debugBossEvent],
  );

  const storySynced = syncStoryUnlocks(nextState, { appendToLogs: true });
  return {
    ok: true,
    state: storySynced.state,
    events: [debugBossEvent, ...storySynced.events],
  };
}
