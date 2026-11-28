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

describe('E2 进阶养成：Lv.1-10 成长、全三系双分支六大二转、[构装] 炮台与双词缀锻造', () => {
  it('三大基础职业均支持 Lv.1 ~ Lv.10 平滑属性成长，且每系均提供 2 条截然不同的二转分支', () => {
    const rangerState = createNewGameState({
      playerName: '风行',
      classId: 'class_ranger',
      seed: 'e2-ranger-lv10',
    });

    const lv10Res = applyExpAndLevelUp(rangerState.player, 3850);
    expect(lv10Res.player.level).toBe(10);
    const statsLv10 = computePlayerStats('class_ranger', 10, [
      'equip_starter_hunter_bow',
      'equip_starter_traveler_tunic',
    ]);
    expect(statsLv10.maxHp).toBe(338);
    expect(statsLv10.spd).toBe(35);

    expect(getAvailablePromotionsForClass('class_squire').map((c) => c.id)).toEqual([
      'class_vanguard_knight',
      'class_crimson_blademaster',
    ]);
    expect(getAvailablePromotionsForClass('class_ranger').map((c) => c.id)).toEqual([
      'class_star_stalker',
      'class_verdant_warden',
    ]);
    expect(getAvailablePromotionsForClass('class_arcanist').map((c) => c.id)).toEqual([
      'class_leyline_artificer',
      'class_astral_archmage',
    ]);

    // 验证游侠分支一「星影追猎者」与分支二「幽林陷阵师」均可完整晋升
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
    expect(rPromo.meta?.unlockedSkillIds).toContain('skill_shadow_mark');

    const wPromo = promotePlayerClass(promoRanger, 'class_verdant_warden');
    expect(wPromo.ok).toBe(true);
    expect(wPromo.state.player.classId).toBe('class_verdant_warden');
    expect(wPromo.meta?.unlockedSkillIds).toContain('skill_venom_barrage');
    expect(wPromo.meta?.unlockedSkillIds).toContain('skill_ancient_bramble');

    // 验证法师分支一「地脉构装师」与分支二「星陨大贤者」均可完整晋升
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
    expect(aPromo.meta?.unlockedSkillIds).toContain('skill_overload_nova');

    const mPromo = promotePlayerClass(promoArc, 'class_astral_archmage');
    expect(mPromo.ok).toBe(true);
    expect(mPromo.state.player.classId).toBe('class_astral_archmage');
    expect(mPromo.meta?.unlockedSkillIds).toContain('skill_astral_meteor');
    expect(mPromo.meta?.unlockedSkillIds).toContain('skill_ether_shatter');
  });

  it('[构装] 技能「地脉星素炮台」受「构装障壁」被动延长至 4 回合，每回合自动齐射、破甲并凝聚魔导护盾', () => {
    let combat = createCombatState({
      classId: 'class_leyline_artificer',
      level: 5,
      monsterId: 'mon_ironclad_bear',
      initialCopper: 300,
    });
    let rng = createRngState('e2-construct-test');

    // 回合 1 部署炮台（基础 3 + 构装障壁 +1 = 4 回合；首轮自动齐射消耗 1 回合 -> 剩余 3，且凝聚构装障壁护盾）
    const s1 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_leyline_turret' }, rng);
    combat = s1.state;
    rng = s1.rng;
    expect(s1.events.some((e) => e.type === 'CONSTRUCT_DEPLOYED')).toBe(true);
    expect(s1.events.some((e) => e.type === 'CONSTRUCT_FIRED')).toBe(true);
    expect(s1.events.some((e) => e.type === 'SHIELD_GAINED' && e.payload.source === 'passive_construct_ward')).toBe(true);
    expect(combat.activeConstruct?.remainingTurns).toBe(3);
    expect(combat.enemy.armorStacks).toBe(3);

    const s2 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' }, rng);
    combat = s2.state;
    rng = s2.rng;
    expect(combat.activeConstruct?.remainingTurns).toBe(2);

    const s3 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' }, rng);
    combat = s3.state;
    rng = s3.rng;
    expect(combat.activeConstruct?.remainingTurns).toBe(1);

    const s4 = resolveCombatTurn(combat, { type: 'USE_SKILL', skillId: 'skill_starlight_aegis' }, rng);
    combat = s4.state;
    expect(s4.events.some((e) => e.type === 'CONSTRUCT_EXPIRED')).toBe(true);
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
    expect(step.state.enemy.armorStacks).toBe(1);
    expect(step.events.some((e) => e.type === 'SHIELD_GAINED' && e.payload.source === 'affix_starsteel_bastion')).toBe(true);
  });

  it('六大二转职业专属特性与核心战技差异化机制在战斗引擎中真实生效（无通用回蓝同质化）', () => {
    // 1. 猩红剑圣：「绯红乱舞」3 段物理连斩触发「剑意嗜血」吸血 + 「断罪居合」残血必暴击
    const cb = createCombatState({
      classId: 'class_crimson_blademaster',
      level: 6,
      monsterId: 'mon_ironclad_bear',
      initialHp: 120,
    });
    const cbTurn = resolveCombatTurn(
      cb,
      { type: 'USE_SKILL', skillId: 'skill_crimson_flurry' },
      createRngState('e2-crimson-flurry-test'),
    );
    expect(cbTurn.events.some((e) => e.type === 'HEAL_APPLIED' && e.payload.source === 'passive_crimson_lifesteal')).toBe(true);

    // 2. 幽林陷阵师：「蚀骨毒雨」直接挂剧毒并受「腐毒蔓延」+12 伤；「古森绞杀阵」展开破甲 + 凝聚荆棘护盾
    let vw = createCombatState({
      classId: 'class_verdant_warden',
      level: 6,
      monsterId: 'mon_ironclad_bear',
    });
    let vwRng = createRngState('e2-verdant-warden-test');
    const vwVenom = resolveCombatTurn(vw, { type: 'USE_SKILL', skillId: 'skill_venom_barrage' }, vwRng);
    vw = vwVenom.state;
    vwRng = vwVenom.rng;
    const dotEv = vwVenom.events.find((e) => e.type === 'DOT_TICK');
    expect(dotEv?.payload.damage).toBe(30); // 基础 18 + 腐毒蔓延 12

    const vwDomain = resolveCombatTurn(vw, { type: 'USE_SKILL', skillId: 'skill_ancient_bramble' }, vwRng);
    expect(vwDomain.events.some((e) => e.type === 'DOMAIN_ACTIVATED')).toBe(true);
    expect(vwDomain.events.some((e) => e.type === 'SHIELD_GAINED')).toBe(true);

    // 3. 星陨大贤者：「星穹坠落」咏唱自动展开 22 点星穹护壁且免疫重击打断，释放后「超新星回响」额外破甲
    let am = createCombatState({
      classId: 'class_astral_archmage',
      level: 6,
      monsterId: 'mon_ironclad_bear',
      initialEther: 40,
    });
    let amRng = createRngState('e2-astral-archmage-test');
    const amChant = resolveCombatTurn(am, { type: 'USE_SKILL', skillId: 'skill_astral_meteor' }, amRng);
    am = amChant.state;
    amRng = amChant.rng;
    expect(amChant.events.some((e) => e.type === 'SHIELD_GAINED' && e.payload.source === 'passive_astral_focus')).toBe(true);
    expect(am.player.chanting?.skillId).toBe('skill_astral_meteor');

    const amRelease = resolveCombatTurn(am, { type: 'RELEASE_CHANT' }, amRng);
    // 铁甲岩熊初始 4 层护甲 -> 星穹坠落 3 层 + 超新星回响 +1 层 = 4 层瞬间破防！
    expect(amRelease.state.enemy.armorStacks).toBe(0);
    expect(amRelease.events.some((e) => e.type === 'ARMOR_BROKEN')).toBe(true);

    // 4. 确认六大二转职业均无同质化回蓝被动
    for (const cid of [
      'class_vanguard_knight',
      'class_crimson_blademaster',
      'class_star_stalker',
      'class_verdant_warden',
      'class_leyline_artificer',
      'class_astral_archmage',
    ]) {
      const stats = computePlayerStats(cid, 6, []);
      expect(stats.etherRegenPerTurn).toBe(0);
    }
  });
});
