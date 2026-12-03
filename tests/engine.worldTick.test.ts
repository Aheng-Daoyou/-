import { describe, expect, it, vi } from 'vitest';
import * as data from '../src/engine/data.ts';
import {
  advanceWorldDay,
  advanceWorldDays,
  createNewGameState,
  debugPreparePromotionExam,
  debugSimulatePredatorClearance,
  debugSimulatePredatorSurge,
  debugSimulatePreyCull,
  debugStartBossEncounter,
  engageRoadBlockade,
  MAX_WORLD_TICK_DAYS,
  resolveStoryChoice,
  resolveUnlockedEquipmentTier,
  restAtTavern,
  travelShortestPathToTown,
  travelToNode,
  type EngineActionOutcome,
  type GameState,
} from '../src/engine/index.ts';
import { migrateAndValidateGameState } from '../src/state/saveManager.ts';

const MOSS = 'region_moss_trail';
const COMPANION_ID = 'comp_garrick';

function newGame(): GameState {
  return createNewGameState({ playerName: '守夜人', classId: 'class_squire', seed: 'world-tick-audit' });
}

function expectRejected(result: EngineActionOutcome<unknown>, state: GameState, reason: string) {
  expect(result).toEqual({ ok: false, reason, state, events: [] });
  expect(result.state).toBe(state);
}

describe('世界跨日与调试入口回归', () => {
  it('封路、行情、紧急委托、简报和同伴到期按因果顺序各落日志一次', () => {
    const start = newGame();
    const state = debugSimulatePredatorSurge({
      ...start,
      activeCompanion: { companionId: COMPANION_ID, remainingDays: 1, hiredOnDay: 1 },
    }, MOSS).state;
    const before = structuredClone(state);
    const outcome = advanceWorldDay(state);
    expect(outcome.ok).toBe(true);
    expect(state).toEqual(before);
    expect(outcome.state.quests.quest_clear_moss_road?.status).toBe('AVAILABLE');
    const eventTypes = outcome.events.map((event) => event.type);
    expect(eventTypes).toEqual([
      'WORLD_DAY_ADVANCED',
      'ECOLOGY_EVENT_TRIGGERED',
      'ROAD_STATUS_CHANGED',
      'MARKET_PRICES_UPDATED',
      'EMERGENCY_QUEST_UNLOCKED',
      'DAILY_BRIEFING_GENERATED',
      'COMPANION_EXPIRED',
    ]);
    expect(outcome.state.logs.slice(state.logs.length)).toEqual(outcome.events.map((event, i) => ({
      id: state.nextLogId + i,
      day: 2,
      hour: 8,
      type: event.type,
      actor: event.actor,
      message: event.message,
    })));
    expect(outcome.state.nextLogId).toBe(state.nextLogId + outcome.events.length);
  });

  it('主线解锁与同伴到期也在每日简报之后、按返回顺序落盘', () => {
    const start = newGame();
    const state: GameState = {
      ...start,
      player: { ...start.player, level: 4, exp: 410 },
      codex: { mon_thorn_stag: { monsterId: 'mon_thorn_stag', encountered: true, encounters: 1, kills: 1, samplesSubmitted: 0 } },
      story: { ...start.story, completedChapterIds: ['ch1_greythorn_arrival', 'ch2_starmoss_omen', 'ch3_iron_gorge_tremor'] },
      activeCompanion: { companionId: COMPANION_ID, remainingDays: 1, hiredOnDay: 1 },
    };
    const outcome = advanceWorldDay(state);
    expect(outcome.ok).toBe(true);
    expect(outcome.state.story.unlockedChapterIds).toContain('ch4_faith_crossroads');
    const lastEvents = outcome.events.slice(-3).map((event) => event.type);
    expect(lastEvents).toEqual(['DAILY_BRIEFING_GENERATED', 'STORY_CHAPTER_UNLOCKED', 'COMPANION_EXPIRED']);
    expect(outcome.state.logs.slice(state.logs.length).map((log) => log.type)).toEqual(outcome.events.map((event) => event.type));
  });

  it.each([NaN, Infinity, -Infinity])('拒绝非法目标小时 %s，不前推任何一天', (hour) => {
    const state = newGame();
    const reason = '目标小时必须为有限数字。';
    expectRejected(advanceWorldDay(state, { targetHour: hour }), state, reason);
    expectRejected(advanceWorldDays(state, 3, { targetHour: hour }), state, reason);
  });

  it.each([NaN, Infinity, -1])('拒绝非法推进天数或清剿数量 %s', (count) => {
    const state = newGame();
    expectRejected(advanceWorldDays(state, count), state, '推进天数必须为非负有限数字。');
    expectRejected(debugSimulatePreyCull(state, MOSS, count), state, '清剿数量必须为至少 1 的有限数字。');
    expectRejected(debugSimulatePredatorClearance(state, MOSS, count), state, '清剿数量必须为至少 1 的有限数字。');
  });

  it.each([0, 0.5])('拒绝将 %s 只清剿静默当成一只', (kills) => {
    const state = newGame();
    const reason = '清剿数量必须为至少 1 的有限数字。';
    expectRejected(debugSimulatePreyCull(state, MOSS, kills), state, reason);
    expectRejected(debugSimulatePredatorClearance(state, MOSS, kills), state, reason);
  });

  it('拒绝超出日数上限，且不会先推进部分天数', () => {
    const state = newGame();
    const reason = `单次最多连续推进 ${MAX_WORLD_TICK_DAYS} 个游戏日。`;
    expectRejected(advanceWorldDays(state, MAX_WORLD_TICK_DAYS + 0.5), state, reason);
    expectRejected(advanceWorldDays(state, Number.MAX_SAFE_INTEGER), state, reason);
  });

  it('连续三日的中间日保持 08:00，只有末日落在 02:00', () => {
    const state = newGame();
    const outcome = advanceWorldDays(state, 3, { targetHour: 2 });
    expect(outcome.ok).toBe(true);
    expect(outcome.state.world).toMatchObject({ day: 4, hour: 2 });
    const events = outcome.events.filter((e) => e.type === 'WORLD_DAY_ADVANCED');
    expect(events.map((e) => e.payload)).toEqual([
      { fromDay: 1, toDay: 2, hour: 8 },
      { fromDay: 2, toDay: 3, hour: 8 },
      { fromDay: 3, toDay: 4, hour: 2 },
    ]);
    expect(events[2]?.message).toContain('深夜');
    expect(events[2]?.message).not.toContain('晨光');
    expect(outcome.state.logs.filter((log) => log.type === 'WORLD_DAY_ADVANCED').map((log) => log.hour)).toEqual([8, 8, 2]);
  });

  it('奇遇挂起时拒绝跨日、调试、返城、清剿突入和休整，不产生副作用', () => {
    const start = newGame();
    const state: GameState = {
      ...start,
      world: { ...start.world, currentNodeId: 'moss_camp', hour: 23 },
      pendingWildEvent: { eventId: 'evt_abandoned_campfire', nodeId: 'moss_camp', triggeredDay: 1 },
    };
    const reason = '请先处理当前的荒野奇遇抉择。';
    for (const result of [
      advanceWorldDay(state),
      advanceWorldDays(state, 2),
      debugSimulatePreyCull(state, MOSS),
      debugSimulatePredatorSurge(state, MOSS),
      debugSimulatePredatorClearance(state, MOSS),
      debugPreparePromotionExam(state),
      debugStartBossEncounter(state),
      travelShortestPathToTown(state),
      engageRoadBlockade(state, 'edge_greythorn_moss_camp'),
      restAtTavern(state),
    ]) {
      expectRejected(result, state, reason);
    }
  });

  it('三个生态调试入口对未知区域均返回明确错误', () => {
    const state = newGame();
    for (const simulate of [debugSimulatePreyCull, debugSimulatePredatorSurge, debugSimulatePredatorClearance]) {
      expectRejected(simulate(state, 'region_missing'), state, '未知区域「region_missing」。');
    }
  });

  it('同伴到期文案读取配置天数、区分离队地点，并清空过期酒馆传闻', () => {
    const companion = data.getCompanionById(COMPANION_ID);
    const lookup = vi.spyOn(data, 'getCompanionById').mockReturnValue({ ...companion, durationDays: 7 });
    try {
      for (const [nodeId, place] of [['town_greythorn', '在城镇'], ['moss_camp', '于旅途中']]) {
        const start = newGame();
        const outcome = advanceWorldDay({
          ...start,
          world: { ...start.world, currentNodeId: nodeId },
          narrative: { ...start.narrative, latestTavernGossip: '昨日旧闻' },
          activeCompanion: { companionId: COMPANION_ID, remainingDays: 1, hiredOnDay: 1 },
        });
        expect(outcome.ok).toBe(true);
        expect(outcome.state.activeCompanion).toBeNull();
        expect(outcome.state.narrative.latestTavernGossip).toBeNull();
        expect(outcome.events.find((e) => e.type === 'COMPANION_EXPIRED')?.message).toContain(`7 日同行契约已满期，${place}`);
      }
    } finally {
      lookup.mockRestore();
    }
  });

  it('同伴 ID 已失效时立即清空契约，不等待剩余天数归零', () => {
    const start = newGame();
    const outcome = advanceWorldDay({
      ...start,
      activeCompanion: { companionId: 'comp_removed', remainingDays: 2, hiredOnDay: 1 },
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.state.activeCompanion).toBeNull();
    expect(outcome.events.at(-1)).toMatchObject({ type: 'COMPANION_EXPIRED', payload: { companionId: 'comp_removed' } });
    expect(outcome.state.logs.at(-1)?.message).toContain('同伴「comp_removed」已失效');
  });

  it('原地跨日按节点类型回精；夜间离城和返城都按在途体力恢复', () => {
    const start = newGame();
    const town: GameState = { ...start, player: { ...start.player, stamina: -2.5 }, world: { ...start.world, hour: 23 } };
    const wild: GameState = { ...town, world: { ...town.world, currentNodeId: 'moss_camp' } };
    const unknown: GameState = { ...town, world: { ...town.world, currentNodeId: 'node_removed' } };
    expect(advanceWorldDay(town).state.player.stamina).toBe(6);
    expect(advanceWorldDay(wild).state.player.stamina).toBe(4);
    expect(advanceWorldDay(unknown).state.player.stamina).toBe(4);
    for (const [result, target] of [
      [travelToNode(town, 'moss_camp'), 'moss_camp'],
      [travelShortestPathToTown(wild), 'town_greythorn'],
    ] as const) {
      expect(result.ok).toBe(true);
      expect(result.meta?.travelHours).toBe(2);
      expect(result.state.world).toMatchObject({ day: 2, hour: 1, currentNodeId: target });
      expect(result.state.player.stamina).toBe(4);
      const types = result.events.map((e) => e.type);
      expect(types[0]).toBe('WORLD_DAY_ADVANCED');
      expect(types.at(-1)).toBe('TRAVEL_MOVED');
    }
  });

  it('晋升调试输出 DEBUG_ACTION、当场解锁主线，并且残片发放幂等', () => {
    const afterChapter1 = resolveStoryChoice(newGame(), 'ch1_greythorn_arrival', 'ch1_promise_guild').state;
    const start: GameState = { ...afterChapter1, visitedNodeIds: [...afterChapter1.visitedNodeIds, 'moss_ford'] };
    expect(start.story.unlockedChapterIds).not.toContain('ch2_starmoss_omen');
    const first = debugPreparePromotionExam(start);
    expect(first.ok).toBe(true);
    expect(first.state.player.level).toBe(5);
    expect(first.state.story.unlockedChapterIds).toContain('ch2_starmoss_omen');
    const types = first.events.map((event) => event.type);
    expect(types).not.toContain('GAME_STARTED');
    expect(types.slice(-2)).toEqual(['DEBUG_ACTION', 'STORY_CHAPTER_UNLOCKED']);
    expect(migrateAndValidateGameState(first.state).logs.at(-2)?.type).toBe('DEBUG_ACTION');
    const debugEvent = first.events.find((event) => event.type === 'DEBUG_ACTION');
    expect(debugEvent?.payload.grantedMaterialQty).toBe(1);
    expect(debugEvent?.message).toContain('）；补发「古代锻炉残片」×1');
    expect(debugEvent?.message).not.toContain('），；');
    let state = first.state;
    for (let i = 1; i < 20; i += 1) {
      const repeated = debugPreparePromotionExam(state);
      expect(repeated.events.find((e) => e.type === 'DEBUG_ACTION')?.payload.grantedMaterialQty).toBe(0);
      state = repeated.state;
    }
    expect(state.player.inventory.materials.mat_ancient_forge_shard).toBe(1);
  });

  it('领主调试沿用正式战斗的夜间、精力、同行、救援参数，并去重记入到访', () => {
    const start = newGame();
    const state: GameState = {
      ...start,
      player: { ...start.player, level: 3, exp: 210, stamina: 0 },
      world: { ...start.world, hour: 23 },
      reputation: { ...start.reputation, faction_astral_dawn: 300 },
      activeCompanion: { companionId: COMPANION_ID, remainingDays: 2, hiredOnDay: 1 },
    };
    expect(resolveUnlockedEquipmentTier(state)).toBe(1);
    const result = debugStartBossEncounter(state);
    expect(result.ok).toBe(true);
    expect(result.state.world.currentNodeId).toBe('gorge_shaft');
    expect(resolveUnlockedEquipmentTier(result.state)).toBe(2);
    expect(result.state.visitedNodeIds.filter((nodeId) => nodeId === 'gorge_shaft')).toHaveLength(1);
    const combat = result.state.activeCombat!;
    const boss = data.getMonsterById('mon_ironclad_bear');
    expect(combat.companionId).toBe(COMPANION_ID);
    expect(combat.player.rescueCostDiscountRatio).toBe(0.2);
    expect(combat.player.ether).toBe(Math.floor(combat.player.maxEther * 0.65));
    expect(combat.isNightAmbush).toBe(true);
    expect(combat.enemy.atk).toBe(Math.round(boss.stats.atk * 1.1));
    expect(migrateAndValidateGameState(result.state).activeCombat?.companionId).toBe(COMPANION_ID);
    expect(result.events[0]?.message).toContain(`初始 ${boss.initialArmorStacks} 层岩甲`);
    const alreadyVisited = debugStartBossEncounter({ ...result.state, activeCombat: null });
    expect(alreadyVisited.state.visitedNodeIds).toEqual(result.state.visitedNodeIds);
  });
});
