import { recordMonsterEncounter, recordMonsterKill } from '../codex/engine.ts';
import {
  canExecuteAction,
  createCombatState,
  resolveCombatTurn,
  type CombatAction,
} from '../combat/index.ts';
import {
  computePlayerStats,
  CURRENT_SCHEMA_VERSION,
  EDGES_DATA,
  FACTIONS_DATA,
  findConnectingEdge,
  getAdjacentConnections,
  getClassById,
  getConsumableById,
  getEquippedIdList,
  getMaterialById,
  getMonsterById,
  getNodeById,
  MARKET_RULES_DATA,
} from '../data.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { resolveLoot } from '../loot/index.ts';
import { applyExpAndLevelUp } from '../progression/index.ts';
import {
  createInitialQuestStates,
  recordQuestMonsterKill,
  syncQuestReadiness,
} from '../quest/engine.ts';
import {
  createPityTracker,
  createRngState,
  nextInt,
  pickWeighted,
  rollChance,
  type WeightedCandidate,
} from '../rng.ts';
import type {
  EdgeStatus,
  EngineActionOutcome,
  FactEvent,
  GameState,
  WorldState,
} from '../types.ts';
import type {
  CreateNewGameOptions,
  GatherDropSummary,
  GatherResultMeta,
  ReturnToTownResultMeta,
  ShortestPathPlan,
  TravelResultMeta,
} from './types.ts';

export const STARTING_NODE_ID = 'town_greythorn';
export const STARTING_COPPER = 100;
export const STARTING_HOUR = 8;

function advanceWorldClock(world: WorldState, hours: number): WorldState {
  const safeHours = Math.max(0, Math.floor(hours));
  if (safeHours === 0) {
    return world;
  }
  const totalHours = world.hour + safeHours;
  const daysPassed = Math.floor(totalHours / 24);
  const nextDay = world.day + daysPassed;
  const nextHour = totalHours % 24;

  return {
    ...world,
    day: nextDay,
    hour: nextHour,
    shopDailyPurchased:
      nextDay !== world.day
        ? { day: nextDay, materials: {}, consumables: {} }
        : world.shopDailyPurchased,
  };
}

export function formatWorldClock(day: number, hour: number): string {
  const hh = String(hour).padStart(2, '0');
  const period =
    hour >= 5 && hour < 11
      ? '清晨'
      : hour >= 11 && hour < 14
        ? '正午'
        : hour >= 14 && hour < 18
          ? '午后'
          : hour >= 18 && hour < 22
            ? '傍晚'
            : '深夜';
  return `第 ${day} 日 ${hh}:00（${period}）`;
}

/**
 * 创建全新的 M3 开局游戏状态：
 * - 位于灰棘堡（town_greythorn），第 1 日 08:00
 * - 全部 6 条道路处于畅通（OPEN），静态生态与固定物价
 * - 赠送初始旅费 100 铜币与 2 份止血草膏、1 份星苔微光瓶
 */
export function createNewGameState(options: CreateNewGameOptions): GameState {
  const trimmedName = options.playerName.trim() || '无名开拓者';
  const cls = getClassById(options.classId);
  if (cls.tier !== 1) {
    throw new Error(`开局只能选择基础职业，收到：${options.classId}`);
  }

  const baseStats = computePlayerStats(cls.id, 1, []);
  const edgeStatuses: Record<string, EdgeStatus> = {};
  for (const edge of EDGES_DATA) {
    edgeStatuses[edge.id] = 'OPEN';
  }

  const reputation: Record<string, number> = {};
  for (const faction of FACTIONS_DATA) {
    reputation[faction.id] = 0;
  }

  const startEvent: FactEvent = {
    turn: 0,
    type: 'GAME_STARTED',
    actor: 'SYSTEM',
    message: `欢迎来到灰棘堡，${trimmedName}（${cls.name} Lv.1）！星环公会已为你登记开拓者身份，行囊内配有基础补给与 ${STARTING_COPPER} 铜币旅费。`,
    payload: {
      playerName: trimmedName,
      classId: cls.id,
    },
  };

  const initialState: GameState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    player: {
      name: trimmedName,
      classId: cls.id,
      level: 1,
      exp: 0,
      hp: baseStats.maxHp,
      ether: baseStats.maxEther,
      copper: STARTING_COPPER,
      equipped: {
        WEAPON: null,
        ARMOR: null,
        ACCESSORY: null,
      },
      inventory: {
        materials: {},
        consumables: {
          cons_hemostatic_salve: 2,
          cons_starmoss_vial: 1,
        },
        equipment: {},
      },
    },
    world: {
      day: 1,
      hour: STARTING_HOUR,
      currentNodeId: STARTING_NODE_ID,
      edgeStatuses,
      shopDailyPurchased: {
        day: 1,
        materials: {},
        consumables: {},
      },
    },
    quests: createInitialQuestStates(),
    reputation,
    codex: {},
    pityTracker: createPityTracker(),
    rng: createRngState(options.seed ?? `kalain-${trimmedName}-${cls.id}`),
    activeCombat: null,
    lastCombatLoot: null,
    nextLogId: 1,
    logs: [],
  };

  return appendFactLogs(initialState, [startEvent]);
}

/**
 * 沿相邻道路移动到目标节点，按 edges.json 的 travelHours 推进游戏内时间。
 */
export function travelToNode(
  state: GameState,
  targetNodeId: string,
): EngineActionOutcome<TravelResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法移动。', state, events: [] };
  }

  if (state.world.currentNodeId === targetNodeId) {
    return { ok: false, reason: '你已经位于该节点。', state, events: [] };
  }

  const edge = findConnectingEdge(state.world.currentNodeId, targetNodeId);
  if (!edge) {
    return { ok: false, reason: '目标地点与当前位置没有直连道路。', state, events: [] };
  }

  const edgeStatus = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
  if (edgeStatus === 'BLOCKED') {
    return { ok: false, reason: '该道路目前被封锁，无法通行。', state, events: [] };
  }

  const fromNode = getNodeById(state.world.currentNodeId);
  const toNode = getNodeById(targetNodeId);
  const nextWorld: WorldState = {
    ...advanceWorldClock(state.world, edge.travelHours),
    currentNodeId: toNode.id,
  };

  const event: FactEvent = {
    turn: 0,
    type: 'TRAVEL_MOVED',
    actor: 'PLAYER',
    message: `从「${fromNode.name}」出发，耗时 ${edge.travelHours} 小时抵达「${toNode.name}」（${formatWorldClock(nextWorld.day, nextWorld.hour)}）。`,
    payload: {
      edgeId: edge.id,
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      world: nextWorld,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
      day: nextWorld.day,
      hour: nextWorld.hour,
    },
  };
}

/**
 * 纯函数：使用 Dijkstra 算法计算两点间仅经由畅通道路（非 BLOCKED）的最短耗时路径。
 */
export function findShortestPath(
  fromNodeId: string,
  toNodeId: string,
  edgeStatuses?: Readonly<Record<string, EdgeStatus>>,
): ShortestPathPlan | null {
  // 校验节点是否存在
  getNodeById(fromNodeId);
  getNodeById(toNodeId);

  if (fromNodeId === toNodeId) {
    return {
      fromNodeId,
      toNodeId,
      nodeIds: [fromNodeId],
      edgeIds: [],
      totalHours: 0,
      steps: 0,
    };
  }

  const dist = new Map<string, number>([[fromNodeId, 0]]);
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, string>();
  const visited = new Set<string>();

  while (true) {
    let currentId: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const [nodeId, d] of dist.entries()) {
      if (!visited.has(nodeId) && d < bestDist) {
        bestDist = d;
        currentId = nodeId;
      }
    }

    if (currentId === null) {
      break;
    }
    if (currentId === toNodeId) {
      break;
    }

    visited.add(currentId);

    for (const { edge, targetNode } of getAdjacentConnections(currentId)) {
      if (visited.has(targetNode.id)) {
        continue;
      }
      const status = edgeStatuses?.[edge.id] ?? edge.defaultStatus;
      if (status === 'BLOCKED') {
        continue;
      }
      const nextDist = bestDist + edge.travelHours;
      const existing = dist.get(targetNode.id);
      if (existing === undefined || nextDist < existing) {
        dist.set(targetNode.id, nextDist);
        prevNode.set(targetNode.id, currentId);
        prevEdge.set(targetNode.id, edge.id);
      }
    }
  }

  const totalHours = dist.get(toNodeId);
  if (totalHours === undefined) {
    return null;
  }

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  let cursor: string | undefined = toNodeId;
  while (cursor !== undefined) {
    nodeIds.push(cursor);
    const edgeId = prevEdge.get(cursor);
    if (edgeId) {
      edgeIds.push(edgeId);
    }
    cursor = prevNode.get(cursor);
  }
  nodeIds.reverse();
  edgeIds.reverse();

  return {
    fromNodeId,
    toNodeId,
    nodeIds,
    edgeIds,
    totalHours,
    steps: edgeIds.length,
  };
}

/**
 * 沿最短畅通道路一键返回灰棘堡，累加全程各段道路耗时并推进游戏内时间。
 */
export function travelShortestPathToTown(
  state: GameState,
): EngineActionOutcome<ReturnToTownResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法返回灰棘堡。', state, events: [] };
  }

  if (state.world.currentNodeId === STARTING_NODE_ID) {
    return { ok: false, reason: '你已经位于灰棘堡。', state, events: [] };
  }

  const plan = findShortestPath(
    state.world.currentNodeId,
    STARTING_NODE_ID,
    state.world.edgeStatuses,
  );
  if (!plan) {
    return { ok: false, reason: '通往灰棘堡的道路当前受阻，无法沿路返回。', state, events: [] };
  }

  const fromNode = getNodeById(state.world.currentNodeId);
  const toNode = getNodeById(STARTING_NODE_ID);
  const viaNames = plan.nodeIds.slice(1, -1).map((id) => getNodeById(id).name);
  const viaText = viaNames.length > 0 ? `经由「${viaNames.join(' → ')}」` : '';

  const nextWorld: WorldState = {
    ...advanceWorldClock(state.world, plan.totalHours),
    currentNodeId: toNode.id,
  };

  const event: FactEvent = {
    turn: 0,
    type: 'TRAVEL_MOVED',
    actor: 'PLAYER',
    message: `从「${fromNode.name}」出发，${viaText}沿路返回「${toNode.name}」，共耗时 ${plan.totalHours} 小时（${formatWorldClock(nextWorld.day, nextWorld.hour)}）。`,
    payload: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      routeNodeIds: [...plan.nodeIds],
      edgeIds: [...plan.edgeIds],
      travelHours: plan.totalHours,
      steps: plan.steps,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      world: nextWorld,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: plan.totalHours,
      day: nextWorld.day,
      hour: nextWorld.hour,
      routeNodeIds: plan.nodeIds,
      steps: plan.steps,
    },
  };
}

/**
 * 在当前包含 gatherSources 的野外节点执行采集（耗时 1 小时）。
 */
export function gatherAtCurrentNode(state: GameState): EngineActionOutcome<GatherResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法采集。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.gatherSources.length === 0) {
    return { ok: false, reason: `「${node.name}」没有可采集的矿脉或植物资源。`, state, events: [] };
  }

  let currentRng = state.rng;
  let nextMaterials = state.player.inventory.materials;
  const drops: GatherDropSummary[] = [];

  for (const source of node.gatherSources) {
    const [hit, rngAfterRoll] = rollChance(currentRng, source.baseChance);
    currentRng = rngAfterRoll;
    if (!hit) {
      continue;
    }
    const [qty, rngAfterQty] = nextInt(currentRng, source.minQty, source.maxQty);
    currentRng = rngAfterQty;
    const mat = getMaterialById(source.materialId);
    nextMaterials = adjustRecordCount(nextMaterials, mat.id, qty);
    drops.push({
      materialId: mat.id,
      materialName: mat.name,
      qty,
    });
  }

  const nextWorld = advanceWorldClock(state.world, 1);
  const summaryText =
    drops.length > 0
      ? drops.map((d) => `${d.materialName}×${d.qty}`).join('、')
      : '未能发现成熟素材，空手而归';

  const event: FactEvent = {
    turn: 0,
    type: 'GATHER_EXECUTED',
    actor: 'PLAYER',
    message: `在「${node.name}」采集 1 小时：${drops.length > 0 ? `收获 ${summaryText}` : summaryText}。`,
    payload: {
      nodeId: node.id,
      drops,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: currentRng,
    world: nextWorld,
    player: {
      ...state.player,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
  };
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...synced.events],
    meta: {
      nodeId: node.id,
      nodeName: node.name,
      drops,
    },
  };
}

/**
 * 在当前野外节点搜寻遇敌（耗时 1 小时），按节点 encounterPool 权重抽选魔物并直接启动 M2 战斗引擎。
 */
export function exploreEncounter(state: GameState): EngineActionOutcome<{ readonly monsterId: string }> {
  if (state.activeCombat) {
    return { ok: false, reason: '你正在战斗中。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.encounterPool.length === 0) {
    return { ok: false, reason: `「${node.name}」是安全区，没有野外魔物出没。`, state, events: [] };
  }

  const candidates: WeightedCandidate<string>[] = node.encounterPool.map((entry) => ({
    item: entry.monsterId,
    weight: entry.weight,
  }));

  const [pickedMonsterId, rngAfterPick] = pickWeighted(state.rng, candidates);
  if (!pickedMonsterId) {
    return { ok: false, reason: '当前区域未配置有效遭遇池。', state, events: [] };
  }

  const monster = getMonsterById(pickedMonsterId);
  const nextWorld = advanceWorldClock(state.world, 1);
  const nextCodex = recordMonsterEncounter(state.codex, monster.id);

  const combatState = createCombatState({
    classId: state.player.classId,
    level: state.player.level,
    monsterId: monster.id,
    equippedIds: getEquippedIdList(state.player.equipped),
    initialCopper: state.player.copper,
    initialHp: Math.max(1, state.player.hp),
    initialEther: Math.max(0, state.player.ether),
    consumables: state.player.inventory.consumables,
    reagents: state.player.inventory.materials,
  });

  const encounterEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: `在「${node.name}」巡查时遭遇了「${monster.name}」（${monster.nicheLabel}）！`,
    payload: {
      nodeId: node.id,
      monsterId: monster.id,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      rng: rngAfterPick,
      world: nextWorld,
      codex: nextCodex,
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [encounterEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [encounterEvent],
    meta: { monsterId: monster.id },
  };
}

/**
 * 驱动当前进行中的 M2 战斗一回合，并在胜负/逃跑时完整回写玩家生命、星素、消耗品、试剂、掉落、图鉴、委托与升级。
 */
export function dispatchCombatAction(
  state: GameState,
  action: CombatAction,
): EngineActionOutcome {
  if (!state.activeCombat) {
    return { ok: false, reason: '当前不在战斗中。', state, events: [] };
  }
  if (state.activeCombat.status !== 'ONGOING') {
    return { ok: false, reason: '本场战斗已结束，请先确认结算结果。', state, events: [] };
  }

  const validation = canExecuteAction(state.activeCombat, action);
  if (!validation.ok) {
    return { ok: false, reason: validation.reason, state, events: [] };
  }

  const step = resolveCombatTurn(state.activeCombat, action, state.rng);
  let combatAfter = step.state;
  let nextRng = step.rng;

  // 同步战斗中消耗的消耗品、附魔试剂、HP 与星素
  let nextPlayer = {
    ...state.player,
    hp: combatAfter.player.hp,
    ether: combatAfter.player.ether,
    inventory: {
      ...state.player.inventory,
      consumables: { ...combatAfter.player.consumables },
      materials: { ...combatAfter.player.reagents },
    },
  };

  let nextWorld = state.world;
  let nextCodex = state.codex;
  let nextPity = state.pityTracker;
  let lastLoot = state.lastCombatLoot;
  const collectedEvents: FactEvent[] = [...step.events];

  if (combatAfter.status === 'VICTORY') {
    const lootOutput = resolveLoot(
      combatAfter.enemy.monsterId,
      { brokenKill: combatAfter.triggeredBreakKill },
      nextPity,
      nextRng,
      combatAfter.turn,
    );
    nextRng = lootOutput.rng;
    nextPity = lootOutput.pityTracker;
    lastLoot = lootOutput.result;

    let nextMaterials = nextPlayer.inventory.materials;
    for (const drop of lootOutput.result.drops) {
      nextMaterials = adjustRecordCount(nextMaterials, drop.materialId, drop.qty);
    }

    nextPlayer = {
      ...nextPlayer,
      copper: nextPlayer.copper + lootOutput.result.copperReward,
      inventory: {
        ...nextPlayer.inventory,
        materials: nextMaterials,
      },
    };

    const levelResult = applyExpAndLevelUp(nextPlayer, lootOutput.result.expReward);
    nextPlayer = levelResult.player;

    nextCodex = recordMonsterKill(nextCodex, combatAfter.enemy.monsterId);

    combatAfter = {
      ...combatAfter,
      log: [...combatAfter.log, ...lootOutput.events, ...levelResult.events],
    };

    collectedEvents.push(...lootOutput.events, ...levelResult.events);
  } else if (combatAfter.status === 'DEFEAT' && combatAfter.defeatRescue) {
    const rescue = combatAfter.defeatRescue;
    nextPlayer = {
      ...nextPlayer,
      copper: rescue.copperAfter,
      hp: rescue.restoredHp,
      ether: rescue.restoredEther,
    };
    nextWorld = {
      ...nextWorld,
      currentNodeId: rescue.returnNodeId,
    };
  }

  let nextState: GameState = {
    ...state,
    player: nextPlayer,
    world: nextWorld,
    codex: nextCodex,
    pityTracker: nextPity,
    rng: nextRng,
    activeCombat: combatAfter,
    lastCombatLoot: lastLoot,
  };

  // 将关键结局/回合事件记入全局日志（战斗内细节已保存在 activeCombat.log，全局日志记录开战/结算/升级/委托进度）
  const globalNotableTypes = new Set([
    'COMBAT_VICTORY',
    'COMBAT_DEFEAT_RESCUE',
    'ENEMY_FLED',
    'LOOT_RESOLVED',
    'PLAYER_LEVELED_UP',
  ]);
  const notableEvents = collectedEvents.filter((ev) => globalNotableTypes.has(ev.type));
  nextState = appendFactLogs(nextState, notableEvents);

  if (combatAfter.status === 'VICTORY') {
    const questUpdated = recordQuestMonsterKill(nextState, combatAfter.enemy.monsterId);
    nextState = questUpdated.state;
    collectedEvents.push(...questUpdated.events);
  } else {
    const synced = syncQuestReadiness(nextState);
    nextState = synced.state;
    collectedEvents.push(...synced.events);
  }

  return {
    ok: true,
    state: nextState,
    events: collectedEvents,
  };
}

/**
 * 确认已结束的战斗战报并退出战斗界面（奖励/惩罚已在结束瞬间落盘，可安全多次调用）。
 */
export function dismissFinishedCombat(state: GameState): EngineActionOutcome {
  if (!state.activeCombat) {
    return { ok: true, state, events: [] };
  }
  if (state.activeCombat.status === 'ONGOING') {
    return { ok: false, reason: '战斗尚未结束，无法直接退出。', state, events: [] };
  }
  return {
    ok: true,
    state: {
      ...state,
      activeCombat: null,
      lastCombatLoot: null,
    },
    events: [],
  };
}

/**
 * 在非战斗状态（城镇或野外探索时）使用回血/回星素消耗品。
 */
export function useExplorationConsumable(
  state: GameState,
  consumableId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中请直接在战斗栏使用消耗品。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  if (!cons.usableInExploration) {
    return { ok: false, reason: `「${cons.name}」无法在非战斗状态下使用。`, state, events: [] };
  }

  const owned = state.player.inventory.consumables[consumableId] ?? 0;
  if (owned < 1) {
    return { ok: false, reason: `背包中没有「${cons.name}」。`, state, events: [] };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedIdList(state.player.equipped),
  );

  let nextHp = state.player.hp;
  let nextEther = state.player.ether;
  let effectText = '';

  if (cons.effect.type === 'HEAL_HP') {
    if (state.player.hp >= stats.maxHp) {
      return { ok: false, reason: '当前生命值已满，无需使用。', state, events: [] };
    }
    const before = state.player.hp;
    nextHp = Math.min(stats.maxHp, state.player.hp + cons.effect.amount);
    effectText = `恢复 ${nextHp - before} 点生命（${nextHp}/${stats.maxHp}）`;
  } else {
    if (state.player.ether >= stats.maxEther) {
      return { ok: false, reason: '当前星素已满，无需使用。', state, events: [] };
    }
    const before = state.player.ether;
    nextEther = Math.min(stats.maxEther, state.player.ether + cons.effect.amount);
    effectText = `恢复 ${nextEther - before} 点星素（${nextEther}/${stats.maxEther}）`;
  }

  const nextConsumables = adjustRecordCount(state.player.inventory.consumables, consumableId, -1);
  const event: FactEvent = {
    turn: 0,
    type: 'EXPLORATION_CONSUMABLE_USED',
    actor: 'PLAYER',
    message: `使用了「${cons.name}」，${effectText}。`,
    payload: {
      consumableId,
      hpAfter: nextHp,
      etherAfter: nextEther,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: nextHp,
        ether: nextEther,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

/**
 * 在灰棘堡「断剑与麦酒」酒馆花费铜币休整：回满 HP 与星素，并推进至次日清晨 08:00，同时刷新商行每日限购库存。
 */
export function restAtTavern(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法休整。', state, events: [] };
  }

  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能休整过夜。', state, events: [] };
  }

  const cost = MARKET_RULES_DATA.tavernRestCopperCost;
  if (state.player.copper < cost) {
    return {
      ok: false,
      reason: `休整需要 ${cost} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedIdList(state.player.equipped),
  );
  const nextDay = state.world.day + 1;

  const event: FactEvent = {
    turn: 0,
    type: 'TAVERN_RESTED',
    actor: 'PLAYER',
    message: `在「断剑与麦酒」酒馆支付 ${cost} 铜币安稳休整一夜，生命（${stats.maxHp}）与星素（${stats.maxEther}）全部回满，时间推进至第 ${nextDay} 日 08:00（商行每日限量库存已补货）。`,
    payload: {
      cost,
      dayAfter: nextDay,
      hourAfter: STARTING_HOUR,
      restoredHp: stats.maxHp,
      restoredEther: stats.maxEther,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper - cost,
        hp: stats.maxHp,
        ether: stats.maxEther,
      },
      world: {
        ...state.world,
        day: nextDay,
        hour: STARTING_HOUR,
        shopDailyPurchased: {
          day: nextDay,
          materials: {},
          consumables: {},
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}
