import { getMonsterById, getRegionById } from './data.ts';
import {
  applyMonsterKillToEcology,
  evolveAllRegionsEcology,
  generateDailyEcologyBriefings,
  getRegionPrimaryPredatorId,
  updateRegionEventsAndRoads,
} from './ecology/index.ts';
import { refreshDailyMarket } from './economy/index.ts';
import { appendFactLogs } from './logs.ts';
import { recordQuestMonsterKill, syncTriggeredEmergencyQuests } from './quest/engine.ts';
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

  // Step 3: 动态物价与库存刷新
  const marketPhase = refreshDailyMarket(
    state.market,
    roadPhase.ecology,
    roadPhase.edgeStatuses,
    nextDay,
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

  let workingState: GameState = {
    ...state,
    rng: evolved.rng,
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
