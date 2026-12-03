import { getCompanionById, getNodeById } from './data.ts';
import {
  evolveAllRegionsEcology,
  generateDailyEcologyBriefings,
  updateRegionEventsAndRoads,
} from './ecology/index.ts';
import { refreshDailyMarket, resolveUnlockedEquipmentTier } from './economy/index.ts';
import { appendFactLogs } from './logs.ts';
import { syncStoryUnlocks } from './narrative/index.ts';
import { syncTriggeredEmergencyQuests } from './quest/engine.ts';
import type { EngineActionOutcome, FactEvent, GameState } from './types.ts';

export const MORNING_HOUR = 8;
export const MAX_WORLD_TICK_DAYS = 3650;
export const DEFAULT_MAX_STAMINA = 12;
export const TOWN_PASSIVE_STAMINA_REGEN = 6;
export const WILD_PASSIVE_STAMINA_REGEN = 4;

export interface WorldTickOptions {
  readonly targetHour?: number;
  /** 标记此次跨日发生在野外赶路途中（不享受城镇驻留的额外精力恢复）。 */
  readonly inTransit?: boolean;
}

export interface WorldTickResultMeta {
  readonly fromDay: number;
  readonly toDay: number;
  readonly daysAdvanced: number;
}

function isTownNode(nodeId: string): boolean {
  try {
    return getNodeById(nodeId).type === 'TOWN';
  } catch {
    return false;
  }
}

function resolveTargetHour(
  options?: WorldTickOptions,
): { readonly ok: true; readonly hour: number } | { readonly ok: false; readonly reason: string } {
  if (options?.targetHour === undefined) {
    return { ok: true, hour: MORNING_HOUR };
  }
  if (!Number.isFinite(options.targetHour)) {
    return { ok: false, reason: '目标小时必须为有限数字。' };
  }
  return {
    ok: true,
    hour: Math.max(0, Math.min(23, Math.floor(options.targetHour))),
  };
}

function formatDayAdvanceMessage(nextDay: number, nextHour: number): string {
  const hh = String(nextHour).padStart(2, '0');
  if (nextHour >= 5 && nextHour < 11) {
    return `晨光越过灰棘堡城墙，世界进入第 ${nextDay} 日 ${hh}:00。`;
  }
  if (nextHour >= 11 && nextHour < 14) {
    return `正午日影斜过灰棘堡城墙，世界进入第 ${nextDay} 日 ${hh}:00。`;
  }
  if (nextHour >= 14 && nextHour < 18) {
    return `午后北风掠过灰棘堡城墙，世界进入第 ${nextDay} 日 ${hh}:00。`;
  }
  if (nextHour >= 18 && nextHour < 22) {
    return `暮色笼罩灰棘堡城墙，世界进入第 ${nextDay} 日 ${hh}:00。`;
  }
  return `深夜钟声越过灰棘堡城墙，世界步入第 ${nextDay} 日 ${hh}:00。`;
}

/**
 * 跨日推进唯一总入口（纯函数、零副作用）：
 * 严格按固定顺序执行：
 *   1. 生态演进（4 层种群密度与重生冷却）
 *   2. 区域互斥事件与道路状态更新（OPEN / HAZARD / BLOCKED）
 *   3. 动态物价与每日限量库存刷新（含封路停补与稀缺修正）
 *   4. 公会紧急委托同步解锁与《每日生态简报》生成
 *   5. 主线编年史解锁与同伴同行契约倒计时结算
 */
export function advanceWorldDay(
  state: GameState,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法推进世界日。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const resolvedHour = resolveTargetHour(options);
  if (!resolvedHour.ok) {
    return { ok: false, reason: resolvedHour.reason, state, events: [] };
  }

  const fromDay = state.world.day;
  const nextDay = fromDay + 1;
  const nextHour = resolvedHour.hour;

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
    message: formatDayAdvanceMessage(nextDay, nextHour),
    payload: {
      fromDay,
      toDay: nextDay,
      hour: nextHour,
    },
  };

  const rawMaxStamina = state.player.maxStamina;
  const maxStamina =
    rawMaxStamina !== undefined && Number.isFinite(rawMaxStamina) && rawMaxStamina >= 1
      ? Math.floor(rawMaxStamina)
      : DEFAULT_MAX_STAMINA;
  const rawCurStamina = state.player.stamina;
  const curStamina =
    rawCurStamina !== undefined && Number.isFinite(rawCurStamina)
      ? Math.max(0, Math.min(maxStamina, Math.floor(rawCurStamina)))
      : maxStamina;
  const inTownRest = !options?.inTransit && isTownNode(state.world.currentNodeId);
  const passiveStaminaRegen = inTownRest
    ? TOWN_PASSIVE_STAMINA_REGEN
    : WILD_PASSIVE_STAMINA_REGEN;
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
    narrative: {
      ...state.narrative,
      latestTavernGossip: null,
    },
  };

  // Step 4a: 公会紧急委托解锁/同步（延后统一写日志以严格保持因果顺序）
  const questPhase = syncTriggeredEmergencyQuests(workingState, { appendToLogs: false });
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

  workingState = {
    ...workingState,
    dailyBriefings: briefings,
  };

  // Step 5: 同步主线编年史章节解锁（延后统一落日志）
  const storySynced = syncStoryUnlocks(workingState, { appendToLogs: false });
  workingState = storySynced.state;

  const orderedEvents: FactEvent[] = [
    dayEvent,
    ...roadPhase.events,
    ...marketPhase.events,
    ...questPhase.events,
    briefingEvent,
    ...storySynced.events,
  ];

  // Step 6: 酒馆同伴同行契约倒计时与到期结算
  if (workingState.activeCompanion) {
    const { companionId, remainingDays } = workingState.activeCompanion;
    const nextCompDays = remainingDays - 1;
    const farewellPlace = inTownRest ? '在城镇暂别离队' : '于旅途中暂别离队';
    let farewellMessage: string | undefined;
    try {
      const companion = getCompanionById(companionId);
      if (nextCompDays <= 0) {
        farewellMessage = `🤝 酒馆同伴「${companion.name}」的 ${companion.durationDays} 日同行契约已满期，${farewellPlace}。`;
      }
    } catch {
      farewellMessage = `同行记录中的同伴「${companionId}」已失效，已解除契约。`;
    }

    if (farewellMessage !== undefined) {
      workingState = { ...workingState, activeCompanion: null };
      orderedEvents.push({
        turn: 0,
        type: 'COMPANION_EXPIRED',
        actor: 'SYSTEM',
        message: farewellMessage,
        payload: { companionId },
      });
    } else {
      workingState = {
        ...workingState,
        activeCompanion: { ...workingState.activeCompanion, remainingDays: nextCompDays },
      };
    }
  }

  // 一次性按严格因果顺序写入全局编年史日志
  workingState = appendFactLogs(workingState, orderedEvents);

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
 * 连续推进多个游戏日（供 100 天模拟测试、长途跨夜与制作人调试抽屉使用）。
 */
export function advanceWorldDays(
  state: GameState,
  days: number,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  if (!Number.isFinite(days) || days < 0) {
    return {
      ok: false,
      reason: '推进天数必须为非负有限数字。',
      state,
      events: [],
    };
  }

  const resolvedHour = resolveTargetHour(options);
  if (!resolvedHour.ok) {
    return {
      ok: false,
      reason: resolvedHour.reason,
      state,
      events: [],
    };
  }

  if (days > MAX_WORLD_TICK_DAYS) {
    return {
      ok: false,
      reason: `单次最多连续推进 ${MAX_WORLD_TICK_DAYS} 个游戏日。`,
      state,
      events: [],
    };
  }

  const safeDays = Math.floor(days);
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
    // 跨越多个自然日且指定了最终落点小时时，中间过渡日保持清晨时钟，仅最后一日落至目标小时
    const stepOptions: WorldTickOptions | undefined =
      i < safeDays - 1 && options?.targetHour !== undefined
        ? { inTransit: options.inTransit }
        : options;

    const res = advanceWorldDay(current, stepOptions);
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
