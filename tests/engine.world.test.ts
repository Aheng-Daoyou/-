import { describe, expect, it } from 'vitest';
import {
  advanceWorldDay,
  buildWildernessCombatState,
  createNewGameState,
  debugSimulatePredatorSurge,
  dispatchCombatAction,
  engageRoadBlockade,
  exploreEncounter,
  findShortestPath,
  gatherAtCurrentNode,
  getCompanionById,
  hireTavernCompanion,
  resolveCombatTurn,
  resolveStoryChoice,
  resolveUnlockedEquipmentTier,
  resolveWildEventChoice,
  STARTING_NODE_ID,
  travelShortestPathToTown,
  travelToNode,
  type CombatAction,
  type GameState,
} from '../src/engine/index.ts';
import { migrateAndValidateGameState } from '../src/state/saveManager.ts';

describe('M3 世界地图最短路径回城纯函数（src/engine/world）', () => {
  it('可从非直连野外节点按最短畅通道路累加耗时一键返回灰棘堡，并正确处理跨日与封路校验', () => {
    const start = createNewGameState({
      playerName: '测绘员',
      classId: 'class_ranger',
      seed: 'world-path-test-1',
    });

    // 1. 沿青苔林道深入至枯树洞穴（town_greythorn -> moss_camp -> moss_ford -> moss_hollow，共 6h）
    const s1 = travelToNode(start, 'moss_camp');
    expect(s1.ok).toBe(true);
    const s2 = travelToNode(s1.state, 'moss_ford');
    expect(s2.ok).toBe(true);
    const s3 = travelToNode(s2.state, 'moss_hollow');
    expect(s3.ok).toBe(true);
    expect(s3.state.world.currentNodeId).toBe('moss_hollow');
    expect(s3.state.world.day).toBe(1);
    expect(s3.state.world.hour).toBe(14);

    // 验证纯函数规划：枯树洞穴 -> 碎石浅滩(2h) -> 伐木营地(2h) -> 灰棘堡(2h) = 6h
    const mossPlan = findShortestPath('moss_hollow', STARTING_NODE_ID, s3.state.world.edgeStatuses);
    expect(mossPlan).toEqual({
      fromNodeId: 'moss_hollow',
      toNodeId: STARTING_NODE_ID,
      nodeIds: ['moss_hollow', 'moss_ford', 'moss_camp', 'town_greythorn'],
      edgeIds: ['edge_moss_ford_hollow', 'edge_moss_camp_ford', 'edge_greythorn_moss_camp'],
      totalHours: 6,
      steps: 3,
    });

    // 一键返回灰棘堡，验证输入不被修改、耗时精准累加 6h（14:00 -> 20:00）
    const snapshotBefore = structuredClone(s3.state);
    const returned = travelShortestPathToTown(s3.state);
    expect(s3.state).toEqual(snapshotBefore);
    expect(returned.ok).toBe(true);
    expect(returned.state.world.currentNodeId).toBe(STARTING_NODE_ID);
    expect(returned.state.world.day).toBe(1);
    expect(returned.state.world.hour).toBe(20);
    expect(returned.meta?.travelHours).toBe(6);
    expect(returned.meta?.steps).toBe(3);

    // 2. 验证赤铁矿谷最深处崩塌竖井（3+2+3 = 8h）跨日返城与封路阻断
    const gorgeShaftState = {
      ...returned.state,
      world: {
        ...returned.state.world,
        currentNodeId: 'gorge_shaft',
        day: 1,
        hour: 20,
      },
    };
    const gorgeReturn = travelShortestPathToTown(gorgeShaftState);
    expect(gorgeReturn.ok).toBe(true);
    expect(gorgeReturn.state.world.currentNodeId).toBe(STARTING_NODE_ID);
    expect(gorgeReturn.state.world.day).toBe(2);
    expect(gorgeReturn.state.world.hour).toBe(4);
    expect(gorgeReturn.meta?.travelHours).toBe(8);

    // 道路封锁时无法沿路返回
    const blockedState = {
      ...gorgeShaftState,
      world: {
        ...gorgeShaftState.world,
        edgeStatuses: {
          ...gorgeShaftState.world.edgeStatuses,
          edge_greythorn_gorge_entrance: 'BLOCKED' as const,
        },
      },
    };
    expect(findShortestPath('gorge_shaft', STARTING_NODE_ID, blockedState.world.edgeStatuses)).toBeNull();
    const blockedReturn = travelShortestPathToTown(blockedState);
    expect(blockedReturn.ok).toBe(false);
    expect(blockedReturn.state.world.currentNodeId).toBe('gorge_shaft');
  });
});

function newGame(seed = 'settlement-0'): GameState {
  return createNewGameState({ playerName: '测绘员', classId: 'class_squire', seed });
}

function startWoundedEncounter(state: GameState, monsterId: string): GameState {
  const combat = buildWildernessCombatState(state, { monsterId });
  const enemy = { ...combat.enemy, hp: 1 };
  return { ...state, activeCombat: { ...combat, enemy, enemies: [enemy] } };
}

const slash: CombatAction = { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' };

function createMidnightRescueState(): GameState {
  const firstChapter = resolveStoryChoice(newGame(), 'ch1_greythorn_arrival', 'ch1_promise_guild').state;
  const primed = debugSimulatePredatorSurge(firstChapter, 'region_moss_trail').state;
  const state: GameState = {
    ...primed,
    player: {
      ...primed.player,
      level: 4, exp: 410, hp: 1, ether: 0, stamina: 0,
      inventory: {
        ...primed.player.inventory,
        consumables: { cons_starmoss_vial: 1, cons_hemostatic_salve: 1 },
        materials: { mat_raw_red_iron: 2 },
      },
    },
    world: { ...primed.world, currentNodeId: 'gorge_shaft', hour: 23 },
    ecology: {
      ...primed.ecology,
      region_moss_trail: { ...primed.ecology.region_moss_trail, eliteRespawnDaysLeft: { mon_thorn_stag: 3 } },
      region_froststar_rift: {
        ...primed.ecology.region_froststar_rift,
        eliteRespawnDaysLeft: { mon_froststar_warden: 8 },
        bountifulDaysLeft: 8,
      },
    },
    visitedNodeIds: [...primed.visitedNodeIds, 'moss_ford', 'gorge_shaft'],
    activeCompanion: { companionId: 'comp_garrick', remainingDays: 1, hiredOnDay: 1 },
    narrative: { ...primed.narrative, latestTavernGossip: '昨天的酒馆传闻' },
  };
  return { ...state, activeCombat: buildWildernessCombatState(state, { monsterId: 'mon_ironclad_bear' }) };
}

const drinkVial: CombatAction = { type: 'USE_CONSUMABLE', consumableId: 'cons_starmoss_vial' };

describe('世界动作与结算审计回归', () => {
  it('午夜战败保留整个跨日快照，并且不回滚消耗品', () => {
    const state = createMidnightRescueState();
    const before = structuredClone(state);
    const turn = resolveCombatTurn(state.activeCombat!, drinkVial, state.rng);
    const expectedTick = advanceWorldDay({ ...state, rng: turn.rng, activeCombat: null }, { targetHour: 7, inTransit: true });
    const result = dispatchCombatAction(state, drinkVial);
    const next = result.state;
    expect(result.ok).toBe(true);
    expect(state).toEqual(before);
    expect(next.world).toMatchObject({ day: 2, hour: 7, currentNodeId: 'town_greythorn' });
    expect(next.activeCombat?.status).toBe('DEFEAT');
    expect(next.player.copper).toBe(next.activeCombat?.defeatRescue?.copperAfter);
    expect(next.player.hp).toBe(next.activeCombat?.defeatRescue?.restoredHp);
    expect(next.player.ether).toBe(next.activeCombat?.defeatRescue?.restoredEther);
    expect(next.player.stamina).toBe(2);
    expect(next.player.maxStamina).toBe(12);
    expect(next.player.inventory.consumables.cons_starmoss_vial ?? 0).toBe(0);
    expect(next.player.inventory.consumables.cons_hemostatic_salve).toBe(1);
    expect(next.player.inventory.materials.mat_raw_red_iron).toBe(2);
    expect(next.ecology).toEqual(expectedTick.state.ecology);
    expect(next.market).toEqual(expectedTick.state.market);
    expect(next.market.lastUpdatedDay).toBe(2);
    expect(next.dailyBriefings).toEqual(expectedTick.state.dailyBriefings);
    expect(next.ecology.region_moss_trail.eliteRespawnDaysLeft.mon_thorn_stag).toBe(2);
    expect(next.ecology.region_froststar_rift.eliteRespawnDaysLeft.mon_froststar_warden).toBe(7);
    expect(next.quests.quest_clear_moss_road.status).toBe('AVAILABLE');
    expect(next.story.unlockedChapterIds).toContain('ch2_starmoss_omen');
    expect(next.activeCompanion).toBeNull();
    expect(next.narrative.latestTavernGossip).toBeNull();
    expect(next.logs.slice(0, expectedTick.state.logs.length)).toEqual(expectedTick.state.logs);
    expect(next.logs.slice(expectedTick.state.logs.length).map((log) => log.type)).toEqual(['COMBAT_DEFEAT_RESCUE']);
    expect(next.nextLogId).toBe(expectedTick.state.nextLogId + 1);
    expect(() => migrateAndValidateGameState(next)).not.toThrow();
  });

  it('跨日失败时动作不会继续推进或提交已准备的状态', () => {
    const start = newGame();
    const state = { ...start, world: { ...start.world, hour: NaN } };
    const travel = travelToNode(state, 'moss_camp');
    expect(travel).toMatchObject({ ok: false, reason: '推进天数必须为非负有限数字。', events: [] });
    expect(travel.state).toBe(state);
    const battle = createMidnightRescueState();
    const inconsistent: GameState = {
      ...battle,
      pendingWildEvent: { eventId: 'evt_abandoned_campfire', nodeId: 'moss_camp', triggeredDay: 1 },
    };
    const rescue = dispatchCombatAction(inconsistent, drinkVial);
    expect(rescue).toMatchObject({ ok: false, reason: '请先处理当前的荒野奇遇抉择。', events: [] });
    expect(rescue.state).toBe(inconsistent);
  });

  it.each([[299, 1], [300, 2]])('修会声望 %i 时单次击杀图鉴进度 +%i', (reputation, expectedKills) => {
    const start = newGame();
    const state = startWoundedEncounter({
      ...start,
      reputation: { ...start.reputation, faction_emerald_vigil: reputation },
    }, 'mon_moss_beetle');
    const result = dispatchCombatAction(state, slash);
    expect(result.ok).toBe(true);
    expect(result.state.codex.mon_moss_beetle.kills).toBe(expectedKills);
    expect(result.state.ecology.region_moss_trail.density.prey).toBe(start.ecology.region_moss_trail.density.prey - 8);
  });

  it.each([
    { hour: 23, stamina: 0, endHour: 0, endStamina: 4, night: true, fatigue: false },
    { hour: 21, stamina: 1, endHour: 22, endStamina: 0, night: true, fatigue: false },
    { hour: 5, stamina: 0, endHour: 6, endStamina: 0, night: false, fatigue: true },
  ])('探索与突入在 $hour 点起手、精力 $stamina 时使用一致的落点昼夜与疲惫', ({ hour, stamina, endHour, endStamina, night, fatigue }) => {
    const start = newGame();
    const state: GameState = {
      ...start,
      player: { ...start.player, stamina },
      world: { ...start.world, currentNodeId: 'moss_camp', hour },
    };
    const assaultState: GameState = {
      ...state,
      world: { ...state.world, edgeStatuses: { ...state.world.edgeStatuses, edge_greythorn_moss_camp: 'BLOCKED' } },
    };
    for (const result of [exploreEncounter(state, { skipWildEvent: true }), engageRoadBlockade(assaultState, 'edge_greythorn_moss_camp')]) {
      expect(result.ok).toBe(true);
      expect(result.state.world).toMatchObject({ day: hour === 23 ? 2 : 1, hour: endHour });
      expect(result.state.player.stamina).toBe(endStamina);
      expect(result.state.activeCombat?.isNightAmbush).toBe(night);
      expect(result.state.activeCombat?.player.ether).toBe(fatigue ? Math.floor(state.player.ether * 0.65) : state.player.ether);
    }
  });

  it('跨三级胜利使用同一份 34 EXP，并按战利品、装备、升级、胜利写战报', () => {
    const start = newGame();
    const state = startWoundedEncounter({ ...start, player: { ...start.player, level: 6, exp: 1540 } }, 'mon_thorn_stag');
    const result = dispatchCombatAction(state, slash);
    expect(result.ok).toBe(true);
    expect(result.state.player).toMatchObject({ level: 7, exp: 1574 });
    expect(result.state.lastCombatLoot?.expReward).toBe(34);
    expect(result.events.find((event) => event.type === 'LOOT_RESOLVED')?.payload.expReward).toBe(34);
    expect(result.events.find((event) => event.type === 'COMBAT_VICTORY')?.payload.expGained).toBe(34);
    const types = ['LOOT_RESOLVED', 'EQUIPMENT_DROPPED', 'PLAYER_LEVELED_UP', 'COMBAT_VICTORY'];
    const logs = result.state.logs.slice(state.logs.length).filter((log) => types.includes(log.type));
    expect(logs.map((log) => log.type)).toEqual(types);
    expect(logs[0]?.message).toContain('+34 EXP');
    expect(logs[3]?.message).toMatch(/34 (?:经验|EXP)/);
  });

  it('午夜采集先扣生态、旧日记账，次日配额清零；苍根增量独立统计', () => {
    const start = newGame('settlement-12');
    const state: GameState = {
      ...start,
      reputation: { ...start.reputation, faction_verdant_root: 300 },
      world: { ...start.world, currentNodeId: 'moss_ford', hour: 23, nodeDailyGatherCounts: { moss_ford: 1 } },
    };
    const beforeMidnight = gatherAtCurrentNode({ ...state, world: { ...state.world, hour: 22 } });
    expect(beforeMidnight.state.ecology.region_moss_trail.density.prey).toBeLessThan(state.ecology.region_moss_trail.density.prey);
    const expected = advanceWorldDay(beforeMidnight.state, { targetHour: 0 }).state;
    const result = gatherAtCurrentNode(state);
    expect(result.ok).toBe(true);
    expect(result.state.world).toMatchObject({ day: 2, hour: 0, nodeDailyGatherCounts: {} });
    expect(Object.keys(result.state.world.nodeDailyGatherCounts ?? {})).toHaveLength(0);
    expect(result.state.ecology).toEqual(expected.ecology);
    expect(result.state.market).toEqual(expected.market);
    expect(result.state.player.inventory.materials.mat_glowing_starmoss).toBe(2);
    expect(result.meta).toMatchObject({ bountifulActive: false, bountifulBonusQty: 0, verdantBonusQty: 1 });
    expect(result.events[0]).toMatchObject({ type: 'GATHER_EXECUTED', payload: { dailyUsed: 2, bountifulBonusQty: 0, verdantBonusQty: 1 } });
    expect(result.events[1]?.type).toBe('WORLD_DAY_ADVANCED');
    const log = result.state.logs.find((entry) => entry.type === 'GATHER_EXECUTED');
    expect(log).toMatchObject({ day: 1, hour: 23 });
    expect(log?.message).toContain('苍根+15%');
  });

  it('首夜进入霜星的 Lv.6 玩家在该次跨日就能看到 T3 精选', () => {
    const start = newGame();
    const state: GameState = {
      ...start,
      player: { ...start.player, level: 6, exp: 1080 },
      world: { ...start.world, currentNodeId: 'gorge_vent', hour: 23 },
      visitedNodeIds: [...start.visitedNodeIds, 'gorge_vent'],
    };
    expect(resolveUnlockedEquipmentTier(state)).toBe(2);
    const result = travelToNode(state, 'frost_ridge');
    expect(result.ok).toBe(true);
    expect(result.state.world).toMatchObject({ currentNodeId: 'frost_ridge', day: 2, hour: 2 });
    expect(result.state.visitedNodeIds.filter((nodeId) => nodeId === 'frost_ridge')).toHaveLength(1);
    expect(result.state.market.lastUpdatedDay).toBe(2);
    expect(result.state.market.dailyEquipmentOffers?.some((offer) => offer.instance.tier === 3)).toBe(true);
  });

  it('无效奇遇、目标节点和同伴 ID 均返回错误，不改变状态', () => {
    const start = newGame();
    const unknownEvent: GameState = {
      ...start,
      pendingWildEvent: { eventId: 'evt_removed', nodeId: 'moss_camp', triggeredDay: 1 },
    };
    expect(resolveWildEventChoice(unknownEvent, 'missing')).toEqual({ ok: false, reason: '未知荒野奇遇：evt_removed。', state: unknownEvent, events: [] });
    expect(travelToNode(start, 'node_removed')).toEqual({ ok: false, reason: '未知目标节点：node_removed。', state: start, events: [] });
    expect(hireTavernCompanion(start, 'comp_removed')).toEqual({ ok: false, reason: '未知同伴：comp_removed。', state: start, events: [] });
    const blockedHire = hireTavernCompanion(unknownEvent, 'comp_garrick');
    expect(blockedHire).toMatchObject({ ok: false, reason: '请先处理当前的荒野奇遇抉择。', events: [] });
    expect(blockedHire.state).toBe(unknownEvent);
  });

  it('霜星的斥候奇遇使用当地掠食者，并同步已经满足的主线条件', () => {
    const afterChapter = resolveStoryChoice(newGame(), 'ch1_greythorn_arrival', 'ch1_promise_guild').state;
    const state: GameState = {
      ...afterChapter,
      world: { ...afterChapter.world, currentNodeId: 'frost_ridge' },
      player: { ...afterChapter.player, level: 2, exp: 80 },
      visitedNodeIds: [...afterChapter.visitedNodeIds, 'moss_ford', 'frost_ridge'],
      pendingWildEvent: { eventId: 'evt_injured_guild_scout', nodeId: 'frost_ridge', triggeredDay: 1 },
    };
    const result = resolveWildEventChoice(state, 'evt_scout_ambush');
    expect(result.ok).toBe(true);
    expect(result.state.activeCombat?.enemy.monsterId).toBe('mon_rime_wolf');
    expect(result.events.find((event) => event.type === 'WILD_EVENT_RESOLVED')?.message).not.toContain('灰鬃豺狼');
    expect(result.events.at(-1)?.type).toBe('STORY_CHAPTER_UNLOCKED');
    expect(result.state.story.unlockedChapterIds).toContain('ch2_starmoss_omen');
  });

  it('未到期不能重复扣费续约，换人则记录旧人离队及新人接替', () => {
    const start = newGame();
    const first = hireTavernCompanion({ ...start, player: { ...start.player, copper: 300 } }, 'comp_garrick');
    expect(first.ok).toBe(true);
    const same = hireTavernCompanion(first.state, 'comp_garrick');
    expect(same).toMatchObject({ ok: false, events: [] });
    expect(same.state).toBe(first.state);
    const replacement = hireTavernCompanion(first.state, 'comp_elara');
    expect(replacement.ok).toBe(true);
    expect(replacement.state.player.copper).toBe(first.state.player.copper - getCompanionById('comp_elara').hireCost);
    expect(replacement.state.activeCompanion?.companionId).toBe('comp_elara');
    const event = replacement.events.find((entry) => entry.type === 'COMPANION_HIRED');
    expect(event?.payload.replacedCompanionId).toBe('comp_garrick');
    expect(event?.message).toContain(`「${getCompanionById('comp_garrick').name}」已离队，由「${getCompanionById('comp_elara').name}」接替`);
  });
});
