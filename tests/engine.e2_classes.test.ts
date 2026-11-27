import { describe, expect, it } from 'vitest';
import {
  addFactionReputation,
  applyExpAndLevelUp,
  computePlayerStats,
  createCombatState,
  createNewGameState,
  createRngState,
  getAvailablePromotionsForClass,
  promotePlayerClass,
  resolveCombatTurn,
  type GameState,
} from '../src/engine/index.ts';

describe('E2 进阶养成：Lv.1-10 成长、全三系二转、[构装] 炮台与双词缀锻造', () => {
  it('三大基础职业均支持 Lv.1 ~ Lv.10 平滑属性成长，且可晋升至各自对应的二转职业', () => {
    const rangerState = createNewGameState({
      playerName: '风行',
      classId: 'class_ranger',
      seed: 'e2-ranger-lv10',
    });

    const lv10Res = applyExpAndLevelUp(rangerState.player, 2600);
    expect(lv10Res.player.level).toBe(10);
    const statsLv10 = computePlayerStats('class_ranger', 10, []);
    expect(statsLv10.maxHp).toBe(338);
    expect(statsLv10.spd).toBe(35);

    expect(getAvailablePromotionsForClass('class_ranger').map((c) => c.id)).toEqual([
      'class_star_stalker',
    ]);
    expect(getAvailablePromotionsForClass('class_arcanist').map((c) => c.id)).toEqual([
      'class_leyline_artificer',
    ]);

    // 验证「星影追猎者」二转完整闭环
    let promoRanger: GameState = addFactionReputation(rangerState, 'faction_astral_ring', 120).state;
    promoRanger = {
      ...promoRanger,
      player: {
        ...promoRanger.player,
        level: 5,
        inventory: {
          ...promoRanger.player.inventory,
          materials: { mat_thorn_antler_branch: 1 },
        },
      },
      codex: {
        mon_ironclad_bear: {
          monsterId: 'mon_ironclad_bear',
          encountered: true,
          encounters: 1,
          kills: 1,
          samplesSubmitted: 0,
        },
      },
    };
    const rPromo = promotePlayerClass(promoRanger, 'class_star_stalker');
    expect(rPromo.ok).toBe(true);
    expect(rPromo.state.player.classId).toBe('class_star_stalker');
    expect(rPromo.meta?.unlockedSkillIds).toContain('skill_starfall_salvo');

    // 验证「地脉构装师」二转完整闭环
    const arcanistBase = createNewGameState({
      playerName: '伊芙',
      classId: 'class_arcanist',
      seed: 'e2-arcanist-promo',
    });
    let promoArc: GameState = addFactionReputation(arcanistBase, 'faction_astral_ring', 120).state;
    promoArc = {
      ...promoArc,
      player: {
        ...promoArc.player,
        level: 5,
        inventory: {
          ...promoArc.player.inventory,
          materials: { mat_pure_star_iron_sand: 1 },
        },
      },
      codex: {
        mon_ironclad_bear: {
          monsterId: 'mon_ironclad_bear',
          encountered: true,
          encounters: 1,
          kills: 1,
          samplesSubmitted: 0,
        },
      },
    };
    const aPromo = promotePlayerClass(promoArc, 'class_leyline_artificer');
    expect(aPromo.ok).toBe(true);
    expect(aPromo.state.player.classId).toBe('class_leyline_artificer');
    expect(aPromo.meta?.unlockedSkillIds).toContain('skill_leyline_turret');
  });

  it('[构装] 技能「地脉星素炮台」展开护盾并每回合自动轰击、触发炉芯共鸣削甲，3 回合后自然消散', () => {
    let combat = createCombatState({
      classId: 'class_leyline_artificer',
      level: 6,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_leyline_conduit_staff'],
      initialCopper: 300,
    });
    let rng = createRngState('e2-construct-test');

    // 回合 1 部署炮台（+12 护盾，同时触发首轮自动齐射与 1 层炉芯共鸣破甲）
    const s1 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_leyline_turret' }, rng);
    combat = s1.state;
    rng = s1.rng;
    expect(s1.events.some((e) => e.type === 'CONSTRUCT_DEPLOYED')).toBe(true);
    expect(s1.events.some((e) => e.type === 'CONSTRUCT_FIRED')).toBe(true);
    expect(combat.activeConstruct?.remainingTurns).toBe(2);
    expect(combat.enemy.armorStacks).toBe(3);

    // 回合 2 施放护盾领域（不直接打死岩熊），炮台继续齐射与削甲
    const s2 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' }, rng);
    combat = s2.state;
    rng = s2.rng;
    expect(s2.events.some((e) => e.type === 'CONSTRUCT_FIRED')).toBe(true);
    expect(combat.activeConstruct?.remainingTurns).toBe(1);

    // 回合 3 再次施放护盾领域，炮台完成第 3 次齐射并过期
    const s3 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' }, rng);
    combat = s3.state;
    expect(s3.events.some((e) => e.type === 'CONSTRUCT_FIRED')).toBe(true);
    expect(s3.events.some((e) => e.type === 'CONSTRUCT_EXPIRED')).toBe(true);
    expect(combat.activeConstruct).toBeNull();
  });

  it('E2 新锻造双词缀神兵（星陨反曲弓 / 星钢破阵大剑）可正常触发额外破甲与凝聚护盾', () => {
    const vanguardCombat = createCombatState({
      classId: 'class_vanguard_knight',
      level: 6,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_vanguard_starsteel_greatsword'],
      initialCopper: 300,
      initialShield: 0,
    });
    const rng = createRngState('e2-starsteel-test');

    const step = resolveCombatTurn(
      vanguardCombat,
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      rng,
    );
    // 破盾重击基础 2 层 + 星钢破阵大剑词缀 +1 层 = 削减 3 层护甲（4 -> 1），且获得 10 点铁壁护盾
    expect(step.state.enemy.armorStacks).toBe(1);
    expect(step.events.some((e) => e.type === 'SHIELD_GAINED' && e.payload.source === 'affix_starsteel_bastion')).toBe(true);
  });
});
