import { describe, expect, it } from 'vitest';
import {
  acceptQuest,
  advanceWorldDay,
  advanceWorldDays,
  applyMonsterKillToEcology,
  clearActiveRegionEvent,
  completeQuest,
  createNewGameState,
  createRegionEvent,
  debugSimulatePredatorClearance,
  debugSimulatePredatorSurge,
  debugSimulatePreyCull,
  engageRoadBlockade,
  enqueueOrActivateRegionEvent,
  findShortestPath,
  getEdgeEncounterMultiplier,
  getMaterialMarketQuotes,
  getMonsterRespawnCooldownDays,
  isPredatorSpilloverActive,
  STARTING_NODE_ID,
  travelToNode,
} from '../src/engine/index.ts';

describe('M4 活体生态链、道路封锁联动与区域互斥事件槽（src/engine/ecology & worldTick）', () => {
  it('全链路：猛刷长耳岩兔 → 灰鬃豺狼饥饿外溢(HAZARD) → 升级封路(BLOCKED) → 公会刷出疏通委托 → 清剿提交后恢复 OPEN 且 3 日内价格回落', () => {
    let state = createNewGameState({
      playerName: '生态巡查官',
      classId: 'class_squire',
      seed: 'm4-ecology-chain-1',
    });

    // 初始状态：青苔林道稳态，道路 OPEN，紧急疏通委托 LOCKED，简报 2-3 条
    expect(state.ecology['region_moss_trail'].density.prey).toBe(55);
    expect(state.ecology['region_moss_trail'].density.predator).toBe(48);
    expect(state.world.edgeStatuses['edge_greythorn_moss_camp']).toBe('OPEN');
    expect(state.quests['quest_clear_moss_road'].status).toBe('LOCKED');
    expect(state.dailyBriefings.length).toBeGreaterThanOrEqual(2);
    expect(state.dailyBriefings.length).toBeLessThanOrEqual(3);

    // 1. 连续猛刷 5 只长耳岩兔 -> 青苔林道底层密度跌破 25
    const afterCull = debugSimulatePreyCull(state, 'region_moss_trail', 5);
    expect(afterCull.ok).toBe(true);
    state = afterCull.state;
    expect(state.ecology['region_moss_trail'].density.prey).toBeLessThan(25);

    // 2. 推进 1 天（Day 2）：触发灰鬃豺狼饥饿外溢 -> 道路变 HAZARD，遇敌倍率=2.0，公会刷出疏通委托
    const day2 = advanceWorldDay(state);
    expect(day2.ok).toBe(true);
    state = day2.state;
    expect(state.world.day).toBe(2);
    expect(state.ecology['region_moss_trail'].activeEvent?.type).toBe('PREDATOR_SPILLOVER');
    expect(state.world.edgeStatuses['edge_greythorn_moss_camp']).toBe('HAZARD');
    expect(getEdgeEncounterMultiplier('HAZARD')).toBe(2.0);
    expect(isPredatorSpilloverActive(state, 'region_moss_trail')).toBe(true);
    expect(state.quests['quest_clear_moss_road'].status).toBe('AVAILABLE');
    expect(
      state.dailyBriefings.some(
        (b) => b.regionId === 'region_moss_trail' && (b.severity === 'WARN' || b.severity === 'DANGER'),
      ),
    ).toBe(true);

    // 3. 放任外溢再推进 1 天（Day 3）：升级为商路封锁（BLOCKED）
    const day3 = advanceWorldDay(state);
    expect(day3.ok).toBe(true);
    state = day3.state;
    expect(state.ecology['region_moss_trail'].activeEvent?.type).toBe('ROAD_BLOCKADE');
    expect(state.world.edgeStatuses['edge_greythorn_moss_camp']).toBe('BLOCKED');

    // 验证 BLOCKED 严格阻断普通移动与 findShortestPath
    const blockedTravel = travelToNode(state, 'moss_camp');
    expect(blockedTravel.ok).toBe(false);
    expect(blockedTravel.reason).toContain('封锁');
    expect(
      findShortestPath(STARTING_NODE_ID, 'moss_hollow', state.world.edgeStatuses),
    ).toBeNull();

    // 验证青苔林道特产（如发光星苔）因封路与稀缺市价上涨且带有封路稀缺标记
    const starmossPeakQuote = getMaterialMarketQuotes(state).find(
      (q) => q.materialId === 'mat_glowing_starmoss',
    )!;
    expect(starmossPeakQuote.blockaded).toBe(true);
    expect(starmossPeakQuote.buyPrice).toBeGreaterThan(starmossPeakQuote.basePrice);

    // 4. 在星环公会接取紧急疏通委托，验证支持强行突入封锁路段迎击灰鬃豺狼
    const accepted = acceptQuest(state, 'quest_clear_moss_road');
    expect(accepted.ok).toBe(true);
    state = accepted.state;
    expect(state.quests['quest_clear_moss_road'].status).toBe('ACTIVE');

    // 验证突入清剿入口可正常拉起灰鬃豺狼战斗（测试纯函数不污染 state）
    const assault = engageRoadBlockade(state, 'edge_greythorn_moss_camp');
    expect(assault.ok).toBe(true);
    expect(assault.meta?.monsterId).toBe('mon_grey_jackal');
    expect(assault.state.activeCombat?.enemy.monsterId).toBe('mon_grey_jackal');

    // 5. 击杀 4 只灰鬃豺狼使紧急委托就绪 -> 提交委托 -> 道路立刻恢复 OPEN 并进入 3 日价格回落
    const clearedKills = debugSimulatePredatorClearance(state, 'region_moss_trail', 4);
    expect(clearedKills.ok).toBe(true);
    state = clearedKills.state;
    expect(state.quests['quest_clear_moss_road'].status).toBe('READY');

    const completed = completeQuest(state, 'quest_clear_moss_road');
    expect(completed.ok).toBe(true);
    state = completed.state;
    expect(state.quests['quest_clear_moss_road'].status).toBe('COMPLETED');
    expect(state.world.edgeStatuses['edge_greythorn_moss_camp']).toBe('OPEN');
    expect(state.ecology['region_moss_trail'].activeEvent).toBeNull();
    expect(state.ecology['region_moss_trail'].roadRecoveryDaysLeft).toBe(3);
    expect(
      findShortestPath(STARTING_NODE_ID, 'moss_hollow', state.world.edgeStatuses),
    ).not.toBeNull();

    // 6. 连续推进 3 个游戏日，验证发光星苔市价较封路峰值显著回落
    const after3Days = advanceWorldDays(state, 3);
    expect(after3Days.ok).toBe(true);
    state = after3Days.state;
    const starmossRecovered = getMaterialMarketQuotes(state).find(
      (q) => q.materialId === 'mat_glowing_starmoss',
    )!;
    expect(starmossRecovered.blockaded).toBe(false);
    expect(starmossRecovered.buyPrice).toBeLessThan(starmossPeakQuote.buyPrice);
  });

  it('中层掠食者密度 >= 80 时次日直接触发商路封锁（BLOCKED）', () => {
    let state = createNewGameState({
      playerName: '边疆斥候',
      classId: 'class_ranger',
      seed: 'm4-predator-surge',
    });

    const surged = debugSimulatePredatorSurge(state, 'region_red_iron_gorge');
    expect(surged.ok).toBe(true);
    expect(surged.state.ecology['region_red_iron_gorge'].density.predator).toBeGreaterThanOrEqual(80);

    const nextDay = advanceWorldDay(surged.state);
    expect(nextDay.ok).toBe(true);
    expect(nextDay.state.ecology['region_red_iron_gorge'].activeEvent?.type).toBe('ROAD_BLOCKADE');
    expect(nextDay.state.world.edgeStatuses['edge_greythorn_gorge_entrance']).toBe('BLOCKED');
    expect(
      findShortestPath(STARTING_NODE_ID, 'gorge_entrance', nextDay.state.world.edgeStatuses),
    ).toBeNull();
  });

  it('区域互斥主控事件槽：同区同一时刻最多 1 个活跃事件，低优先级入队，高优先级接管，清除后晋升排队事件', () => {
    const start = createNewGameState({
      playerName: '事件校验员',
      classId: 'class_arcanist',
      seed: 'm4-mutex-slot',
    });
    let regState = start.ecology['region_moss_trail'];
    expect(regState.activeEvent).toBeNull();

    // 1. 激活高优先级事件 ROAD_BLOCKADE (100)
    const blockade = createRegionEvent('ROAD_BLOCKADE', 'region_moss_trail', 2);
    const r1 = enqueueOrActivateRegionEvent(regState, blockade);
    expect(r1.activated).toBe(true);
    expect(r1.regionState.activeEvent?.type).toBe('ROAD_BLOCKADE');
    regState = r1.regionState;

    // 2. 尝试注入低优先级事件 APEX_AWAKENING (50) -> 严禁覆盖主控槽，必须进入队列
    const apex = createRegionEvent('APEX_AWAKENING', 'region_moss_trail', 2);
    const r2 = enqueueOrActivateRegionEvent(regState, apex);
    expect(r2.activated).toBe(false);
    expect(r2.queued).toBe(true);
    expect(r2.regionState.activeEvent?.type).toBe('ROAD_BLOCKADE');
    expect(r2.regionState.queuedEvents.map((e) => e.type)).toEqual(['APEX_AWAKENING']);
    regState = r2.regionState;

    // 3. 重复注入同类型低优先级事件不会重复入队
    const r2Dup = enqueueOrActivateRegionEvent(regState, apex);
    expect(r2Dup.queued).toBe(false);
    expect(r2Dup.regionState.queuedEvents).toHaveLength(1);

    // 4. 再注入更低优先级事件 BOUNTIFUL_HARVEST (30) -> 队列按优先级降序排列
    const bounty = createRegionEvent('BOUNTIFUL_HARVEST', 'region_moss_trail', 2);
    const r3 = enqueueOrActivateRegionEvent(regState, bounty);
    expect(r3.queued).toBe(true);
    expect(r3.regionState.queuedEvents.map((e) => e.type)).toEqual([
      'APEX_AWAKENING',
      'BOUNTIFUL_HARVEST',
    ]);
    regState = r3.regionState;

    // 5. 清除主控事件后，自动晋升队列中最高优先级的 APEX_AWAKENING
    const afterClear = clearActiveRegionEvent(regState);
    expect(afterClear.activeEvent?.type).toBe('APEX_AWAKENING');
    expect(afterClear.queuedEvents.map((e) => e.type)).toEqual(['BOUNTIFUL_HARVEST']);
  });

  it('精英魔物（棘角古鹿）击杀后压制区域掠食者并进入 5 游戏日重生冷却，满 5 日后自动重生', () => {
    let state = createNewGameState({
      playerName: '猎鹿人',
      classId: 'class_ranger',
      seed: 'm4-elite-cooldown',
    });

    const predatorBefore = state.ecology['region_moss_trail'].density.predator;
    const killed = applyMonsterKillToEcology(state, 'mon_thorn_stag');
    state = killed.state;

    expect(state.ecology['region_moss_trail'].density.apex).toBe(0);
    expect(state.ecology['region_moss_trail'].density.predator).toBe(predatorBefore - 12);
    expect(getMonsterRespawnCooldownDays(state, 'mon_thorn_stag')).toBe(5);

    // 推进 4 天仍在冷却（余 1 日）
    state = advanceWorldDays(state, 4).state;
    expect(getMonsterRespawnCooldownDays(state, 'mon_thorn_stag')).toBe(1);
    expect(state.ecology['region_moss_trail'].density.apex).toBe(0);

    // 第 5 天结束重生冷却，棘角古鹿重新回到青苔林道生态位
    state = advanceWorldDay(state).state;
    expect(getMonsterRespawnCooldownDays(state, 'mon_thorn_stag')).toBe(0);
    expect(state.ecology['region_moss_trail'].density.apex).toBeGreaterThan(0);
  });
});
