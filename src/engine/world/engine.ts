import { recordMonsterEncounter, recordMonsterKill } from '../codex/engine.ts';
import {
  canExecuteAction,
  createCombatState,
  resolveCombatTurn,
  type CombatAction,
} from '../combat/index.ts';
import {
  COMPANIONS_DATA,
  computePlayerStats,
  CURRENT_SCHEMA_VERSION,
  EDGES_DATA,
  FACTIONS_DATA,
  FALLBACK_TEMPLATES_DATA,
  findConnectingEdge,
  getAdjacentConnections,
  getClassById,
  getConsumableById,
  getEdgeById,
  getEquippedIdList,
  getFactionById,
  getCompanionById,
  getMaterialById,
  getMonsterById,
  getNodeById,
  getRegionById,
  getStarterEquippedForClass,
  getWildEventById,
  MARKET_RULES_DATA,
} from '../data.ts';
import {
  applyGatherToEcology,
  applyMonsterKillToEcology,
  createInitialEcologyState,
  ECOLOGY_LORD_BOUNTIFUL_DAYS,
  generateDailyEcologyBriefings,
  getEdgeEncounterMultiplier,
  getMonsterRespawnCooldownDays,
  getRegionPrimaryPredatorId,
  getRegionPrimaryTradeEdgeId,
  isPredatorSpilloverActive,
} from '../ecology/index.ts';
import { createInitialMarketState, getMaterialMarketQuotes, resolveUnlockedEquipmentTier } from '../economy/index.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  buildInitialStarterEquipmentState,
  formatInstanceDisplayName,
  getEquippedInstanceList,
  makeEquipmentInstanceId,
  rollChestEquipment,
  rollMonsterEquipmentDrop,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import {
  resolveLoot,
  type LootDropItem,
  type LootResult,
  type SlotCResolutionDetail,
} from '../loot/index.ts';
import {
  addNpcAffinity,
  createInitialNarrativeMemory,
  createInitialNpcBonds,
  createInitialStoryState,
  pickWildEventForRegion,
  renderTemplateFromState,
  selectTavernGossipSpec,
  syncStoryUnlocks,
} from '../narrative/index.ts';
import {
  applyExpAndLevelUp,
  addFactionReputation,
  computeAdjustedMonsterExp,
  meetsFactionRank,
} from '../progression/index.ts';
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
  EquipmentInstance,
  FactEvent,
  GameState,
  PlayerState,
  WorldState,
} from '../types.ts';
import { advanceWorldDay, advanceWorldDays, DEFAULT_MAX_STAMINA, type WorldTickOptions } from '../worldTick.ts';
import type {
  CreateNewGameOptions,
  GatherDropSummary,
  GatherResultMeta,
  MultiHopTravelResultMeta,
  ReturnToTownResultMeta,
  ShortestPathPlan,
  TavernGossipResultMeta,
  TravelResultMeta,
} from './types.ts';

export const STARTING_NODE_ID = 'town_greythorn';
export const STARTING_COPPER = 100;
export const STARTING_HOUR = 8;
export const MAX_DAILY_STAMINA = DEFAULT_MAX_STAMINA;
export const NODE_DAILY_GATHER_FULL_QUOTA = 3;
export const NODE_DAILY_GATHER_HARD_CAP = 5;
export const MAX_DAILY_WILD_CHESTS = 1;

export function isNightHour(hour: number): boolean {
  return hour >= 22 || hour < 6;
}

export function getPlayerStamina(player: PlayerState): {
  readonly stamina: number;
  readonly maxStamina: number;
  readonly fatigued: boolean;
} {
  const maxStamina = player.maxStamina ?? MAX_DAILY_STAMINA;
  const stamina = Math.max(0, Math.min(maxStamina, Math.floor(player.stamina ?? maxStamina)));
  return {
    stamina,
    maxStamina,
    fatigued: stamina <= 0,
  };
}

export function getNodeGatherQuotaStatus(
  state: GameState,
  nodeId: string,
): {
  readonly used: number;
  readonly fullQuota: number;
  readonly hardCap: number;
  readonly remaining: number;
  readonly depleted: boolean;
  readonly exhausted: boolean;
} {
  const used = Math.max(0, Math.floor(state.world.nodeDailyGatherCounts?.[nodeId] ?? 0));
  return {
    used,
    fullQuota: NODE_DAILY_GATHER_FULL_QUOTA,
    hardCap: NODE_DAILY_GATHER_HARD_CAP,
    remaining: Math.max(0, NODE_DAILY_GATHER_HARD_CAP - used),
    depleted: used >= NODE_DAILY_GATHER_FULL_QUOTA && used < NODE_DAILY_GATHER_HARD_CAP,
    exhausted: used >= NODE_DAILY_GATHER_HARD_CAP,
  };
}

function consumePlayerStamina(player: PlayerState, cost: number): PlayerState {
  const { stamina, maxStamina } = getPlayerStamina(player);
  return {
    ...player,
    stamina: Math.max(0, stamina - Math.max(0, Math.floor(cost))),
    maxStamina,
  };
}

function advanceStateByHours(
  state: GameState,
  hours: number,
  options?: Pick<WorldTickOptions, 'inTransit'>,
): EngineActionOutcome {
  if (!Number.isFinite(hours) || hours < 0) {
    return { ok: false, reason: '推进小时数必须为非负有限数字。', state, events: [] };
  }
  const safeHours = Math.floor(hours);
  if (safeHours === 0) {
    return { ok: true, state, events: [] };
  }
  const totalHours = state.world.hour + safeHours;
  const daysPassed = Math.floor(totalHours / 24);
  const nextHour = totalHours % 24;

  if (daysPassed === 0) {
    return { ok: true, state: { ...state, world: { ...state.world, hour: nextHour } }, events: [] };
  }

  const ticked = advanceWorldDays(state, daysPassed, { ...options, targetHour: nextHour });
  if (!ticked.ok) {
    return { ok: false, reason: ticked.reason, state, events: [] };
  }
  return { ok: true, state: ticked.state, events: ticked.events };
}

function advanceEncounterClock(state: GameState, rng = state.rng) {
  const clock = advanceStateByHours({ ...state, rng, player: consumePlayerStamina(state.player, 1) }, 1);
  // 同日用行动前的精力，跨日则用已回精的落点状态。
  const fatiguePlayer = clock.state.world.day === state.world.day ? state.player : clock.state.player;
  return { ...clock, isFatigued: getPlayerStamina(fatiguePlayer).fatigued };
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

  const starterEquipped = getStarterEquippedForClass(cls.id);
  const starterInstState = buildInitialStarterEquipmentState(starterEquipped);
  const baseStats = computePlayerStats(
    cls.id,
    1,
    Object.values(starterInstState.equipmentInstances),
  );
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
    message: `欢迎来到灰棘堡，${trimmedName}（${cls.name} Lv.1）！星环公会已为你登记开拓者身份，配发基础兵甲与 ${STARTING_COPPER} 铜币旅费。`,
    payload: {
      playerName: trimmedName,
      classId: cls.id,
    },
  };

  const initialEcology = createInitialEcologyState();
  const initialMarket = createInitialMarketState(1, {
    maxTier: 1,
    playerClassId: cls.id,
  });
  const initialWorld: WorldState = {
    day: 1,
    hour: STARTING_HOUR,
    currentNodeId: STARTING_NODE_ID,
    edgeStatuses,
    shopDailyPurchased: {
      day: 1,
      materials: {},
      consumables: {},
    },
    nodeDailyGatherCounts: {},
    dailyWildChestClaimedCount: 0,
  };
  const initialBriefings = generateDailyEcologyBriefings({
    world: initialWorld,
    ecology: initialEcology,
    market: initialMarket,
  });

  const initialState: GameState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    player: {
      name: trimmedName,
      classId: cls.id,
      promotedFromClassId: null,
      promotedOnDay: null,
      level: 1,
      exp: 0,
      hp: baseStats.maxHp,
      ether: baseStats.maxEther,
      stamina: MAX_DAILY_STAMINA,
      maxStamina: MAX_DAILY_STAMINA,
      copper: STARTING_COPPER,
      forgeDust: 0,
      nextEquipmentSeq: starterInstState.nextEquipmentSeq,
      equipped: starterEquipped,
      equippedInstances: starterInstState.equippedInstances,
      equipmentInstances: starterInstState.equipmentInstances,
      bagEquipmentInstanceIds: [],
      unlockedAspects: {},
      inventory: {
        materials: {},
        consumables: {
          cons_hemostatic_salve: 2,
          cons_starmoss_vial: 1,
        },
        equipment: {},
      },
    },
    world: initialWorld,
    ecology: initialEcology,
    market: initialMarket,
    dailyBriefings: initialBriefings,
    narrative: createInitialNarrativeMemory(),
    quests: createInitialQuestStates(),
    reputation,
    codex: {},
    pityTracker: createPityTracker(),
    rng: createRngState(options.seed ?? `kalain-${trimmedName}-${cls.id}`),
    activeCombat: null,
    lastCombatLoot: null,
    npcBonds: createInitialNpcBonds(),
    story: createInitialStoryState(),
    activeCompanion: null,
    pendingWildEvent: null,
    visitedNodeIds: [STARTING_NODE_ID],
    nextLogId: 1,
    logs: [],
  };

  const loggedState = appendFactLogs(initialState, [startEvent]);
  return syncStoryUnlocks(loggedState, { appendToLogs: true }).state;
}

export function buildWildernessCombatState(
  state: GameState,
  config: {
    readonly monsterId: string;
    readonly extraMonsterIds?: readonly string[];
    readonly isNightAmbush?: boolean;
    readonly isFatigued?: boolean;
  },
) {
  return createCombatState({
    classId: state.player.classId,
    level: state.player.level,
    monsterId: config.monsterId,
    extraMonsterIds: config.extraMonsterIds,
    equippedIds: getEquippedIdList(state.player.equipped),
    equippedInstances: getEquippedInstanceList(state.player),
    initialCopper: state.player.copper,
    initialHp: Math.max(1, state.player.hp),
    initialEther: Math.max(0, state.player.ether),
    consumables: state.player.inventory.consumables,
    reagents: state.player.inventory.materials,
    rescueCostDiscountRatio: getRescueDiscountRatio(state),
    companionId: state.activeCompanion?.companionId ?? null,
    isNightAmbush: config.isNightAmbush ?? isNightHour(state.world.hour),
    isFatigued: config.isFatigued ?? getPlayerStamina(state.player).fatigued,
  });
}

function getRescueDiscountRatio(state: GameState): number {
  if (!meetsFactionRank('faction_astral_dawn', state.reputation['faction_astral_dawn'] ?? 0, 'SILVER')) {
    return 0;
  }
  const faction = getFactionById('faction_astral_dawn');
  return faction.perks['rescueAndRestDiscountRatio'] ?? 0.2;
}

/**
 * 沿相邻道路移动到目标节点，按 edges.json 的 travelHours 推进游戏内时间。
 * - BLOCKED：严禁普通通行；
 * - HAZARD：遇敌率翻倍，进入野外节点时可能触发商路掠食者伏击。
 */
export function travelToNode(
  state: GameState,
  targetNodeId: string,
): EngineActionOutcome<TravelResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法移动。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  if (state.world.currentNodeId === targetNodeId) {
    return { ok: false, reason: '你已经位于该节点。', state, events: [] };
  }

  let toNode;
  try {
    toNode = getNodeById(targetNodeId);
  } catch {
    return { ok: false, reason: `未知目标节点：${targetNodeId}。`, state, events: [] };
  }
  const edge = findConnectingEdge(state.world.currentNodeId, toNode.id);
  if (!edge) {
    return { ok: false, reason: '目标地点与当前位置没有直连道路。', state, events: [] };
  }

  const edgeStatus = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
  if (edgeStatus === 'BLOCKED') {
    return {
      ok: false,
      reason: '该道路目前已被魔物封锁（BLOCKED），普通通行受阻，请在封锁路段发起清剿突入或完成疏通委托。',
      state,
      events: [],
    };
  }

  const fromNode = getNodeById(state.world.currentNodeId);
  const visitedNodeIds = state.visitedNodeIds.includes(toNode.id)
    ? state.visitedNodeIds
    : [...state.visitedNodeIds, toNode.id];
  const clockRes = advanceStateByHours({ ...state, visitedNodeIds }, edge.travelHours, { inTransit: true });
  if (!clockRes.ok) return { ...clockRes, state };
  // 普通道路移动只推进小时（触发昼夜变化与警戒伏击），不消耗精力，避免长途远征霜星裂谷被跑图卡死
  let workingState: GameState = {
    ...clockRes.state,
    world: {
      ...clockRes.state.world,
      currentNodeId: toNode.id,
    },
  };

  const hazardSuffix =
    edgeStatus === 'HAZARD' ? '（⚠️ 警戒路段，遇敌风险翻倍！）' : '';
  const event: FactEvent = {
    turn: 0,
    type: 'TRAVEL_MOVED',
    actor: 'PLAYER',
    message: `从「${fromNode.name}」出发，耗时 ${edge.travelHours} 小时抵达「${toNode.name}」（${formatWorldClock(workingState.world.day, workingState.world.hour)}）${hazardSuffix}。`,
    payload: {
      edgeId: edge.id,
      edgeStatus,
      encounterRateMultiplier: getEdgeEncounterMultiplier(edgeStatus),
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
    },
  };

  const collectedEvents: FactEvent[] = [...clockRes.events, event];
  workingState = appendFactLogs(workingState, [event]);
  const storySynced = syncStoryUnlocks(workingState, { appendToLogs: true });
  workingState = storySynced.state;
  collectedEvents.push(...storySynced.events);

  // HAZARD 路段进入野外节点时，35% 概率遭遇该区域掠食者路途伏击
  if (edgeStatus === 'HAZARD' && toNode.type !== 'TOWN') {
    const predatorId = getRegionPrimaryPredatorId(edge.regionId);
    if (predatorId) {
      const [ambushed, nextRng] = rollChance(workingState.rng, 0.35);
      workingState = { ...workingState, rng: nextRng };
      if (ambushed) {
        const monster = getMonsterById(predatorId);
        const combatState = buildWildernessCombatState(workingState, {
          monsterId: monster.id,
        });
        const ambushEvent: FactEvent = {
          turn: 0,
          type: 'ENCOUNTER_TRIGGERED',
          actor: 'SYSTEM',
          message: `⚠️ 警戒路段突发伏击！外溢的「${monster.name}」在「${toNode.name}」道口截住了你的去路！`,
          payload: {
            nodeId: toNode.id,
            edgeId: edge.id,
            monsterId: monster.id,
            hazardAmbush: true,
          },
        };
        workingState = appendFactLogs(
          {
            ...workingState,
            codex: recordMonsterEncounter(workingState.codex, monster.id),
            activeCombat: combatState,
            lastCombatLoot: null,
          },
          [ambushEvent],
        );
        collectedEvents.push(ambushEvent);
      }
    }
  }

  return {
    ok: true,
    state: workingState,
    events: collectedEvents,
    meta: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
      day: workingState.world.day,
      hour: workingState.world.hour,
    },
  };
}

/**
 * 强行突入清剿封锁/警戒路段：
 * 当与当前节点相连的道路处于 BLOCKED 或 HAZARD 时，允许冒险者直接在路障处迎击区域掠食者以推进疏通清剿，
 * 同时保持 travelToNode 与 findShortestPath 对 BLOCKED 边的严格普通通行阻断。
 */
export function engageRoadBlockade(
  state: GameState,
  edgeId: string,
): EngineActionOutcome<{ readonly monsterId: string; readonly edgeId: string }> {
  if (state.activeCombat) {
    return { ok: false, reason: '你正在战斗中。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  let edge;
  try {
    edge = getEdgeById(edgeId);
  } catch {
    return { ok: false, reason: `未知道路：${edgeId}`, state, events: [] };
  }

  const isEndpoint =
    edge.fromNodeId === state.world.currentNodeId ||
    edge.toNodeId === state.world.currentNodeId;
  if (!isEndpoint) {
    return { ok: false, reason: '请先移动到与该受阻路段相连的节点，再发起清剿突入。', state, events: [] };
  }

  const edgeStatus = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
  if (edgeStatus === 'OPEN') {
    return { ok: false, reason: '该路段目前畅通无阻，无需疏通清剿。', state, events: [] };
  }

  const predatorId = getRegionPrimaryPredatorId(edge.regionId);
  if (!predatorId) {
    return { ok: false, reason: '该区域未配置封路掠食者。', state, events: [] };
  }

  const monster = getMonsterById(predatorId);
  const region = getRegionById(edge.regionId);
  const clockRes = advanceEncounterClock(state);
  if (!clockRes.ok) return { ...clockRes, state };

  const combatState = buildWildernessCombatState(clockRes.state, {
    monsterId: monster.id,
    isFatigued: clockRes.isFatigued,
  });

  const encounterEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'PLAYER',
    message: `你迎向「${region.name}」受阻商路发起清剿突入，正面遭遇盘踞道口的「${monster.name}」！`,
    payload: {
      edgeId: edge.id,
      edgeStatus,
      monsterId: monster.id,
      roadClearanceAssault: true,
    },
  };

  const nextState = appendFactLogs(
    {
      ...clockRes.state,
      codex: recordMonsterEncounter(clockRes.state.codex, monster.id),
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [encounterEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, encounterEvent],
    meta: { monsterId: monster.id, edgeId: edge.id },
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
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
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

  const clockRes = advanceStateByHours(state, plan.totalHours, { inTransit: true });
  if (!clockRes.ok) return { ...clockRes, state };
  const nextWorld: WorldState = {
    ...clockRes.state.world,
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
      ...clockRes.state,
      world: nextWorld,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, event],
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
 * 沿最短畅通古道自动跨多跳行军至目标节点：
 * - 若途中遭遇道路封锁、警戒伏击、荒野奇遇或精力枯竭（非返城），则在对应中转据点优雅停驻并保留完整进度。
 */
export function travelAlongShortestPath(
  state: GameState,
  targetNodeId: string,
): EngineActionOutcome<MultiHopTravelResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法启程。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.world.currentNodeId === targetNodeId) {
    return { ok: false, reason: '你已经驻足于该地点。', state, events: [] };
  }

  let targetNode;
  try {
    targetNode = getNodeById(targetNodeId);
  } catch {
    return { ok: false, reason: `未知目标节点：${targetNodeId}。`, state, events: [] };
  }

  const fromNodeId = state.world.currentNodeId;
  const plan = findShortestPath(fromNodeId, targetNode.id, state.world.edgeStatuses);
  if (!plan || plan.steps === 0) {
    return {
      ok: false,
      reason: `通往「${targetNode.name}」的古道当前受阻，请先疏通商路或逐段清剿。`,
      state,
      events: [],
    };
  }

  let workingState = state;
  const allEvents: FactEvent[] = [];
  const traversedNodeIds: string[] = [fromNodeId];
  let totalHoursSpent = 0;
  let stoppedReason: MultiHopTravelResultMeta['stoppedReason'] = 'ARRIVED';

  const hops = plan.nodeIds.slice(1);
  for (let i = 0; i < hops.length; i += 1) {
    const nextNodeId = hops[i]!;
    const conn = findConnectingEdge(workingState.world.currentNodeId, nextNodeId);
    const edgeStatus = conn
      ? (workingState.world.edgeStatuses[conn.id] ?? conn.defaultStatus)
      : 'BLOCKED';
    if (!conn || edgeStatus === 'BLOCKED') {
      stoppedReason = 'BLOCKED';
      break;
    }

    const hop = travelToNode(workingState, nextNodeId);
    if (!hop.ok) {
      stoppedReason = 'BLOCKED';
      break;
    }

    workingState = hop.state;
    allEvents.push(...hop.events);
    traversedNodeIds.push(nextNodeId);
    totalHoursSpent += hop.meta?.travelHours ?? conn.travelHours;

    if (workingState.activeCombat) {
      stoppedReason = 'AMBUSH';
      break;
    }
    if (workingState.pendingWildEvent) {
      stoppedReason = 'WILD_EVENT';
      break;
    }
    const isLastHop = i === hops.length - 1;
    if (!isLastHop && targetNodeId !== STARTING_NODE_ID && getPlayerStamina(workingState.player).fatigued) {
      stoppedReason = 'FATIGUED';
      break;
    }
  }

  const arrivedNode = getNodeById(workingState.world.currentNodeId);
  const completed = arrivedNode.id === targetNode.id && stoppedReason === 'ARRIVED';
  const viaNames = traversedNodeIds.slice(1).map((id) => getNodeById(id).name);
  const routeLabel = viaNames.join(' → ');

  let summaryMessage = `沿最短古道启程（${routeLabel}，共耗时 ${totalHoursSpent} 小时），已抵达「${arrivedNode.name}」。`;
  if (stoppedReason === 'AMBUSH') {
    summaryMessage = `行军至「${arrivedNode.name}」时遭遇警戒路段掠食者伏击，被迫停驻迎敌！`;
  } else if (stoppedReason === 'WILD_EVENT') {
    summaryMessage = `行军途经「${arrivedNode.name}」时触发荒野奇遇，请在当前据点作出抉择。`;
  } else if (stoppedReason === 'BLOCKED') {
    summaryMessage = `前方古道突发魔物封锁，队伍已安全停驻于「${arrivedNode.name}」。`;
  } else if (stoppedReason === 'FATIGUED') {
    summaryMessage = `连续行军至「${arrivedNode.name}」时精力已近枯竭，建议先在此整休或使用补给后再继续深入。`;
  }

  return {
    ok: true,
    state: workingState,
    events: allEvents,
    meta: {
      fromNodeId,
      targetNodeId: targetNode.id,
      arrivedNodeId: arrivedNode.id,
      routeNodeIds: plan.nodeIds,
      traversedNodeIds,
      totalHoursSpent,
      completed,
      stoppedReason,
      summaryMessage,
    },
  };
}

/**
 * 在当前包含 gatherSources 的野外节点执行采集（耗时 1 小时），并微调区域生态密度。
 */
export function gatherAtCurrentNode(state: GameState): EngineActionOutcome<GatherResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法采集。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.gatherSources.length === 0) {
    return { ok: false, reason: `「${node.name}」没有可采集的矿脉或植物资源。`, state, events: [] };
  }

  const quota = getNodeGatherQuotaStatus(state, node.id);
  if (quota.exhausted) {
    return {
      ok: false,
      reason: `「${node.name}」今日地脉采集储量已耗尽（${quota.used}/${quota.hardCap}），请次日再来或前往其他节点。`,
      state,
      events: [],
    };
  }

  const regionEco = state.ecology[node.regionId];
  const bountifulActive = (regionEco?.bountifulDaysLeft ?? 0) > 0;
  const verdantSilver = meetsFactionRank(
    'faction_verdant_root',
    state.reputation['faction_verdant_root'] ?? 0,
    'SILVER',
  );
  const gatherYieldBonus = verdantSilver
    ? (getFactionById('faction_verdant_root').perks['gatherYieldBonusRatio'] ?? 0.15)
    : 0;
  const staminaInfo = getPlayerStamina(state.player);
  const ecoScarce = (regionEco?.density.prey ?? 50) < 30;
  const depletionFactor = quota.depleted ? 0.5 : 1.0;
  const ecoFactor = ecoScarce ? 0.65 : 1.0;
  const fatigueFactor = staminaInfo.fatigued ? 0.6 : 1.0;
  const bountifulBonus =
    (bountifulActive ? 1.25 : 1.0) * (1 + gatherYieldBonus) * depletionFactor * ecoFactor * fatigueFactor;

  let currentRng = state.rng;
  let nextMaterials = state.player.inventory.materials;
  const drops: GatherDropSummary[] = [];
  let totalGatheredQty = 0;
  let bountifulBonusQty = 0;
  let verdantBonusQty = 0;

  for (const source of node.gatherSources) {
    const effectiveChance = Math.min(1, source.baseChance * bountifulBonus);
    const [hit, rngAfterRoll] = rollChance(currentRng, effectiveChance);
    currentRng = rngAfterRoll;
    if (!hit) {
      continue;
    }
    const [baseQty, rngAfterQty] = nextInt(currentRng, source.minQty, source.maxQty);
    currentRng = rngAfterQty;
    let qty = baseQty;
    if (bountifulActive) {
      const [extraHit, rngAfterExtra] = rollChance(currentRng, 0.25);
      currentRng = rngAfterExtra;
      if (extraHit) {
        const bonus = Math.max(1, Math.round(baseQty * 0.25));
        qty += bonus;
        bountifulBonusQty += bonus;
      }
    }
    if (verdantSilver) {
      const [rootHit, rngAfterRoot] = rollChance(currentRng, gatherYieldBonus);
      currentRng = rngAfterRoot;
      if (rootHit) {
        const bonus = Math.max(1, Math.round(baseQty * gatherYieldBonus));
        qty += bonus;
        verdantBonusQty += bonus;
      }
    }
    const mat = getMaterialById(source.materialId);
    nextMaterials = adjustRecordCount(nextMaterials, mat.id, qty);
    totalGatheredQty += qty;
    drops.push({
      materialId: mat.id,
      materialName: mat.name,
      qty,
    });
  }

  const prevCounts = state.world.nodeDailyGatherCounts ?? {};
  const nextCounts = {
    ...prevCounts,
    [node.id]: quota.used + 1,
  };
  const summaryText =
    drops.length > 0
      ? drops.map((d) => `${d.materialName}×${d.qty}`).join('、')
      : '未能发现成熟素材，空手而归';
  const noteParts: string[] = [];
  if (bountifulActive) noteParts.push('🌿 丰饶+25%');
  if (verdantSilver) noteParts.push(`🌿 苍根+${Math.round(gatherYieldBonus * 100)}%`);
  if (quota.depleted) noteParts.push('浅层枯竭×0.5');
  if (ecoScarce) noteParts.push('生态稀薄×0.65');
  if (staminaInfo.fatigued) noteParts.push('精力疲惫×0.6');
  const statusSuffix = noteParts.length > 0 ? `（${noteParts.join(' · ')}）` : '';

  const event: FactEvent = {
    turn: 0,
    type: 'GATHER_EXECUTED',
    actor: 'PLAYER',
    message: `在「${node.name}」采集 1 小时（今日 ${quota.used + 1}/${quota.hardCap}）：${drops.length > 0 ? `收获 ${summaryText}` : summaryText}${statusSuffix}。`,
    payload: {
      nodeId: node.id,
      drops,
      bountifulActive,
      bountifulBonusQty,
      verdantBonusQty,
      dailyUsed: quota.used + 1,
      dailyCap: quota.hardCap,
    },
  };

  const gathered = applyGatherToEcology({
    ...state,
    rng: currentRng,
    player: {
      ...consumePlayerStamina(state.player, 1),
      inventory: { ...state.player.inventory, materials: nextMaterials },
    },
    world: { ...state.world, nodeDailyGatherCounts: nextCounts },
  }, node.id, totalGatheredQty);
  const clockRes = advanceStateByHours(appendFactLogs(gathered, [event]), 1);
  if (!clockRes.ok) return { ...clockRes, state };

  const synced = syncQuestReadiness(clockRes.state);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...clockRes.events, ...synced.events],
    meta: {
      nodeId: node.id,
      nodeName: node.name,
      drops,
      bountifulActive,
      bountifulBonusQty,
      verdantBonusQty,
    },
  };
}

/**
 * 在当前野外节点搜寻遇敌（耗时 1 小时）：
 * - 自动过滤处于重生冷却的精英/领主魔物
 * - 掠食者饥饿外溢或商路警戒（HAZARD）时，掠食者遇敌权重翻倍并外溢至前哨林道
 */
export function exploreEncounter(
  state: GameState,
  options?: { readonly forceWildEvent?: boolean; readonly skipWildEvent?: boolean },
): EngineActionOutcome<{
  readonly monsterId: string;
  readonly extraMonsterIds?: readonly string[];
  readonly wildEventId?: string;
}> {
  if (state.activeCombat) {
    return { ok: false, reason: '你正在战斗中。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.encounterPool.length === 0) {
    return { ok: false, reason: `「${node.name}」是安全区，没有野外魔物出没。`, state, events: [] };
  }

  // 荒野奇遇抽样（非领主巢穴且完成首次遇敌后，或由测试显式指定）
  let workingExploreRng = state.rng;
  const allowWildEvent =
    !options?.skipWildEvent &&
    node.type !== 'LAIR' &&
    (options?.forceWildEvent || Object.keys(state.codex).length > 0);
  if (allowWildEvent) {
    let triggerEvent = Boolean(options?.forceWildEvent);
    if (!triggerEvent) {
      const [rolled, rngAfter] = rollChance(workingExploreRng, 0.25);
      workingExploreRng = rngAfter;
      triggerEvent = rolled;
    }
    if (triggerEvent) {
      const [wildEvent, rngAfterPick] = pickWildEventForRegion(node.regionId, workingExploreRng);
      const clockRes = advanceEncounterClock(state, rngAfterPick);
      if (!clockRes.ok) return { ...clockRes, state };
      const eventFact: FactEvent = {
        turn: 0,
        type: 'WILD_EVENT_TRIGGERED',
        actor: 'SYSTEM',
        message: `🧭 在「${node.name}」巡查途中触发荒野奇遇：【${wildEvent.title}】！`,
        payload: { eventId: wildEvent.id, nodeId: node.id, regionId: node.regionId },
      };
      const nextState = appendFactLogs(
        {
          ...clockRes.state,
          pendingWildEvent: {
            eventId: wildEvent.id,
            nodeId: node.id,
            triggeredDay: clockRes.state.world.day,
          },
        },
        [eventFact],
      );
      return {
        ok: true,
        state: nextState,
        events: [...clockRes.events, eventFact],
        meta: { monsterId: '', wildEventId: wildEvent.id },
      };
    }
  }

  const primaryEdgeId = getRegionPrimaryTradeEdgeId(node.regionId);
  const regionRoadStatus: EdgeStatus = primaryEdgeId
    ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';
  const hazardMultiplier = regionRoadStatus === 'HAZARD' ? getEdgeEncounterMultiplier('HAZARD') : 1.0;
  const isNight = isNightHour((state.world.hour + 1) % 24);
  const regionEco = state.ecology[node.regionId];
  const preyScarce = (regionEco?.density.prey ?? 50) < 25;

  const candidates: WeightedCandidate<string>[] = [];
  for (const entry of node.encounterPool) {
    if (getMonsterRespawnCooldownDays(state, entry.monsterId) > 0) {
      continue;
    }
    const mon = getMonsterById(entry.monsterId);
    let weightBoost = mon.niche === 'PREDATOR' ? hazardMultiplier : 1.0;
    if (isNight && mon.niche === 'PREDATOR') {
      weightBoost *= 1.5;
    }
    if (preyScarce) {
      if (mon.niche === 'PREY') weightBoost *= 0.5;
      if (mon.niche === 'PREDATOR') weightBoost *= 1.35;
    }
    candidates.push({
      item: entry.monsterId,
      weight: Math.max(1, Math.round(entry.weight * weightBoost)),
    });
  }

  // 若本区触发掠食者外溢/封锁，将区域主掠食者动态注入到前哨节点遭遇池（如伐木营地出现灰鬃豺狼）
  if (isPredatorSpilloverActive(state, node.regionId)) {
    const predatorId = getRegionPrimaryPredatorId(node.regionId);
    if (
      predatorId &&
      !candidates.some((c) => c.item === predatorId) &&
      getMonsterRespawnCooldownDays(state, predatorId) === 0
    ) {
      candidates.push({
        item: predatorId,
        weight: Math.round(45 * hazardMultiplier),
      });
    }
  }

  if (candidates.length === 0) {
    const firstCooling = node.encounterPool
      .map((e) => ({ id: e.monsterId, days: getMonsterRespawnCooldownDays(state, e.monsterId) }))
      .find((x) => x.days > 0);
    if (firstCooling) {
      const mon = getMonsterById(firstCooling.id);
      return {
        ok: false,
        reason: `「${mon.name}」正处于重生冷却中（剩余 ${firstCooling.days} 个游戏日），当前节点暂无可遭遇魔物。`,
        state,
        events: [],
      };
    }
    return { ok: false, reason: '当前区域未配置有效遭遇池。', state, events: [] };
  }

  const [pickedMonsterId, rngAfterPick] = pickWeighted(workingExploreRng, candidates);
  if (!pickedMonsterId) {
    return { ok: false, reason: '当前区域未配置有效遭遇池。', state, events: [] };
  }

  const monster = getMonsterById(pickedMonsterId);
  let exploreRng = rngAfterPick;
  const extraMonsterIds: string[] = [];

  // 修复双精英漏洞：仅普通魔物（非 LORD、非 APEX）允许在深层节点触发双怪遭遇；深夜双怪概率更高
  const MULTI_TARGET_NODES = new Set(['moss_ford', 'moss_hollow', 'gorge_vent', 'frost_glacier']);
  if (
    node.type !== 'LAIR' &&
    MULTI_TARGET_NODES.has(node.id) &&
    monster.niche !== 'LORD' &&
    monster.niche !== 'APEX'
  ) {
    const multiChance = isNight ? 0.5 : 0.35;
    const [spawnSecond, rngAfterSecondRoll] = rollChance(exploreRng, multiChance);
    exploreRng = rngAfterSecondRoll;
    if (spawnSecond) {
      const regularCandidates = candidates.filter((c) => {
        const niche = getMonsterById(c.item).niche;
        return niche !== 'LORD' && niche !== 'APEX';
      });
      if (regularCandidates.length > 0) {
        const [secondId, rngAfterSecondPick] = pickWeighted(exploreRng, regularCandidates);
        exploreRng = rngAfterSecondPick;
        if (secondId) {
          extraMonsterIds.push(secondId);
        }
      }
    }
  }

  const clockRes = advanceEncounterClock(state, exploreRng);
  if (!clockRes.ok) return { ...clockRes, state };
  let nextCodex = recordMonsterEncounter(clockRes.state.codex, monster.id);
  for (const exId of extraMonsterIds) {
    nextCodex = recordMonsterEncounter(nextCodex, exId);
  }

  const combatState = buildWildernessCombatState(clockRes.state, {
    monsterId: monster.id,
    extraMonsterIds,
    isFatigued: clockRes.isFatigued,
  });

  const extraNames = extraMonsterIds.map((id) => getMonsterById(id).name);
  const encounterMessage =
    extraNames.length > 0
      ? `在「${node.name}」巡查时同时遭遇了「${monster.name}」与「${extraNames.join('、')}」！`
      : `在「${node.name}」巡查时遭遇了「${monster.name}」（${monster.nicheLabel}）！`;

  const encounterEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: encounterMessage,
    payload: {
      nodeId: node.id,
      monsterId: monster.id,
      extraMonsterIds,
    },
  };

  const nextState = appendFactLogs(
    {
      ...clockRes.state,
      codex: nextCodex,
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [encounterEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, encounterEvent],
    meta: { monsterId: monster.id, extraMonsterIds },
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

  let worldBase = state;
  let nextWorld = state.world;
  let nextCodex = state.codex;
  let nextPity = state.pityTracker;
  let nextNarrative = state.narrative;
  let lastLoot = state.lastCombatLoot;
  let collectedEvents: FactEvent[] = [...step.events];
  const settlementLogEvents: FactEvent[] = [];
  let defeatedMonsterIds: readonly string[] = [];

  if (combatAfter.status === 'VICTORY') {
    const defeated = combatAfter.enemies?.filter((enemy) => !enemy.fled) ?? [];
    const defeatedEnemies = defeated.length > 0 ? defeated : [combatAfter.enemy];
    defeatedMonsterIds = defeatedEnemies.map((enemy) => enemy.monsterId);
    const primaryMonsterId = defeatedMonsterIds[0] ?? combatAfter.enemy.monsterId;
    const monster = getMonsterById(primaryMonsterId);
    const hasSilverAstralRank = meetsFactionRank(
      'faction_astral_ring',
      state.reputation['faction_astral_ring'] ?? 0,
      'SILVER',
    );
    const silverExtraLootRollChance = hasSilverAstralRank
      ? (FACTIONS_DATA.find((f) => f.id === 'faction_astral_ring')?.perks[
          'silverExtraLootRollChance'
        ] ?? 0.1)
      : 0;
    const nightExtraLootRollChance = combatAfter.isNightAmbush ? 0.1 : 0;
    const codexKillDelta = meetsFactionRank(
      'faction_emerald_vigil',
      state.reputation['faction_emerald_vigil'] ?? 0,
      'SILVER',
    ) ? (getFactionById('faction_emerald_vigil').perks['codexProgressMultiplier'] ?? 2) : 1;

    // 汇总多目标战斗的全部掉落、经验（含跨级衰减）与铜币
    let totalExp = 0;
    let totalCopper = 0;
    const mergedDropsMap = new Map<
      string,
      {
        slot: LootDropItem['slot'];
        materialId: string;
        materialName: string;
        rarityLabel: string;
        qty: number;
        triggeredPity: boolean;
      }
    >();
    const allLootEvents: FactEvent[] = [];
    const equipmentDropEvents: FactEvent[] = [];
    const allSlotCDetails: SlotCResolutionDetail[] = [];
    const droppedEquipments: EquipmentInstance[] = [];
    let equipSeq = allocateNextEquipmentSeq(nextPlayer);
    const maxAllowedTier = resolveUnlockedEquipmentTier(state);
    let anySlotBRemoved = false;
    let allSlotBRolledEmpty = true;

    for (const defEnemy of defeatedEnemies) {
      const defId = defEnemy.monsterId;
      const defMonster = getMonsterById(defId);
      const isBrokenKill = defEnemy.wasBreakKilled ?? combatAfter.triggeredBreakKill;
      const adjustedExp = computeAdjustedMonsterExp(nextPlayer.level, defMonster);
      const lootOutput = resolveLoot(
        defId,
        {
          brokenKill: isBrokenKill,
          expRewardOverride: adjustedExp,
          extraSlotBRollChance: Math.min(0.5, silverExtraLootRollChance + nightExtraLootRollChance),
        },
        nextPity,
        nextRng,
        combatAfter.turn,
      );
      nextRng = lootOutput.rng;
      nextPity = lootOutput.pityTracker;
      totalExp += lootOutput.result.expReward;
      totalCopper += lootOutput.result.copperReward;
      anySlotBRemoved = anySlotBRemoved || lootOutput.result.slotBEmptyRemoved;
      allSlotBRolledEmpty = allSlotBRolledEmpty && lootOutput.result.slotBRolledEmpty;
      allSlotCDetails.push(...lootOutput.result.slotCDetails);
      allLootEvents.push(...lootOutput.events);
      for (const drop of lootOutput.result.drops) {
        const prev = mergedDropsMap.get(drop.materialId);
        if (prev) {
          prev.qty += drop.qty;
          prev.triggeredPity = prev.triggeredPity || drop.triggeredPity;
        } else {
          mergedDropsMap.set(drop.materialId, { ...drop });
        }
      }

      // Slot D：装备实例掉落判定
      const [eqDrop, rngAfterEqDrop] = rollMonsterEquipmentDrop(
        defMonster,
        {
          playerClassId: nextPlayer.classId,
          isNightAmbush: combatAfter.isNightAmbush,
          brokenKill: isBrokenKill,
          maxAllowedTier,
          instanceId: makeEquipmentInstanceId(equipSeq),
        },
        nextRng,
      );
      nextRng = rngAfterEqDrop;
      if (eqDrop) {
        equipSeq += 1;
        droppedEquipments.push(eqDrop);
        const dropName = formatInstanceDisplayName(eqDrop);
        const eqDropEvent: FactEvent = {
          turn: combatAfter.turn,
          type: 'EQUIPMENT_DROPPED',
          actor: 'SYSTEM',
          message: `🎁 战利品掉出装备「${dropName}」！（已收入行囊）`,
          payload: {
            monsterId: defId,
            instanceId: eqDrop.instanceId,
            templateId: eqDrop.templateId,
            rarity: eqDrop.rarity,
            affixCount: eqDrop.rolledAffixes.length,
            hasGreaterAffix: eqDrop.rolledAffixes.some((a) => a.isGreater),
          },
        };
        equipmentDropEvents.push(eqDropEvent);
      }

      nextCodex = recordMonsterKill(nextCodex, defId, codexKillDelta);
    }

    const mergedDrops: readonly LootDropItem[] = Array.from(mergedDropsMap.values());
    const defeatedNamesTitle = defeatedMonsterIds.map((id) => getMonsterById(id).name).join('、');
    lastLoot = {
      monsterId: primaryMonsterId,
      monsterName: defeatedNamesTitle,
      expReward: totalExp,
      copperReward: totalCopper,
      drops: mergedDrops,
      equipmentDrops: droppedEquipments,
      slotBEmptyRemoved: anySlotBRemoved,
      slotBRolledEmpty: allSlotBRolledEmpty,
      slotCDetails: allSlotCDetails,
    } satisfies LootResult;

    let nextMaterials = nextPlayer.inventory.materials;
    for (const drop of mergedDrops) {
      nextMaterials = adjustRecordCount(nextMaterials, drop.materialId, drop.qty);
    }

    nextPlayer = {
      ...nextPlayer,
      copper: nextPlayer.copper + totalCopper,
      inventory: {
        ...nextPlayer.inventory,
        materials: nextMaterials,
      },
    };
    if (droppedEquipments.length > 0) {
      nextPlayer = addEquipmentInstancesToPlayer(nextPlayer, droppedEquipments, equipSeq);
    }

    const levelResult = applyExpAndLevelUp(nextPlayer, totalExp);
    nextPlayer = levelResult.player;

    const lootSummary =
      mergedDrops.length > 0
        ? mergedDrops.map((d) => `${d.materialName}×${d.qty}`).join('、')
        : '零散战利品';
    const isBoss = defeatedMonsterIds.some((id) => getMonsterById(id).niche === 'LORD');
    const region = getRegionById(monster.regionId);
    const defeatedDisplay = defeatedMonsterIds.map((id) => getMonsterById(id).name).join('、');

    const templateCategory = isBoss ? 'boss_victory' : 'combat_victory';
    const renderedVictory = renderTemplateFromState(
      { rng: nextRng, narrative: nextNarrative },
      templateCategory,
      {
        monsterName: defeatedDisplay,
        playerName: nextPlayer.name,
        regionName: region.name,
        expGained: totalExp,
        copperGained: totalCopper,
        lootSummary,
        bountifulDays: ECOLOGY_LORD_BOUNTIFUL_DAYS,
      },
    );
    nextRng = renderedVictory.rng;
    nextNarrative = {
      ...renderedVictory.narrative,
      latestVictoryNarrative: renderedVictory.text,
    };

    const selectedTemplate = FALLBACK_TEMPLATES_DATA[templateCategory][renderedVictory.templateIndex];
    const victoryMessage = selectedTemplate?.includes('{expGained}')
      ? renderedVictory.text
      : `${renderedVictory.text}（+${totalExp} EXP）`;
    const victoryNarrativeEvent: FactEvent = {
      turn: combatAfter.turn,
      type: isBoss ? 'BOSS_DEFEATED' : 'COMBAT_VICTORY',
      actor: 'SYSTEM',
      message: victoryMessage,
      payload: {
        monsterId: monster.id,
        monsterIds: defeatedMonsterIds,
        monsterName: defeatedDisplay,
        isBoss,
        expGained: totalExp,
        copperGained: totalCopper,
        lootSummary,
        templateIndex: renderedVictory.templateIndex,
      },
    };
    const rewardEvents = [...allLootEvents, ...equipmentDropEvents, ...levelResult.events];
    settlementLogEvents.push(...rewardEvents, victoryNarrativeEvent);

    // 保留回合结尾的胜利信号，补上结算经验；全局编年史另按奖励因果顺序写入。
    const settledVictory = (event: FactEvent): FactEvent => event.type === 'COMBAT_VICTORY'
      ? { ...event, payload: { ...event.payload, expGained: totalExp } }
      : event;
    const settledTurnEvents = step.events.map(settledVictory);
    const fightSummary = isBoss ? [victoryNarrativeEvent] : [];
    combatAfter = {
      ...combatAfter,
      log: [
        ...state.activeCombat.log,
        ...settledTurnEvents,
        ...rewardEvents,
        ...fightSummary,
      ],
    };
    collectedEvents = [...settledTurnEvents, ...rewardEvents, ...fightSummary];
  } else if (combatAfter.status === 'DEFEAT' && combatAfter.defeatRescue) {
    const rescue = combatAfter.defeatRescue;
    const rescuePlan = findShortestPath(
      state.world.currentNodeId,
      rescue.returnNodeId,
      state.world.edgeStatuses,
    );
    const rescueHours = Math.max(3, rescuePlan?.totalHours ?? 4);
    const rescueClock = advanceStateByHours(
      { ...state, rng: nextRng, activeCombat: null },
      rescueHours,
      { inTransit: true },
    );
    if (!rescueClock.ok) return { ...rescueClock, state };
    worldBase = rescueClock.state;
    nextRng = rescueClock.state.rng;
    collectedEvents.push(...rescueClock.events);

    nextPlayer = {
      ...rescueClock.state.player,
      inventory: nextPlayer.inventory,
      copper: rescue.copperAfter,
      hp: rescue.restoredHp,
      ether: rescue.restoredEther,
      stamina: Math.max(0, (rescueClock.state.player.stamina ?? MAX_DAILY_STAMINA) - 2),
      maxStamina: rescueClock.state.player.maxStamina ?? MAX_DAILY_STAMINA,
    };
    nextWorld = {
      ...rescueClock.state.world,
      currentNodeId: rescue.returnNodeId,
    };

    const renderedRescue = renderTemplateFromState(
      { rng: nextRng, narrative: rescueClock.state.narrative },
      'combat_defeat_rescue',
      {
        copperLost: rescue.copperLost,
        playerName: nextPlayer.name,
      },
    );
    nextRng = renderedRescue.rng;
    nextNarrative = renderedRescue.narrative;
    settlementLogEvents.push({
      turn: combatAfter.turn,
      type: 'COMBAT_DEFEAT_RESCUE',
      actor: 'SYSTEM',
      message: renderedRescue.text,
      payload: {
        ...rescue,
        templateIndex: renderedRescue.templateIndex,
      },
    });
  }

  let nextState: GameState = {
    ...worldBase,
    player: nextPlayer,
    world: nextWorld,
    codex: nextCodex,
    pityTracker: nextPity,
    rng: nextRng,
    narrative: nextNarrative,
    activeCombat: combatAfter,
    lastCombatLoot: lastLoot,
  };

  nextState = appendFactLogs(nextState, [
    ...step.events.filter((event) => event.type === 'ENEMY_FLED'),
    ...settlementLogEvents,
  ]);

  if (combatAfter.status === 'VICTORY') {
    for (const defId of defeatedMonsterIds) {
      const ecoUpdated = applyMonsterKillToEcology(nextState, defId);
      nextState = ecoUpdated.state;
      collectedEvents.push(...ecoUpdated.events);

      const questUpdated = recordQuestMonsterKill(nextState, defId);
      nextState = questUpdated.state;
      collectedEvents.push(...questUpdated.events);
    }

    const erinBond = addNpcAffinity(nextState, 'npc_erin', 3);
    nextState = erinBond.state;
    collectedEvents.push(...erinBond.events);

    const hasEliteOrLord = defeatedMonsterIds.some((id) => {
      const n = getMonsterById(id).niche;
      return n === 'APEX' || n === 'LORD';
    });
    if (hasEliteOrLord) {
      const selinaBond = addNpcAffinity(nextState, 'npc_selina', 8);
      nextState = selinaBond.state;
      collectedEvents.push(...selinaBond.events);

      const aldorBond = addNpcAffinity(nextState, 'npc_aldor', 8);
      nextState = aldorBond.state;
      collectedEvents.push(...aldorBond.events);
    }

    const storySynced = syncStoryUnlocks(nextState, { appendToLogs: true });
    nextState = storySynced.state;
    collectedEvents.push(...storySynced.events);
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
    getEquippedInstanceList(state.player),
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

export function getTavernRestCost(state: GameState): number {
  const discountRatio = getRescueDiscountRatio(state);
  return Math.max(
    1,
    Math.floor(MARKET_RULES_DATA.tavernRestCopperCost * (1 - discountRatio)),
  );
}

/**
 * 在灰棘堡「断剑与麦酒」酒馆花费铜币休整：回满 HP 与星素，并推进至次日清晨 08:00，同时刷新商行每日限购库存。
 */
export function restAtTavern(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法休整。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能休整过夜。', state, events: [] };
  }

  const cost = getTavernRestCost(state);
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
    getEquippedInstanceList(state.player),
  );
  const nextDay = state.world.day + 1;

  const restEvent: FactEvent = {
    turn: 0,
    type: 'TAVERN_RESTED',
    actor: 'PLAYER',
    message: `在「断剑与麦酒」酒馆支付 ${cost} 铜币安稳休整一夜，生命（${stats.maxHp}）、星素（${stats.maxEther}）与精力（${MAX_DAILY_STAMINA}/${MAX_DAILY_STAMINA}）全部回满，准备迎接第 ${nextDay} 日清晨。`,
    payload: {
      cost,
      dayAfter: nextDay,
      hourAfter: STARTING_HOUR,
      restoredHp: stats.maxHp,
      restoredEther: stats.maxEther,
    },
  };

  const stateAfterRest = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper - cost,
        hp: stats.maxHp,
        ether: stats.maxEther,
        stamina: MAX_DAILY_STAMINA,
        maxStamina: MAX_DAILY_STAMINA,
      },
    },
    [restEvent],
  );

  const miraBond = addNpcAffinity(stateAfterRest, 'npc_mira', 3);

  // 通过唯一跨日总入口 worldTick 推进至次日清晨 08:00（生态 -> 道路 -> 物价库存 -> 委托与简报）
  const ticked = advanceWorldDay(miraBond.state, { targetHour: STARTING_HOUR });
  if (!ticked.ok) return { ok: false, reason: ticked.reason, state, events: [] };

  return {
    ok: true,
    state: ticked.state,
    events: [restEvent, ...miraBond.events, ...ticked.events],
  };
}

/**
 * 在灰棘堡「断剑与麦酒」酒馆吧台打听北境传闻（纯函数本地模板渲染，确定性 RNG 抽取不重复单调）。
 */
export function listenTavernGossip(state: GameState): EngineActionOutcome<TavernGossipResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法在酒馆打听传闻。', state, events: [] };
  }

  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能打听吧台传闻。', state, events: [] };
  }

  const materialQuotes = getMaterialMarketQuotes(state);
  const hotQuote =
    [...materialQuotes].sort((a, b) => b.changeFromBasePct - a.changeFromBasePct)[0] ??
    materialQuotes[0];

  const disruptedConn = getAdjacentConnections(state.world.currentNodeId).find(({ edge }) => {
    const status = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
    return status === 'BLOCKED' || status === 'HAZARD';
  });
  const regionName = disruptedConn
    ? getRegionById(disruptedConn.edge.regionId).name
    : (hotQuote?.originRegionName ?? '青苔林道');
  const hotMaterialName = hotQuote?.name ?? '精炼铁锭';
  const hotMaterialPrice = hotQuote?.buyPrice ?? 75;

  const gossipSpec = selectTavernGossipSpec(state);
  const rendered = renderTemplateFromState(
    state,
    gossipSpec.category,
    {
      regionName,
      hotMaterialName,
      hotMaterialPrice,
      playerName: state.player.name,
      bountifulDaysLeft: gossipSpec.bountifulDaysLeft,
    },
    { filter: gossipSpec.filter },
  );

  const gossipEvent: FactEvent = {
    turn: 0,
    type: 'TAVERN_GOSSIP_HEARD',
    actor: 'SYSTEM',
    message: `🍺 ${rendered.text}`,
    payload: {
      templateIndex: rendered.templateIndex,
      regionName,
      hotMaterialName,
      hotMaterialPrice,
    },
  };

  let nextState = appendFactLogs(
    {
      ...state,
      rng: rendered.rng,
      narrative: {
        ...rendered.narrative,
        latestTavernGossip: rendered.text,
      },
    },
    [gossipEvent],
  );
  const miraBond = addNpcAffinity(nextState, 'npc_mira', 4);
  nextState = miraBond.state;

  return {
    ok: true,
    state: nextState,
    events: [gossipEvent, ...miraBond.events],
    meta: {
      text: rendered.text,
      templateIndex: rendered.templateIndex,
      regionName,
      hotMaterialName,
      hotMaterialPrice,
    },
  };
}

/**
 * E4：在酒馆雇佣 3 日同行的北境佣兵伙伴（加里克 / 伊拉拉 / 凯尔）。
 */
export function hireTavernCompanion(
  state: GameState,
  companionId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法招募同行佣兵。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能招募同行佣兵。', state, events: [] };
  }
  let comp;
  try {
    comp = getCompanionById(companionId);
  } catch {
    return { ok: false, reason: `未知同伴：${companionId}。`, state, events: [] };
  }
  const previous = state.activeCompanion;
  if (previous?.companionId === comp.id && previous.remainingDays > 0) {
    return { ok: false, reason: `「${comp.name}」已在队中，契约尚未到期。`, state, events: [] };
  }
  if (state.player.copper < comp.hireCost) {
    return {
      ok: false,
      reason: `雇佣「${comp.name}」需要 ${comp.hireCost} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const replacedCompanionId = previous && previous.remainingDays > 0 ? previous.companionId : null;
  const replacedName = COMPANIONS_DATA.find((candidate) => candidate.id === replacedCompanionId)?.name
    ?? replacedCompanionId;
  const replacementNotice = replacedName ? `「${replacedName}」已离队，由「${comp.name}」接替。` : '';
  const hireEvent: FactEvent = {
    turn: 0,
    type: 'COMPANION_HIRED',
    actor: 'PLAYER',
    message: `🤝 支付 ${comp.hireCost} 铜币签下契约，「${comp.name}」加入探索小队，将随行协同作战 ${comp.durationDays} 日！${replacementNotice}`,
    payload: { companionId: comp.id, hireCost: comp.hireCost, durationDays: comp.durationDays, replacedCompanionId },
  };

  const miraBond = addNpcAffinity(
    appendFactLogs(
      {
        ...state,
        player: {
          ...state.player,
          copper: state.player.copper - comp.hireCost,
        },
        activeCompanion: {
          companionId: comp.id,
          remainingDays: comp.durationDays,
          hiredOnDay: state.world.day,
        },
      },
      [hireEvent],
    ),
    'npc_mira',
    5,
  );

  return {
    ok: true,
    state: miraBond.state,
    events: [hireEvent, ...miraBond.events],
  };
}

/**
 * E4：结算挂起的荒野奇遇抉择（奖励铜币、回复、材料、声望/好感或触发遇敌）。
 */
export function resolveWildEventChoice(
  state: GameState,
  choiceId: string,
): EngineActionOutcome {
  if (!state.pendingWildEvent) {
    return { ok: false, reason: '当前没有等待抉择的荒野奇遇。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '请先完成当前战斗。', state, events: [] };
  }

  const { eventId } = state.pendingWildEvent;
  let wildEvent;
  try {
    wildEvent = getWildEventById(eventId);
  } catch {
    return { ok: false, reason: `未知荒野奇遇：${eventId}。`, state, events: [] };
  }
  const choice = wildEvent.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, reason: `奇遇「${wildEvent.title}」不存在选项「${choiceId}」。`, state, events: [] };
  }

  if (choice.copperDelta < 0 && state.player.copper < Math.abs(choice.copperDelta)) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${Math.abs(choice.copperDelta)} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedInstanceList(state.player),
  );

  let nextMaterials = state.player.inventory.materials;
  if (choice.grantMaterialId && choice.grantMaterialQty > 0) {
    nextMaterials = adjustRecordCount(nextMaterials, choice.grantMaterialId, choice.grantMaterialQty);
  }

  const nextHp = Math.max(1, Math.min(stats.maxHp, state.player.hp + choice.hpDelta));
  const nextEther = Math.max(0, Math.min(stats.maxEther, state.player.ether + choice.etherDelta));
  const nextCopper = Math.max(0, state.player.copper + choice.copperDelta);

  let nextPlayer = {
    ...state.player,
    hp: nextHp,
    ether: nextEther,
    copper: nextCopper,
    inventory: {
      ...state.player.inventory,
      materials: nextMaterials,
    },
  };
  let nextRng = state.rng;
  let nextDailyWildChestCount = state.world.dailyWildChestClaimedCount ?? 0;
  const chestEvents: FactEvent[] = [];
  if (choice.grantEquipmentChest) {
    if (nextDailyWildChestCount < MAX_DAILY_WILD_CHESTS) {
      const seq = allocateNextEquipmentSeq(nextPlayer);
      const [chestItem, rngAfterChest] = rollChestEquipment(
        {
          regionId: choice.grantEquipmentChest.regionId,
          minRarity: choice.grantEquipmentChest.minRarity,
          maxRarity: choice.grantEquipmentChest.maxRarity,
          maxAllowedTier: resolveUnlockedEquipmentTier(state),
          playerClassId: nextPlayer.classId,
          instanceId: makeEquipmentInstanceId(seq),
        },
        nextRng,
      );
      nextRng = rngAfterChest;
      nextPlayer = addEquipmentInstancesToPlayer(nextPlayer, [chestItem], seq + 1);
      nextDailyWildChestCount += 1;
      const chestLabel = formatInstanceDisplayName(chestItem);
      chestEvents.push({
        turn: 0,
        type: 'EQUIPMENT_DROPPED',
        actor: 'SYSTEM',
        message: `🎁 在奇遇宝箱中发掘出装备「${chestLabel}」！（已收入行囊；今日奇遇宝箱 ${nextDailyWildChestCount}/${MAX_DAILY_WILD_CHESTS}）`,
        payload: {
          fromWildEventId: wildEvent.id,
          choiceId: choice.id,
          instanceId: chestItem.instanceId,
          templateId: chestItem.templateId,
          rarity: chestItem.rarity,
        },
      });
    } else {
      const fallbackDust = 4;
      const fallbackCopper = 15;
      nextPlayer = {
        ...nextPlayer,
        forgeDust: nextPlayer.forgeDust + fallbackDust,
        copper: nextPlayer.copper + fallbackCopper,
      };
      chestEvents.push({
        turn: 0,
        type: 'WILD_EVENT_RESOLVED',
        actor: 'SYSTEM',
        message: `🧳 今日奇遇装备宝箱已达上限（${nextDailyWildChestCount}/${MAX_DAILY_WILD_CHESTS}），未再析出成装，箱底残余化作 ${fallbackDust} 枚锻尘与 ${fallbackCopper} 铜币。`,
        payload: {
          fromWildEventId: wildEvent.id,
          choiceId: choice.id,
          chestLimitReached: true,
          dailyWildChestClaimedCount: nextDailyWildChestCount,
          maxDailyWildChests: MAX_DAILY_WILD_CHESTS,
          fallbackForgeDust: fallbackDust,
          fallbackCopper,
        },
      });
    }
  }

  const resolvedEvent: FactEvent = {
    turn: 0,
    type: 'WILD_EVENT_RESOLVED',
    actor: 'PLAYER',
    message: `🧭 【${wildEvent.title}】选择「${choice.label}」：${choice.outcomeText}`,
    payload: {
      eventId: wildEvent.id,
      choiceId: choice.id,
      copperDelta: choice.copperDelta,
      hpDelta: choice.hpDelta,
      etherDelta: choice.etherDelta,
    },
  };

  let nextState: GameState = appendFactLogs(
    {
      ...state,
      rng: nextRng,
      pendingWildEvent: null,
      player: nextPlayer,
      world: {
        ...state.world,
        dailyWildChestClaimedCount: nextDailyWildChestCount,
      },
    },
    [resolvedEvent, ...chestEvents],
  );
  const collectedEvents: FactEvent[] = [resolvedEvent, ...chestEvents];

  if (choice.factionId && choice.reputationDelta !== 0) {
    const repRes = addFactionReputation(nextState, choice.factionId, choice.reputationDelta);
    nextState = repRes.state;
    collectedEvents.push(...repRes.events);
  }
  if (choice.npcId && choice.affinityDelta !== 0) {
    const bondRes = addNpcAffinity(nextState, choice.npcId, choice.affinityDelta);
    nextState = bondRes.state;
    collectedEvents.push(...bondRes.events);
  }

  if (choice.triggerCombatMonsterId) {
    const region = getRegionById(getNodeById(nextState.world.currentNodeId).regionId);
    const regionalPredatorId = wildEvent.regionId === 'ANY' && region.isWilderness
      ? getRegionPrimaryPredatorId(region.id)
      : null;
    const mon = getMonsterById(regionalPredatorId ?? choice.triggerCombatMonsterId);
    const combatState = buildWildernessCombatState(nextState, {
      monsterId: mon.id,
    });
    const encounterFact: FactEvent = {
      turn: 0,
      type: 'ENCOUNTER_TRIGGERED',
      actor: 'SYSTEM',
      message: `⚔️ 奇遇触发遇敌：迎面遭遇「${mon.name}」！`,
      payload: { monsterId: mon.id, fromWildEventId: wildEvent.id },
    };
    nextState = appendFactLogs(
      {
        ...nextState,
        codex: recordMonsterEncounter(nextState.codex, mon.id),
        activeCombat: combatState,
        lastCombatLoot: null,
      },
      [encounterFact],
    );
    collectedEvents.push(encounterFact);
  }

  const questSynced = syncQuestReadiness(nextState);
  const storySynced = syncStoryUnlocks(questSynced.state, { appendToLogs: true });
  return {
    ok: true,
    state: storySynced.state,
    events: [...collectedEvents, ...questSynced.events, ...storySynced.events],
  };
}
