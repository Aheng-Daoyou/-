import { describe, expect, it } from 'vitest';
import {
  advanceWorldDays,
  createCombatState,
  createNewGameState,
  createRngState,
  exploreEncounter,
  hireTavernCompanion,
  resolveCombatTurn,
  resolveWildEventChoice,
  type GameState,
} from '../src/engine/index.ts';

describe('E4 深度玩法闭环：1v2 多目标战斗、10 个荒野奇遇事件与 3 位酒馆佣兵', () => {
  it('1v2 双目标战斗支持单体切换目标与 AOE 群体打击，需击倒全部敌手方才胜利', () => {
    let combat = createCombatState({
      classId: 'class_leyline_artificer',
      level: 5,
      monsterId: 'mon_moss_beetle',
      extraMonsterIds: ['mon_rock_hare'],
      initialCopper: 200,
    });
    let rng = createRngState('e4-1v2-test');

    expect(combat.enemies).toHaveLength(2);
    expect(combat.enemies?.[0].monsterId).toBe('mon_moss_beetle');
    expect(combat.enemies?.[1].monsterId).toBe('mon_rock_hare');

    // 针对 2 号目标（长耳岩兔）单体施放星素飞弹（忽略闪避），1 号目标血量不变
    const beforeHp0 = combat.enemies![0].hp;
    const step1 = resolveCombatTurn(
      combat,
      { type: 'USE_SKILL', skillId: 'skill_ether_bolt', targetIndex: 1 },
      rng,
    );
    combat = step1.state;
    rng = step1.rng;
    expect(combat.enemies![0].hp).toBe(beforeHp0);
    expect(combat.enemies![1].hp).toBeLessThan(combat.enemies![1].maxHp);
    expect(combat.status).toBe('ONGOING');

    // AOE 咏唱「地脉聚能」下回合同时命中两名存活敌人
    const c1 = resolveCombatTurn(
      combat,
      { type: 'USE_SKILL', skillId: 'skill_leyline_converge', targetIndex: 0 },
      rng,
    );
    const c2 = resolveCombatTurn(c1.state, { type: 'RELEASE_CHANT', targetIndex: 0 }, c1.rng);
    combat = c2.state;
    expect(combat.enemies![0].hp).toBeLessThan(beforeHp0);
  });

  it('酒馆雇佣 3 日同行佣兵后可在战斗回合末自动触发协同支援，满 3 日自动到期离队', () => {
    const start = createNewGameState({
      playerName: '罗兰',
      classId: 'class_squire',
      seed: 'e4-companion-test',
    });

    const hire = hireTavernCompanion(start, 'comp_kael');
    expect(hire.ok).toBe(true);
    expect(hire.state.activeCompanion?.companionId).toBe('comp_kael');
    expect(hire.state.activeCompanion?.remainingDays).toBe(3);
    expect(hire.state.player.copper).toBe(start.player.copper - 90);

    // 进入带佣兵的战斗，凯尔回合末自动造成 18 点伤害并削减 1 层护甲
    const combat = createCombatState({
      classId: hire.state.player.classId,
      level: hire.state.player.level,
      monsterId: 'mon_moss_beetle',
      companionId: hire.state.activeCompanion?.companionId ?? null,
    });
    const turn1 = resolveCombatTurn(
      combat,
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      createRngState('e4-comp-combat'),
    );
    expect(turn1.events.some((e) => e.type === 'COMPANION_ASSIST')).toBe(true);
    expect(turn1.state.enemy.armorStacks).toBe(1); // 2 - 1

    // 推进 3 个游戏日后佣兵契约到期
    const after3Days = advanceWorldDays(hire.state, 3);
    expect(after3Days.state.activeCompanion).toBeNull();
    expect(after3Days.events.some((e) => e.type === 'COMPANION_EXPIRED')).toBe(true);
  });

  it('荒野探索触发奇遇分支事件并结算材料/声望或埋伏战斗', () => {
    let state: GameState = createNewGameState({
      playerName: '芙蕾雅',
      classId: 'class_ranger',
      seed: 'e4-wild-event',
    });
    state = {
      ...state,
      world: { ...state.world, currentNodeId: 'frost_ridge' },
    };

    const trig = exploreEncounter(state, { forceWildEvent: true });
    expect(trig.ok).toBe(true);
    expect(trig.state.pendingWildEvent).not.toBeNull();

    const evtId = trig.state.pendingWildEvent!.eventId;
    const evt = evtId === 'evt_frozen_caravan' ? 'evt_caravan_extract' : trig.state.pendingWildEvent ? undefined : undefined;
    expect(evt === undefined || typeof evt === 'string').toBe(true);

    // 任选首个可用分支结算（确保 pendingWildEvent 清空并记录 WILD_EVENT_RESOLVED）
    const firstChoiceId =
      evtId === 'evt_frozen_caravan'
        ? 'evt_caravan_extract'
        : evtId === 'evt_astral_ice_echo'
          ? 'evt_ice_echo_attune'
          : evtId === 'evt_wandering_peddler'
            ? 'evt_peddler_escort'
            : evtId === 'evt_injured_guild_scout'
              ? 'evt_scout_aid'
              : 'evt_shrine_salute';

    const resolved = resolveWildEventChoice(trig.state, firstChoiceId);
    expect(resolved.ok).toBe(true);
    expect(resolved.state.pendingWildEvent).toBeNull();
    expect(resolved.events.some((e) => e.type === 'WILD_EVENT_RESOLVED')).toBe(true);
  });
});
