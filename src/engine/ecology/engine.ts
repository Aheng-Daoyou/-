import {
  EDGES_DATA,
  getMonsterById,
  getNodeById,
  getRegionById,
  MATERIALS_DATA,
  QUESTS_DATA,
  REGIONS_DATA,
} from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import { nextInt, type RngState } from '../rng.ts';
import type { EdgeStatus, FactEvent, GameState } from '../types.ts';
import type {
  EcologyBriefingItem,
  EcologyDensity,
  EcologyMarketRipple,
  RegionActiveEvent,
  RegionEcologyState,
  RegionEcologySummaryView,
  RegionEventType,
} from './types.ts';

export const ECOLOGY_PREY_SPILLOVER_THRESHOLD = 25;
export const ECOLOGY_PREDATOR_GROWTH_PREY_THRESHOLD = 40;
export const ECOLOGY_PREDATOR_BLOCKADE_THRESHOLD = 80;
export const ECOLOGY_APEX_PRESSURE_THRESHOLD = 65;
export const ECOLOGY_ROAD_RECOVERY_DAYS = 3;
export const ECOLOGY_LORD_BOUNTIFUL_DAYS = 14;
export const BLOCKADE_CLEAR_TARGET_KILLS = 4;

export const EVENT_PRIORITY: Readonly<Record<RegionEventType, number>> = {
  ROAD_BLOCKADE: 100,
  PREDATOR_SPILLOVER: 80,
  APEX_AWAKENING: 50,
  BOUNTIFUL_HARVEST: 30,
};

function clampDensity(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * 获取指定野外区域连通灰棘堡的主干商路边 ID（若为城镇或无直连边则返回 null）。
 */
export function getRegionPrimaryTradeEdgeId(regionId: string): string | null {
  const directEdge = EDGES_DATA.find(
    (e) =>
      e.regionId === regionId &&
      (e.fromNodeId === 'town_greythorn' || e.toNodeId === 'town_greythorn'),
  );
  if (directEdge) {
    return directEdge.id;
  }
  const fallbackEdge = EDGES_DATA.find((e) => e.regionId === regionId);
  return fallbackEdge ? fallbackEdge.id : null;
}

/**
 * 获取区域主要掠食者 ID（用于封路突入清剿与外溢遭遇注入）。
 */
export function getRegionPrimaryPredatorId(regionId: string): string | null {
  const region = getRegionById(regionId);
  return region.monsterNiches.predator[0] ?? null;
}

/**
 * 根据道路状态返回遇敌率倍率：OPEN=1.0, HAZARD=2.0, BLOCKED=0（阻断普通通行）。
 */
export function getEdgeEncounterMultiplier(status: EdgeStatus): number {
  if (status === 'HAZARD') return 2.0;
  if (status === 'BLOCKED') return 0;
  return 1.0;
}

export function getRoadStatusLabel(status: EdgeStatus): string {
  if (status === 'BLOCKED') return '封锁 (BLOCKED)';
  if (status === 'HAZARD') return '警戒 (HAZARD)';
  return '畅通 (OPEN)';
}

/**
 * 构建所有野外区域的初始四层生态位状态表（唯一真源来自 data/map/regions.json）。
 */
export function createInitialEcologyState(): Readonly<Record<string, RegionEcologyState>> {
  const map: Record<string, RegionEcologyState> = {};
  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    map[region.id] = {
      regionId: region.id,
      density: {
        prey: clampDensity(region.defaultEcology.prey),
        predator: clampDensity(region.defaultEcology.predator),
        apex: clampDensity(region.defaultEcology.apex),
        lord: clampDensity(region.defaultEcology.lord),
      },
      activeEvent: null,
      queuedEvents: [],
      eliteRespawnDaysLeft: {},
      roadRecoveryDaysLeft: 0,
      bountifulDaysLeft: 0,
    };
  }
  return map;
}

export function createRegionEvent(
  type: RegionEventType,
  regionId: string,
  day: number,
  overrides?: Partial<Pick<RegionActiveEvent, 'spilloverDays' | 'clearedKills' | 'remainingDays'>>,
): RegionActiveEvent {
  const region = getRegionById(regionId);
  const primaryEdgeId = getRegionPrimaryTradeEdgeId(regionId);
  const predatorId = getRegionPrimaryPredatorId(regionId);
  const predatorName = predatorId ? getMonsterById(predatorId).name : '中层掠食者';
  const apexId = region.monsterNiches.apex[0];
  const apexName = apexId ? getMonsterById(apexId).name : '区域精英';

  switch (type) {
    case 'ROAD_BLOCKADE':
      return {
        id: `ev_${regionId}_blockade_d${day}`,
        type,
        regionId,
        title: `${region.name}商路封锁`,
        description: `${predatorName}大规模盘踞主干商路，商队与常规通行被迫中断，需清剿掠食者或完成公会疏通委托以恢复畅通。`,
        startedDay: day,
        affectedEdgeId: primaryEdgeId,
        roadStatus: 'BLOCKED',
        priority: EVENT_PRIORITY.ROAD_BLOCKADE,
        remainingDays: overrides?.remainingDays ?? null,
        spilloverDays: overrides?.spilloverDays ?? 0,
        clearedKills: overrides?.clearedKills ?? 0,
        clearTargetKills: BLOCKADE_CLEAR_TARGET_KILLS,
      };
    case 'PREDATOR_SPILLOVER':
      return {
        id: `ev_${regionId}_spillover_d${day}`,
        type,
        regionId,
        title: `${predatorName}饥饿外溢`,
        description: `${region.name}底层猎物骤减，饥饿的${predatorName}正逼近商路边缘骚扰过往旅人，道路进入警戒状态（遇敌率翻倍）。`,
        startedDay: day,
        affectedEdgeId: primaryEdgeId,
        roadStatus: 'HAZARD',
        priority: EVENT_PRIORITY.PREDATOR_SPILLOVER,
        remainingDays: overrides?.remainingDays ?? null,
        spilloverDays: overrides?.spilloverDays ?? 1,
        clearedKills: overrides?.clearedKills ?? 0,
        clearTargetKills: BLOCKADE_CLEAR_TARGET_KILLS,
      };
    case 'APEX_AWAKENING':
      return {
        id: `ev_${regionId}_apex_d${day}`,
        type,
        regionId,
        title: `精英异动：${apexName}巡游`,
        description: `${region.name}星素波动加剧，精英魔物「${apexName}」频繁现身巢穴周边，狩猎压制可稳定区域生态。`,
        startedDay: day,
        affectedEdgeId: null,
        roadStatus: null,
        priority: EVENT_PRIORITY.APEX_AWAKENING,
        remainingDays: overrides?.remainingDays ?? 3,
        spilloverDays: 0,
        clearedKills: 0,
        clearTargetKills: 1,
      };
    case 'BOUNTIFUL_HARVEST':
      return {
        id: `ev_${regionId}_bountiful_d${day}`,
        type,
        regionId,
        title: `${region.name}丰饶期（14日）`,
        description: `区域领主压制解除后地脉趋于温和，${region.name}进入长达 ${ECOLOGY_LORD_BOUNTIFUL_DAYS} 个游戏日的丰饶期，野外采集产出 +25% 且商行供给充裕。`,
        startedDay: day,
        affectedEdgeId: null,
        roadStatus: null,
        priority: EVENT_PRIORITY.BOUNTIFUL_HARVEST,
        remainingDays: overrides?.remainingDays ?? ECOLOGY_LORD_BOUNTIFUL_DAYS,
        spilloverDays: 0,
        clearedKills: 0,
        clearTargetKills: 0,
      };
  }
}

/**
 * 区域互斥主控事件槽调度器：
 * - 每个区域同一时刻最多 1 个 activeEvent；
 * - 若新事件优先级更高，则接管主控槽（同源外溢升级为封锁时直接晋升，不留旧外溢在队列）；
 * - 若新事件优先级不高于当前主控事件，则按类型去重排入 queuedEvents，绝不同时修改同一条道路状态。
 */
export function enqueueOrActivateRegionEvent(
  regionState: RegionEcologyState,
  candidate: RegionActiveEvent,
): {
  readonly regionState: RegionEcologyState;
  readonly activated: boolean;
  readonly queued: boolean;
} {
  const current = regionState.activeEvent;

  if (!current) {
    return {
      regionState: {
        ...regionState,
        activeEvent: candidate,
        queuedEvents: regionState.queuedEvents.filter((e) => e.type !== candidate.type),
      },
      activated: true,
      queued: false,
    };
  }

  if (current.type === candidate.type) {
    // 同一类型事件原位刷新，不重复入队
    const merged: RegionActiveEvent = {
      ...current,
      spilloverDays: Math.max(current.spilloverDays, candidate.spilloverDays),
      remainingDays: candidate.remainingDays ?? current.remainingDays,
    };
    return {
      regionState: {
        ...regionState,
        activeEvent: merged,
      },
      activated: false,
      queued: false,
    };
  }

  if (candidate.priority > current.priority) {
    // 若由饥饿外溢晋升为商路封锁，继承已击杀清剿进度，不再把旧外溢留入队列
    const isEscalation =
      current.type === 'PREDATOR_SPILLOVER' && candidate.type === 'ROAD_BLOCKADE';
    const promoted: RegionActiveEvent = isEscalation
      ? {
          ...candidate,
          clearedKills: current.clearedKills,
        }
      : candidate;

    const nextQueue = regionState.queuedEvents.filter(
      (e) => e.type !== candidate.type && e.type !== current.type,
    );
    if (!isEscalation) {
      nextQueue.push(current);
      nextQueue.sort((a, b) => b.priority - a.priority);
    }

    return {
      regionState: {
        ...regionState,
        activeEvent: promoted,
        queuedEvents: nextQueue,
      },
      activated: true,
      queued: false,
    };
  }

  // 当前主控事件优先级 >= 新事件：新事件仅入队（按类型去重），不干扰当前主控事件与道路状态
  const alreadyQueued = regionState.queuedEvents.some((e) => e.type === candidate.type);
  if (alreadyQueued) {
    return {
      regionState,
      activated: false,
      queued: false,
    };
  }

  const nextQueue = [...regionState.queuedEvents, candidate].sort(
    (a, b) => b.priority - a.priority,
  );
  return {
    regionState: {
      ...regionState,
      queuedEvents: nextQueue,
    },
    activated: false,
    queued: true,
  };
}

/**
 * 清除当前主控事件，并从 queuedEvents 晋升最高优先级的有效排队事件。
 */
export function clearActiveRegionEvent(regionState: RegionEcologyState): RegionEcologyState {
  if (!regionState.activeEvent) {
    return regionState;
  }
  const [nextActive, ...rest] = regionState.queuedEvents;
  return {
    ...regionState,
    activeEvent: nextActive ?? null,
    queuedEvents: rest,
  };
}

/**
 * 检查某魔物当前是否处于精英/领主重生冷却期。
 */
export function getMonsterRespawnCooldownDays(state: GameState, monsterId: string): number {
  const mon = getMonsterById(monsterId);
  const regionEco = state.ecology[mon.regionId];
  if (!regionEco) return 0;
  return Math.max(0, Math.floor(regionEco.eliteRespawnDaysLeft[monsterId] ?? 0));
}

/**
 * 玩家击杀魔物后的实时生态密度微调 + 精英冷却 + 封锁清剿计数。
 */
export function applyMonsterKillToEcology(
  state: GameState,
  monsterId: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  const mon = getMonsterById(monsterId);
  const regionEco = state.ecology[mon.regionId];
  if (!regionEco) {
    return { state, events: [] };
  }

  const events: FactEvent[] = [];
  let nextDensity: EcologyDensity = { ...regionEco.density };
  const nextRespawns: Record<string, number> = { ...regionEco.eliteRespawnDaysLeft };
  let nextActive = regionEco.activeEvent;
  let nextQueued = regionEco.queuedEvents;
  let nextBountiful = regionEco.bountifulDaysLeft;

  if (mon.niche === 'PREY') {
    nextDensity = {
      ...nextDensity,
      prey: clampDensity(nextDensity.prey - 8),
    };
  } else if (mon.niche === 'PREDATOR') {
    nextDensity = {
      ...nextDensity,
      predator: clampDensity(nextDensity.predator - 7),
    };
    if (
      nextActive &&
      (nextActive.type === 'PREDATOR_SPILLOVER' || nextActive.type === 'ROAD_BLOCKADE')
    ) {
      nextActive = {
        ...nextActive,
        clearedKills: nextActive.clearedKills + 1,
      };
    }
  } else if (mon.niche === 'APEX') {
    nextDensity = {
      ...nextDensity,
      apex: 0,
      predator: clampDensity(nextDensity.predator - 12),
    };
    if (mon.respawnCooldownDays > 0) {
      nextRespawns[mon.id] = mon.respawnCooldownDays;
    }
    if (nextActive?.type === 'APEX_AWAKENING') {
      const [promoted, ...rest] = nextQueued;
      nextActive = promoted ?? null;
      nextQueued = rest;
    }
    events.push({
      turn: 0,
      type: 'ECOLOGY_SHIFTED',
      actor: 'SYSTEM',
      message: `精英魔物「${mon.name}」已被讨伐，${getRegionById(mon.regionId).name}骚乱得到压制（重生冷却 ${mon.respawnCooldownDays} 游戏日）。`,
      payload: {
        regionId: mon.regionId,
        monsterId: mon.id,
        respawnCooldownDays: mon.respawnCooldownDays,
      },
    });
  } else if (mon.niche === 'LORD') {
    nextDensity = {
      ...nextDensity,
      lord: 0,
    };
    if (mon.respawnCooldownDays > 0) {
      nextRespawns[mon.id] = mon.respawnCooldownDays;
    }
    nextBountiful = ECOLOGY_LORD_BOUNTIFUL_DAYS;
    const bountifulEvent = createRegionEvent('BOUNTIFUL_HARVEST', mon.regionId, state.world.day);
    const scheduled = enqueueOrActivateRegionEvent(
      {
        ...regionEco,
        density: nextDensity,
        activeEvent: nextActive,
        queuedEvents: nextQueued,
        eliteRespawnDaysLeft: nextRespawns,
        bountifulDaysLeft: nextBountiful,
      },
      bountifulEvent,
    );
    nextActive = scheduled.regionState.activeEvent;
    nextQueued = scheduled.regionState.queuedEvents;
    events.push({
      turn: 0,
      type: 'ECOLOGY_EVENT_TRIGGERED',
      actor: 'SYSTEM',
      message: `区域领主「${mon.name}」倒下，${getRegionById(mon.regionId).name}进入持续 ${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日的丰饶期！`,
      payload: {
        regionId: mon.regionId,
        eventType: 'BOUNTIFUL_HARVEST',
        bountifulDays: ECOLOGY_LORD_BOUNTIFUL_DAYS,
      },
    });
  }

  let updatedRegionEco: RegionEcologyState = {
    ...regionEco,
    density: nextDensity,
    activeEvent: nextActive,
    queuedEvents: nextQueued,
    eliteRespawnDaysLeft: nextRespawns,
    bountifulDaysLeft: nextBountiful,
  };

  let nextState: GameState = {
    ...state,
    ecology: {
      ...state.ecology,
      [mon.regionId]: updatedRegionEco,
    },
  };

  // 击败区域领主后立刻刷新当日《每日生态简报》并清空旧酒馆传闻，使 14 日丰饶期即刻呈现在公会与酒馆中
  if (mon.niche === 'LORD') {
    nextState = {
      ...nextState,
      dailyBriefings: generateDailyEcologyBriefings(nextState),
      narrative: {
        ...nextState.narrative,
        latestTavernGossip: null,
      },
    };
  }

  if (events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  // 若区域正处于外溢/封锁且没有进行中的该区「疏通商路」委托，累计清剿 4 只中层掠食者即可直接疏通商路
  if (
    mon.niche === 'PREDATOR' &&
    updatedRegionEco.activeEvent &&
    (updatedRegionEco.activeEvent.type === 'PREDATOR_SPILLOVER' ||
      updatedRegionEco.activeEvent.type === 'ROAD_BLOCKADE') &&
    updatedRegionEco.activeEvent.clearedKills >= updatedRegionEco.activeEvent.clearTargetKills
  ) {
    const hasActiveClearanceQuest = QUESTS_DATA.some((q) => {
      if (q.category !== 'ROAD_CLEARANCE' || q.regionId !== mon.regionId) return false;
      const prog = nextState.quests[q.id];
      return prog?.status === 'ACTIVE' || prog?.status === 'READY';
    });

    if (!hasActiveClearanceQuest) {
      const resolved = resolveRegionRoadDisruption(
        nextState,
        mon.regionId,
        `已清剿 ${updatedRegionEco.activeEvent.clearedKills} 只${mon.name}，商路障碍解除`,
      );
      return {
        state: resolved.state,
        events: [...events, ...resolved.events],
      };
    }
  }

  return { state: nextState, events };
}

/**
 * 玩家采集资源时微调对应野外区域底层生态供给密度。
 */
export function applyGatherToEcology(
  state: GameState,
  nodeId: string,
  totalGatheredQty: number,
): GameState {
  if (totalGatheredQty <= 0) {
    return state;
  }
  const node = getNodeById(nodeId);
  const regionEco = state.ecology[node.regionId];
  if (!regionEco) {
    return state;
  }
  const delta = Math.min(3, Math.max(1, totalGatheredQty));
  return {
    ...state,
    ecology: {
      ...state.ecology,
      [node.regionId]: {
        ...regionEco,
        density: {
          ...regionEco.density,
          prey: clampDensity(regionEco.density.prey - delta),
        },
      },
    },
  };
}

/**
 * 完成清剿 / 交付疏通商路委托后：解除区域道路封锁或外溢事件、恢复道路为 OPEN、并开启 3 游戏日物价回落期。
 */
export function resolveRegionRoadDisruption(
  state: GameState,
  regionId: string,
  reasonLabel: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  const regionEco = state.ecology[regionId];
  if (!regionEco) {
    return { state, events: [] };
  }

  const primaryEdgeId = getRegionPrimaryTradeEdgeId(regionId);
  const prevEdgeStatus = primaryEdgeId
    ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';

  const isRoadEvent =
    regionEco.activeEvent?.type === 'PREDATOR_SPILLOVER' ||
    regionEco.activeEvent?.type === 'ROAD_BLOCKADE';

  const clearedEcoBase = isRoadEvent ? clearActiveRegionEvent(regionEco) : regionEco;
  const stabilizedEco: RegionEcologyState = {
    ...clearedEcoBase,
    density: {
      ...clearedEcoBase.density,
      prey: Math.max(clearedEcoBase.density.prey, 35),
      predator: Math.min(clearedEcoBase.density.predator, 48),
    },
    roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
  };

  const nextEdgeStatuses: Record<string, EdgeStatus> = { ...state.world.edgeStatuses };
  if (primaryEdgeId) {
    nextEdgeStatuses[primaryEdgeId] = stabilizedEco.activeEvent?.roadStatus ?? 'OPEN';
  }

  const events: FactEvent[] = [];
  const region = getRegionById(regionId);
  if (isRoadEvent && regionEco.activeEvent) {
    events.push({
      turn: 0,
      type: 'ECOLOGY_EVENT_RESOLVED',
      actor: 'SYSTEM',
      message: `【${region.name}】${regionEco.activeEvent.title}已解除（${reasonLabel}），商路恢复畅通，物价将在 ${ECOLOGY_ROAD_RECOVERY_DAYS} 个游戏日内逐步回落。`,
      payload: {
        regionId,
        eventType: regionEco.activeEvent.type,
        roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
      },
    });
  }

  if (primaryEdgeId && prevEdgeStatus !== 'OPEN') {
    events.push({
      turn: 0,
      type: 'ROAD_STATUS_CHANGED',
      actor: 'SYSTEM',
      message: `【道路畅通】${region.name}主干商路状态由「${getRoadStatusLabel(prevEdgeStatus)}」恢复为「畅通 (OPEN)」。`,
      payload: {
        regionId,
        edgeId: primaryEdgeId,
        fromStatus: prevEdgeStatus,
        toStatus: 'OPEN',
      },
    });
  }

  let nextState: GameState = {
    ...state,
    world: {
      ...state.world,
      edgeStatuses: nextEdgeStatuses,
    },
    ecology: {
      ...state.ecology,
      [regionId]: stabilizedEco,
    },
  };

  if (events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  return { state: nextState, events };
}

/**
 * 每日推进 Step 1：按蓝图规则演进全部野外区域 4 层生态密度与冷却计数。
 */
export function evolveAllRegionsEcology(
  ecology: Readonly<Record<string, RegionEcologyState>>,
  rng: RngState,
): {
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly rng: RngState;
} {
  let currentRng = rng;
  const nextEcology: Record<string, RegionEcologyState> = {};

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    const prev = ecology[region.id] ?? {
      regionId: region.id,
      density: { ...region.defaultEcology },
      activeEvent: null,
      queuedEvents: [],
      eliteRespawnDaysLeft: {},
      roadRecoveryDaysLeft: 0,
      bountifulDaysLeft: 0,
    };

    // 1. 递减精英/领主重生冷却
    const nextRespawns: Record<string, number> = {};
    let apexRespawned = false;
    let lordRespawned = false;
    for (const [monId, daysLeft] of Object.entries(prev.eliteRespawnDaysLeft)) {
      const nextDays = Math.max(0, Math.floor(daysLeft) - 1);
      if (nextDays > 0) {
        nextRespawns[monId] = nextDays;
      } else {
        const mon = getMonsterById(monId);
        if (mon.niche === 'APEX') apexRespawned = true;
        if (mon.niche === 'LORD') lordRespawned = true;
      }
    }

    const nextRoadRecovery = Math.max(0, prev.roadRecoveryDaysLeft - 1);
    const nextBountiful = Math.max(0, prev.bountifulDaysLeft - 1);

    // 2. 四层密度自然演进（底层自然增长 +6、受中层捕食消耗；中层依赖底层）
    const [noise, rngAfterNoise] = nextInt(currentRng, -1, 1);
    currentRng = rngAfterNoise;

    const { prey, predator, apex, lord } = prev.density;
    const preyGrowth = 6 + (nextBountiful > 0 ? 2 : 0);
    const predatorConsumption = Math.round(predator * 0.1);
    const nextPrey = clampDensity(prey + preyGrowth - predatorConsumption + noise);

    let predatorDelta = 0;
    if (prey >= ECOLOGY_PREDATOR_GROWTH_PREY_THRESHOLD) {
      // 自然承载力阻尼：无人干预时掠食者在 66~75 区间柔性震荡，减少无端长期封路，但仍保留生态波动与玩家干预触发空间
      if (predator >= 75) {
        predatorDelta = -1;
      } else if (predator >= 66) {
        predatorDelta = 1;
      } else {
        predatorDelta = 3;
      }
      if (apex >= 55) {
        predatorDelta -= 2;
      }
    } else if (prey < ECOLOGY_PREY_SPILLOVER_THRESHOLD) {
      // 底层猎物枯竭：掠食者饥饿缓慢损耗（保留足够时间触发外溢与封锁，同时 100 天长跑可自然回落）
      predatorDelta = predator >= 55 ? -4 : -2;
    } else {
      // 25..39 过渡区间：轻度自然波动
      predatorDelta = predator > 62 ? -2 : 0;
    }
    const nextPredator = clampDensity(predator + predatorDelta);

    // 精英演进
    let nextApex = apex;
    const hasApex = region.monsterNiches.apex.length > 0;
    const apexOnCooldown = region.monsterNiches.apex.some((id) => (nextRespawns[id] ?? 0) > 0);
    if (!hasApex || apexOnCooldown) {
      nextApex = 0;
    } else if (apexRespawned) {
      nextApex = 25;
    } else if (nextPredator >= ECOLOGY_APEX_PRESSURE_THRESHOLD) {
      nextApex = clampDensity(apex + 8);
    } else if (apex < 25) {
      nextApex = clampDensity(apex + 2);
    } else if (apex > 35) {
      nextApex = clampDensity(apex - 2);
    }

    // 领主演进
    let nextLord = lord;
    const hasLord = region.monsterNiches.lord.length > 0;
    const lordOnCooldown = region.monsterNiches.lord.some((id) => (nextRespawns[id] ?? 0) > 0);
    if (!hasLord || lordOnCooldown) {
      nextLord = 0;
    } else if (lordRespawned) {
      nextLord = 100;
    }

    nextEcology[region.id] = {
      ...prev,
      density: {
        prey: nextPrey,
        predator: nextPredator,
        apex: nextApex,
        lord: nextLord,
      },
      eliteRespawnDaysLeft: nextRespawns,
      roadRecoveryDaysLeft: nextRoadRecovery,
      bountifulDaysLeft: nextBountiful,
    };
  }

  return {
    ecology: nextEcology,
    rng: currentRng,
  };
}

/**
 * 每日推进 Step 2：按生态密度与区域互斥事件槽规则，更新主控事件并同步关联道路状态（OPEN / HAZARD / BLOCKED）。
 */
export function updateRegionEventsAndRoads(
  ecology: Readonly<Record<string, RegionEcologyState>>,
  edgeStatuses: Readonly<Record<string, EdgeStatus>>,
  day: number,
): {
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly edgeStatuses: Readonly<Record<string, EdgeStatus>>;
  readonly events: readonly FactEvent[];
} {
  const nextEcology: Record<string, RegionEcologyState> = {};
  const nextEdgeStatuses: Record<string, EdgeStatus> = { ...edgeStatuses };
  const events: FactEvent[] = [];

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    let regState = ecology[region.id];
    if (!regState) {
      continue;
    }

    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const prevRoadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    // 2a. 先处理带 remainingDays 的主控事件倒计时自然到期
    if (regState.activeEvent && regState.activeEvent.remainingDays !== null) {
      const nextRem =
        regState.activeEvent.type === 'BOUNTIFUL_HARVEST'
          ? regState.bountifulDaysLeft
          : regState.activeEvent.remainingDays - 1;
      if (nextRem <= 0) {
        const expired = regState.activeEvent;
        regState = clearActiveRegionEvent(regState);
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_RESOLVED',
          actor: 'SYSTEM',
          message: `【${region.name}】区域事件「${expired.title}」已自然结束。`,
          payload: { regionId: region.id, eventType: expired.type },
        });
      } else {
        regState = {
          ...regState,
          activeEvent: { ...regState.activeEvent, remainingDays: nextRem },
        };
      }
    }

    const { prey, predator, apex } = regState.density;

    // 2b. 检查既有道路危机是否因生态自然回稳而消退（100 天无干预演化防死锁）
    if (
      regState.activeEvent &&
      (regState.activeEvent.type === 'PREDATOR_SPILLOVER' ||
        regState.activeEvent.type === 'ROAD_BLOCKADE')
    ) {
      const crisisSubsided =
        prey >= 35 && predator < 55 && regState.activeEvent.startedDay < day;
      if (crisisSubsided) {
        const resolvedEv = regState.activeEvent;
        regState = {
          ...clearActiveRegionEvent(regState),
          roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
        };
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_RESOLVED',
          actor: 'SYSTEM',
          message: `【${region.name}】随着种群趋稳，「${resolvedEv.title}」逐渐平息，商路重新开放。`,
          payload: { regionId: region.id, eventType: resolvedEv.type },
        });
      }
    }

    // 2c. 按蓝图规则判定新触发事件并通过互斥槽调度
    // 规则 A：中层掠食者 >= 80 -> 立即触发「商路封锁」(BLOCKED)
    if (predator >= ECOLOGY_PREDATOR_BLOCKADE_THRESHOLD) {
      const blockade = createRegionEvent('ROAD_BLOCKADE', region.id, day);
      const res = enqueueOrActivateRegionEvent(regState, blockade);
      regState = res.regionState;
      if (res.activated) {
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_TRIGGERED',
          actor: 'SYSTEM',
          message: `【生态危机】${region.name}中层掠食者密度高达 ${predator}，触发「${blockade.title}」！`,
          payload: {
            regionId: region.id,
            eventType: blockade.type,
            edgeId: primaryEdgeId,
            predator,
          },
        });
      }
    } else if (prey < ECOLOGY_PREY_SPILLOVER_THRESHOLD && predator >= 15) {
      // 规则 B：底层猎物被刷至 < 25 -> 掠食者饥饿外溢；若连续 2 日仍未缓解，升级为商路封锁 (BLOCKED)
      if (regState.activeEvent?.type === 'PREDATOR_SPILLOVER') {
        const nextSpillDays = regState.activeEvent.spilloverDays + 1;
        if (nextSpillDays >= 2) {
          const blockade = createRegionEvent('ROAD_BLOCKADE', region.id, day, {
            spilloverDays: nextSpillDays,
          });
          const res = enqueueOrActivateRegionEvent(regState, blockade);
          regState = res.regionState;
          if (res.activated) {
            events.push({
              turn: 0,
              type: 'ECOLOGY_EVENT_TRIGGERED',
              actor: 'SYSTEM',
              message: `【商路封锁】${region.name}猎物持续枯竭（底层密度 ${prey}），饥饿外溢升级为「${blockade.title}」！`,
              payload: {
                regionId: region.id,
                eventType: blockade.type,
                edgeId: primaryEdgeId,
                prey,
                predator,
              },
            });
          }
        } else {
          regState = {
            ...regState,
            activeEvent: {
              ...regState.activeEvent,
              spilloverDays: nextSpillDays,
            },
          };
        }
      } else if (regState.activeEvent?.type !== 'ROAD_BLOCKADE') {
        const spillover = createRegionEvent('PREDATOR_SPILLOVER', region.id, day, {
          spilloverDays: 1,
        });
        const res = enqueueOrActivateRegionEvent(regState, spillover);
        regState = res.regionState;
        if (res.activated) {
          events.push({
            turn: 0,
            type: 'ECOLOGY_EVENT_TRIGGERED',
            actor: 'SYSTEM',
            message: `【生态预警】${region.name}底层猎物骤减至 ${prey}，触发「${spillover.title}」，商路遇敌率翻倍！`,
            payload: {
              regionId: region.id,
              eventType: spillover.type,
              edgeId: primaryEdgeId,
              prey,
              predator,
            },
          });
        }
      }
    }

    // 规则 C：精英高活跃度事件（优先级 50，受区域互斥槽约束，不可覆盖商路封锁/外溢）
    if (region.monsterNiches.apex.length > 0 && apex >= 60) {
      const apexEv = createRegionEvent('APEX_AWAKENING', region.id, day);
      const res = enqueueOrActivateRegionEvent(regState, apexEv);
      regState = res.regionState;
      if (res.activated) {
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_TRIGGERED',
          actor: 'SYSTEM',
          message: `【精英异动】${apexEv.description}`,
          payload: { regionId: region.id, eventType: apexEv.type, apex },
        });
      }
    }

    // 2d. 根据当前唯一主控事件同步主干道路状态
    if (primaryEdgeId) {
      const nextRoadStatus: EdgeStatus = regState.activeEvent?.roadStatus ?? 'OPEN';
      nextEdgeStatuses[primaryEdgeId] = nextRoadStatus;
      if (nextRoadStatus !== prevRoadStatus) {
        events.push({
          turn: 0,
          type: 'ROAD_STATUS_CHANGED',
          actor: 'SYSTEM',
          message: `【道路状态变更】${region.name}商路已变为「${getRoadStatusLabel(nextRoadStatus)}」。`,
          payload: {
            regionId: region.id,
            edgeId: primaryEdgeId,
            fromStatus: prevRoadStatus,
            toStatus: nextRoadStatus,
          },
        });
      }
    }

    nextEcology[region.id] = regState;
  }

  return {
    ecology: nextEcology,
    edgeStatuses: nextEdgeStatuses,
    events,
  };
}

/**
 * 构建每天清晨 2–3 条《每日生态简报》卷轴条目。
 */
export function generateDailyEcologyBriefings(
  state: Pick<GameState, 'world' | 'ecology' | 'market'>,
): readonly EcologyBriefingItem[] {
  const day = state.world.day;
  const items: EcologyBriefingItem[] = [];

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness) continue;
    const eco = state.ecology[region.id];
    if (!eco) continue;

    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';
    const predatorId = getRegionPrimaryPredatorId(region.id);
    const predatorName = predatorId ? getMonsterById(predatorId).name : '中层掠食者';
    const preyNames = region.monsterNiches.prey.map((id) => getMonsterById(id).name).join('与');

    if (roadStatus === 'BLOCKED') {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'DANGER',
        tag: '封路急报',
        text: `${region.name}主干商路已被${predatorName}封锁（底层 ${eco.density.prey} / 掠食者 ${eco.density.predator}），商队通行中断，相关特产停补库存且市价看涨！`,
      });
    } else if (roadStatus === 'HAZARD') {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '外溢预警',
        text: `${region.name}${preyNames}骤减（底层密度 ${eco.density.prey}），饥饿的${predatorName}正逼近商路边缘，道路进入警戒状态（遇敌率翻倍）。`,
      });
    } else if (eco.bountifulDaysLeft > 0) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'BOUNTY',
        tag: `丰饶期 · 余 ${eco.bountifulDaysLeft} 日`,
        text: `${region.name}区域领主压制解除，正处于丰饶期（剩余 ${eco.bountifulDaysLeft}/${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日），野外采集产出 +25%，商路畅通且资源供给充沛。`,
      });
    } else if (eco.roadRecoveryDaysLeft > 0) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'INFO',
        tag: '商路回稳',
        text: `${region.name}商路已恢复畅通，商队正重新补货，受扰材料行市预计在 ${eco.roadRecoveryDaysLeft} 日内逐步回落。`,
      });
    } else if (eco.density.predator >= 65) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '密度偏高',
        text: `${region.name}${predatorName}族群偏高（密度 ${eco.density.predator}），若继续放任恐在数日内引发商路骚扰。`,
      });
    } else if (eco.density.prey < 35) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '猎物偏低',
        text: `${region.name}${preyNames}活动稀疏（底层密度 ${eco.density.prey}），请节制清剿以防掠食者饥饿外溢。`,
      });
    } else {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'INFO',
        tag: '巡查平稳',
        text: `${region.name}生态读数平稳（底层 ${eco.density.prey} / 掠食者 ${eco.density.predator}），商路畅通无阻。`,
      });
    }
  }

  // 第 3 条：优先保留告警/丰饶度最高的 2 条野外区域简报，再附带 1 条灰棘堡行市简报（总计保持 2–3 条）
  const SEVERITY_PRIORITY: Readonly<Record<EcologyBriefingItem['severity'], number>> = {
    DANGER: 4,
    WARN: 3,
    BOUNTY: 2,
    INFO: 1,
  };
  const topRegionBriefings = [...items]
    .sort((a, b) => SEVERITY_PRIORITY[b.severity] - SEVERITY_PRIORITY[a.severity])
    .slice(0, 2);

  const marketEntries = Object.values(state.market.materials);
  const topMover = [...marketEntries].sort(
    (a, b) => Math.abs(b.changeFromBasePct) - Math.abs(a.changeFromBasePct),
  )[0];
  const anyBlocked = Object.values(state.world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazard = Object.values(state.world.edgeStatuses).some((s) => s === 'HAZARD');

  let marketBriefing: EcologyBriefingItem;
  if (topMover && Math.abs(topMover.changeFromBasePct) >= 8) {
    const sign = topMover.changeFromBasePct > 0 ? '+' : '';
    const region = getRegionById(
      topMover.blockaded || topMover.hazard
        ? (Object.values(state.ecology).find(
            (e) =>
              e.activeEvent?.type === 'ROAD_BLOCKADE' ||
              e.activeEvent?.type === 'PREDATOR_SPILLOVER',
          )?.regionId ?? 'region_greythorn')
        : 'region_greythorn',
    );
    marketBriefing = {
      id: `brief_d${day}_market`,
      day,
      regionId: region.id,
      regionName: '金色天平商行',
      severity: anyBlocked ? 'DANGER' : anyHazard ? 'WARN' : 'INFO',
      tag: anyBlocked ? '稀缺急报' : '行市风向',
      text: anyBlocked
        ? `受封路断供影响，商行多类特产出现稀缺溢价（今日波动之最较基准 ${sign}${topMover.changeFromBasePct}%），星环公会已发布紧急疏通悬赏。`
        : `今日灰棘商行行市随生态波动更新，最大变动材料较基准 ${sign}${topMover.changeFromBasePct}%，详情请阅《行市看板》。`,
    };
  } else {
    marketBriefing = {
      id: `brief_d${day}_market`,
      day,
      regionId: 'region_greythorn',
      regionName: '金色天平商行',
      severity: 'INFO',
      tag: '行市平稳',
      text: `灰棘堡商行今日 ${marketEntries.length} 类材料报价总体平稳，每日限量铁锭与草药补给已于清晨补齐。`,
    };
  }

  return [...topRegionBriefings, marketBriefing];
}

/**
 * 构建 UI 展示用的两片野外区域生态快照摘要。
 */
export function buildRegionEcologySummaries(state: GameState): readonly RegionEcologySummaryView[] {
  return REGIONS_DATA.filter((r) => r.isWilderness).map((region) => {
    const eco = state.ecology[region.id];
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';
    return {
      regionId: region.id,
      regionName: region.name,
      density: eco?.density ?? { prey: 50, predator: 50, apex: 0, lord: 0 },
      primaryEdgeId,
      roadStatus,
      activeEvent: eco?.activeEvent ?? null,
      queuedEventCount: eco?.queuedEvents.length ?? 0,
      eliteRespawnDaysLeft: eco?.eliteRespawnDaysLeft ?? {},
      roadRecoveryDaysLeft: eco?.roadRecoveryDaysLeft ?? 0,
      bountifulDaysLeft: eco?.bountifulDaysLeft ?? 0,
    };
  });
}

/**
 * 判断某个节点当前是否可因生态外溢注入区域掠食者到遭遇池中。
 */
export function isPredatorSpilloverActive(state: GameState, regionId: string): boolean {
  const eco = state.ecology[regionId];
  return (
    eco?.activeEvent?.type === 'PREDATOR_SPILLOVER' ||
    eco?.activeEvent?.type === 'ROAD_BLOCKADE'
  );
}

/**
 * 构建战斗讨伐或野外采集后的「北境生态与行市涟漪」即时提示，
 * 将后台四层生态密度变动对灰棘堡商行物价、商路与产出的联动外显给玩家。
 */
export function buildEcologyMarketRipple(
  state: GameState,
  regionId: string,
  options?: {
    readonly kind?: 'COMBAT' | 'GATHER';
    readonly defeatedMonsterIds?: readonly string[];
  },
): EcologyMarketRipple | null {
  const regionEco = state.ecology[regionId];
  if (!regionEco) return null;

  const region = getRegionById(regionId);
  const regionalMatNames = MATERIALS_DATA.filter((m) => m.originRegionId === regionId && m.tradeGood)
    .slice(0, 3)
    .map((m) => m.name);
  const fallbackMatNames = MATERIALS_DATA.filter((m) => m.originRegionId === regionId)
    .slice(0, 3)
    .map((m) => m.name);
  const affectedMaterialNames =
    regionalMatNames.length > 0 ? regionalMatNames : fallbackMatNames;
  const matListText =
    affectedMaterialNames.length > 0 ? affectedMaterialNames.join('、') : `${region.name}特产`;

  const defeatedNiches = new Set(
    (options?.defeatedMonsterIds ?? []).map((id) => getMonsterById(id).niche),
  );

  // 1. 领主讨伐触发丰饶期
  if (defeatedNiches.has('LORD') || regionEco.bountifulDaysLeft > 0) {
    const days = regionEco.bountifulDaysLeft || ECOLOGY_LORD_BOUNTIFUL_DAYS;
    return {
      regionId,
      regionName: region.name,
      tone: 'bountiful',
      headline: `${region.name}进入丰饶期（余 ${days} 日）· 采集产出 +25%`,
      detail: `领主压制解除后地脉趋稳，次日清晨金色天平商行的「${matListText}」供给将更充裕、收购与挂牌价趋向温和回落。`,
      affectedMaterialNames,
    };
  }

  // 2. 掠食者暴走或商路已封锁
  if (
    regionEco.activeEvent?.type === 'ROAD_BLOCKADE' ||
    regionEco.density.predator >= ECOLOGY_PREDATOR_BLOCKADE_THRESHOLD
  ) {
    return {
      regionId,
      regionName: region.name,
      tone: 'danger',
      headline: `${region.name}掠食者密度达 ${regionEco.density.predator} · 商路受阻断货预警`,
      detail: `「${matListText}」等特产运输线受阻，城内行市溢价上扬；继续清剿中层掠食者可逐步压低密度并疏通商路。`,
      affectedMaterialNames,
    };
  }

  // 3. 底层猎物跌破阈值引发外溢预警
  if (
    regionEco.activeEvent?.type === 'PREDATOR_SPILLOVER' ||
    regionEco.density.prey <= ECOLOGY_PREY_SPILLOVER_THRESHOLD + 10
  ) {
    const isBelowTrigger = regionEco.density.prey <= ECOLOGY_PREY_SPILLOVER_THRESHOLD;
    return {
      regionId,
      regionName: region.name,
      tone: 'warning',
      headline: isBelowTrigger
        ? `${region.name}底层猎物密度跌至 ${regionEco.density.prey} · 掠食者饥饿外溢`
        : `${region.name}底层猎物偏低（${regionEco.density.prey}）· 外溢临界预警`,
      detail: isBelowTrigger
        ? `猎物稀薄正迫使掠食者逼近商路边缘，主干道进入警戒状态，「${matListText}」行市预计看涨。`
        : `若继续过度猎杀底层物种或高强度采伐，次日将触发掠食者外溢并推高「${matListText}」报价。`,
      affectedMaterialNames,
    };
  }

  // 4. 讨伐掠食者/精英或商路恢复期：生态趋稳
  if (
    defeatedNiches.has('PREDATOR') ||
    defeatedNiches.has('APEX') ||
    regionEco.roadRecoveryDaysLeft > 0
  ) {
    return {
      regionId,
      regionName: region.name,
      tone: 'calm',
      headline: `${region.name}掠食者受抑（密度 ${regionEco.density.predator}）· 生态与商路趋稳`,
      detail: `中层掠食压力下降（猎物 ${regionEco.density.prey} / 掠食 ${regionEco.density.predator}），商队通行畅通，「${matListText}」城内行情维持平稳回落。`,
      affectedMaterialNames,
    };
  }

  // 5. 常规偏移提示（保证采集/狩猎后玩家总能看到后台生态密度偏移）
  const defaultPrey = region.defaultEcology?.prey ?? 50;
  if (regionEco.density.prey !== defaultPrey || options?.kind === 'GATHER') {
    return {
      regionId,
      regionName: region.name,
      tone: 'calm',
      headline: `${region.name}生态脉动：猎物密度 ${regionEco.density.prey} · 掠食密度 ${regionEco.density.predator}`,
      detail: `本次行动已记录入北境生态演算；若猎物密度低于 ${ECOLOGY_PREY_SPILLOVER_THRESHOLD} 将推高「${matListText}」行市报价。`,
      affectedMaterialNames,
    };
  }

  return null;
}
