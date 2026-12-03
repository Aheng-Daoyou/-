import { describe, expect, it } from 'vitest';
import {
  advanceWorldDay,
  buyConsumableFromShop,
  buyFeaturedEquipmentFromShop,
  buyMaterialFromShop,
  buyMysteryEquipmentBox,
  computeAdjustedMonsterExp,
  computePlayerStats,
  createCombatState,
  createNewGameState,
  createRngState,
  debugPreparePromotionExam,
  dismissFinishedCombat,
  dispatchCombatAction,
  exploreEncounter,
  gatherAtCurrentNode,
  generateDailyEcologyBriefings,
  getCurrentEnemyIntent,
  getEquipmentTemplateTier,
  getEquippedIdList,
  getGoldenScalesTradePerks,
  getMonsterById,
  getMysteryBoxPriceForTier,
  getNodeGatherQuotaStatus,
  getPlayerMaterialTradePrices,
  getPlayerStamina,
  getTavernRestCost,
  isNightHour,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  NODE_DAILY_GATHER_HARD_CAP,
  RECIPES_DATA,
  resolveCombatTurn,
  resolveWildEventChoice,
  restAtTavern,
  sellConsumableToShop,
  sellMaterialToShop,
  travelToNode,
  type CombatState,
  type GameState,
} from '../src/engine/index.ts';

describe('审计修复与系统扩展专项回归测试', () => {
  it('【P0-01】Lv.1 可首日进入霜星裂谷，但雪掩车队宝箱只产出 T1', () => {
    let state = createNewGameState({ playerName: '开拓者', classId: 'class_squire', seed: 'audit-early-108' });
    state = exploreEncounter(travelToNode(state, 'moss_camp').state).state;
    for (let turn = 0; turn < 20 && state.activeCombat?.status === 'ONGOING'; turn += 1) {
      state = dispatchCombatAction(state, { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' }).state;
    }
    expect(state.activeCombat?.status).toBe('VICTORY');
    state = dismissFinishedCombat(state).state;

    for (const nodeId of ['town_greythorn', 'gorge_entrance', 'gorge_vent', 'frost_ridge']) {
      const travel = travelToNode(state, nodeId);
      expect(travel.ok).toBe(true);
      state = travel.state;
    }
    expect(state.world).toMatchObject({ currentNodeId: 'frost_ridge', day: 1 });
    expect(state.player.level).toBe(1);
    state = exploreEncounter(state).state;
    expect(state.pendingWildEvent?.eventId).toBe('evt_frozen_caravan');

    const result = resolveWildEventChoice(state, 'evt_caravan_extract');
    expect(result.ok).toBe(true);
    const [chest] = Object.values(result.state.player.equipmentInstances).filter((i) => i.source === 'CHEST');
    expect(chest?.tier).toBe(1);
    expect(getEquipmentTemplateTier(chest!.templateId)).toBe(1);
  });

  it.each([
    { level: 1, exp: 0, expectedTier: 1 },
    { level: 4, exp: 410, expectedTier: 2 },
    { level: 6, exp: 1080, expectedTier: 3 },
  ])('【P0-01】已到霜星裂谷的 Lv.$level 玩家击败守卫时，装备掉落为 T$expectedTier', ({ level, exp, expectedTier }) => {
    const base = createNewGameState({ playerName: '开拓者', classId: 'class_squire', seed: 'audit-frost-drop' });
    const combat = createCombatState({ classId: base.player.classId, level, monsterId: 'mon_froststar_warden' });
    const woundedEnemy = { ...combat.enemy, hp: 1 }; // 保留领主必掉装备规则，只缩短战斗过程
    const state: GameState = {
      ...base,
      player: { ...base.player, level, exp },
      world: { ...base.world, currentNodeId: 'frost_sanctum' },
      visitedNodeIds: [...base.visitedNodeIds, 'frost_sanctum'],
      activeCombat: { ...combat, enemy: woundedEnemy, enemies: [woundedEnemy] },
    };

    const result = dispatchCombatAction(state, { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' });
    expect(result.state.activeCombat?.status).toBe('VICTORY');
    const [drop] = Object.values(result.state.player.equipmentInstances).filter((i) => i.source === 'DROP');
    expect(drop?.tier).toBe(expectedTier);
    expect(getEquipmentTemplateTier(drop!.templateId)).toBe(expectedTier);
  });

  it('【任务 1】三大基础职业开局均自动配发初始武器与旅衣，且总属性对齐原 Lv.1 平衡基线', () => {
    const squire = createNewGameState({ playerName: '剑士', classId: 'class_squire', seed: 'starter-1' });
    const ranger = createNewGameState({ playerName: '游侠', classId: 'class_ranger', seed: 'starter-2' });
    const arcanist = createNewGameState({ playerName: '星素', classId: 'class_arcanist', seed: 'starter-3' });

    expect(squire.player.equipped.WEAPON).toBe('equip_starter_iron_blade');
    expect(squire.player.equipped.ARMOR).toBe('equip_starter_traveler_tunic');
    expect(ranger.player.equipped.WEAPON).toBe('equip_starter_hunter_bow');
    expect(arcanist.player.equipped.WEAPON).toBe('equip_starter_astral_wand');

    const sqStats = computePlayerStats('class_squire', 1, getEquippedIdList(squire.player.equipped));
    const rgStats = computePlayerStats('class_ranger', 1, getEquippedIdList(ranger.player.equipped));
    const arStats = computePlayerStats('class_arcanist', 1, getEquippedIdList(arcanist.player.equipped));

    expect(sqStats.maxHp).toBe(105);
    expect(sqStats.atk).toBe(15);
    expect(sqStats.def).toBe(10);
    expect(rgStats.maxHp).toBe(90);
    expect(rgStats.atk).toBe(16);
    expect(rgStats.spd).toBe(14);
    expect(arStats.maxHp).toBe(82);
    expect(arStats.matk).toBe(17);
  });

  it('【任务 1 & 3】新增 T2/T3 分化武器与防具词缀真实生效，且战报动态显示装备真名不串名', () => {
    // 霜鳞斗篷（2 次腐蚀免疫 + 8% 减伤）日志必须报「霜鳞斗篷」而非「苔壳皮甲」
    const cloakCombat = createCombatState({
      classId: 'class_squire',
      level: 6,
      monsterId: 'mon_red_claw_lizard',
      equippedIds: ['equip_rime_edge_halberd', 'equip_frost_silk_cloak', 'equip_froststar_astrolabe_amulet'],
    });
    expect(cloakCombat.player.acidResistCharges).toBe(2);
    const step = resolveCombatTurn(
      cloakCombat,
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      createRngState('t3-affix-log'),
    );
    const shieldLog = step.events.find((e) => e.type === 'SHIELD_GAINED');
    expect(shieldLog?.message).toContain('霜牙破冰戟');
    expect(shieldLog?.message).not.toContain('星钢破阵大剑');
    const resistLog = step.events.find((e) => e.type === 'DEBUFF_RESISTED');
    expect(resistLog?.message).toContain('霜鳞斗篷');
    expect(resistLog?.message).not.toContain('苔壳皮甲');

    // 霜星秘典法杖 + 星铁织法袍：咏唱叠加双护盾（24 + 14 = 38）
    const scepterCombat = createCombatState({
      classId: 'class_arcanist',
      level: 8,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_froststar_scepter', 'equip_star_iron_robe'],
    });
    const chantStep = resolveCombatTurn(
      scepterCombat,
      { type: 'USE_SKILL', skillId: 'skill_leyline_converge' },
      createRngState('t3-scepter'),
    );
    expect(chantStep.events.some((e) => e.payload['source'] === 'affix_froststar_cataclysm')).toBe(true);
    expect(chantStep.events.some((e) => e.payload['source'] === 'affix_arcane_ward')).toBe(true);
  });

  it('【任务 2】普通移动不耗精力、节点每日采集配额（3 丰产 + 2 枯竭 + 第 6 次阻断）、跨日重置与酒馆回满精力', () => {
    let state = createNewGameState({ playerName: '采集者', classId: 'class_ranger', seed: 'gather-cap-1' });
    // 验证长途 5 跳赶路至霜星古殿精力仍保持 12/12（仅消耗游戏内小时）
    for (const hop of ['gorge_entrance', 'gorge_vent', 'frost_ridge', 'frost_glacier', 'frost_sanctum']) {
      state = travelToNode(state, hop).state;
    }
    expect(getPlayerStamina(state.player).stamina).toBe(12);
    expect(state.world.hour).toBe(21); // 08:00 + (3+2+3+3+2=13h) = 21:00

    state = travelToNode(state, 'frost_glacier').state;
    for (let i = 0; i < NODE_DAILY_GATHER_HARD_CAP; i += 1) {
      const res = gatherAtCurrentNode(state);
      expect(res.ok).toBe(true);
      state = res.state;
    }
    expect(getPlayerStamina(state.player).stamina).toBe(7); // 仅 5 次采集扣 5 精力
    expect(getNodeGatherQuotaStatus(state, 'frost_glacier').exhausted).toBe(true);
    const blocked = gatherAtCurrentNode(state);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('已耗尽');

    // 跨日后配额清零
    state = advanceWorldDay(state).state;
    expect(getNodeGatherQuotaStatus(state, 'frost_glacier').used).toBe(0);
    expect(gatherAtCurrentNode(state).ok).toBe(true);

    // 返城酒馆休整回满精力 12/12
    state = { ...state, world: { ...state.world, currentNodeId: 'town_greythorn' } };
    const rested = restAtTavern(state);
    expect(rested.ok).toBe(true);
    expect(getPlayerStamina(rested.state.player).stamina).toBe(12);
  });

  it('【任务 2】跨级经验衰减、深夜高危判定与双怪池严禁刷出双精英', () => {
    const beetle = getMonsterById('mon_moss_beetle'); // recommendedLevel: 1, expReward: 18
    expect(computeAdjustedMonsterExp(1, beetle)).toBe(18);
    expect(computeAdjustedMonsterExp(2, beetle)).toBe(18);
    expect(computeAdjustedMonsterExp(3, beetle)).toBe(13); // 70%
    expect(computeAdjustedMonsterExp(4, beetle)).toBe(7); // 40%
    expect(computeAdjustedMonsterExp(7, beetle)).toBe(3); // 15%

    expect(isNightHour(23)).toBe(true);
    expect(isNightHour(3)).toBe(true);
    expect(isNightHour(12)).toBe(false);

    // 在枯树洞穴多次巡查，绝不允许刷出双精英（APEX）
    let base = createNewGameState({ playerName: '斥候', classId: 'class_ranger', seed: 'no-double-apex' });
    base = {
      ...base,
      world: { ...base.world, currentNodeId: 'moss_hollow', hour: 23 },
    };
    for (let i = 0; i < 30; i += 1) {
      const res = exploreEncounter(base, { skipWildEvent: true });
      if (res.ok && res.state.activeCombat?.enemies) {
        const apexCount = res.state.activeCombat.enemies.filter(
          (e) => getMonsterById(e.monsterId).niche === 'APEX',
        ).length;
        expect(apexCount).toBeLessThanOrEqual(1);
        expect(res.state.activeCombat.isNightAmbush).toBe(true);
      }
      base = { ...base, rng: res.state.rng };
    }
  });

  it('【任务 3】0 护甲敌方蓄力仍可被 [破甲] 震荡打断，且棘角古鹿不会满血回血或无限回血', () => {
    // 1. 0 护甲的赤爪岩蜥在 CHARGE 回合应可被破盾重击直接打断
    const baseLizard = createCombatState({
      classId: 'class_squire',
      level: 4,
      monsterId: 'mon_red_claw_lizard',
    });
    const zeroArmorChargingLizard: CombatState = {
      ...baseLizard,
      enemy: {
        ...baseLizard.enemy,
        armorStacks: 0,
        intentIndex: 1, // lizard_charge_acid (CHARGE)
      },
    };
    const interruptStep = resolveCombatTurn(
      zeroArmorChargingLizard,
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      createRngState('zero-armor-interrupt'),
    );
    expect(interruptStep.events.some((e) => e.type === 'ENEMY_CHARGE_INTERRUPTED')).toBe(true);
    expect(interruptStep.state.enemy.isCharged).toBe(false);

    // 2. 满血棘角古鹿轮到蓄力回血时自动回退普攻；已用满 2 次回血后永久不再回血
    const stag = getMonsterById('mon_thorn_stag');
    const stagCombat = createCombatState({
      classId: 'class_squire',
      level: 4,
      monsterId: 'mon_thorn_stag',
    });
    const fullHpChargeCheck = getCurrentEnemyIntent(
      { ...stagCombat.enemy, intentIndex: 1 },
      stag,
    );
    expect(fullHpChargeCheck.id).toBe('stag_gore');

    const exhaustedHealCheck = getCurrentEnemyIntent(
      {
        ...stagCombat.enemy,
        hp: 80,
        intentIndex: 1,
        intentUseCounts: { stag_release_heal: 2 },
      },
      stag,
    );
    expect(exhaustedHealCheck.id).toBe('stag_gore');
  });

  it('【任务 3】高伤 DoT 不被低伤附魔覆盖、星陨反曲弓首回合先攻生效、战败救援推进时间', () => {
    // 1. 风行者挂「酸液涂箭」(6/回合) 后施放「蚀骨毒雨」(18/回合)，DoT 必须保持 18 不被覆盖
    let vw = createCombatState({
      classId: 'class_verdant_warden',
      level: 6,
      monsterId: 'mon_ironclad_bear',
      equippedIds: ['equip_venom_thorn_longbow'],
    });
    let rng = createRngState('dot-no-downgrade');
    const s1 = resolveCombatTurn(vw, { type: 'USE_SKILL', skillId: 'skill_acid_arrow' }, rng);
    vw = s1.state;
    rng = s1.rng;
    const s2 = resolveCombatTurn(vw, { type: 'USE_SKILL', skillId: 'skill_venom_barrage' }, rng);
    const dotTick = s2.events.find((e) => e.type === 'DOT_TICK');
    // 基础 18 + 腐毒蔓延 12 + 蚀毒棘藤长弓 8 = 38
    expect(dotTick?.payload['damage']).toBe(38);
    expect(s2.state.enemy.dot?.damagePerTurn).toBe(18);

    // 2. 星陨反曲弓在首回合对高速霜鳞夜蛾(SPD 22) 应触发 +10 SPD 先攻抢先手
    const snipeCombat = createCombatState({
      classId: 'class_ranger',
      level: 2, // base SPD 14 + 星陨反曲弓 SPD 6 = 20 (< 22)，+10 首回合先攻 -> 30 >= 22 先手！
      monsterId: 'mon_frost_moth',
      equippedIds: ['equip_starfall_recurve'],
    });
    const firstTurn = resolveCombatTurn(
      snipeCombat,
      { type: 'USE_SKILL', skillId: 'skill_gap_snipe' },
      createRngState('starfall-opening-spd'),
    );
    const firstDmg = firstTurn.events.find((e) => e.type === 'DAMAGE_DEALT');
    expect(firstDmg?.actor).toBe('PLAYER');

    // 3. 战败救援回城会推进游戏内小时（不再 0 小时瞬移白嫖）
    let worldState: GameState = createNewGameState({
      playerName: '倒地者',
      classId: 'class_arcanist',
      seed: 'defeat-clock-test',
    });
    worldState = travelToNode(worldState, 'gorge_entrance').state;
    const hourBeforeDefeat = worldState.world.hour;
    const deadlyCombat = createCombatState({
      classId: 'class_arcanist',
      level: 1,
      monsterId: 'mon_ironclad_bear',
      initialHp: 1,
      initialCopper: 100,
    });
    const defeated = dispatchCombatAction(
      { ...worldState, activeCombat: deadlyCombat },
      { type: 'USE_SKILL', skillId: 'skill_ether_bolt' },
    );
    expect(defeated.ok).toBe(true);
    expect(defeated.state.activeCombat?.status).toBe('DEFEAT');
    expect(defeated.state.world.currentNodeId).toBe('town_greythorn');
    expect(defeated.state.world.hour).not.toBe(hourBeforeDefeat);
  });

  it('【深度压测】多目标下高速残血怪先手逃跑时，玩家单点技能自动切换至剩余存活目标不空挥', () => {
    const dual = createCombatState({
      classId: 'class_squire',
      level: 2, // SPD 10 < 岩兔 SPD 14
      monsterId: 'mon_rock_hare',
      extraMonsterIds: ['mon_moss_beetle'],
    });
    const lowHpHare: CombatState = {
      ...dual,
      selectedTargetIndex: 0,
      enemy: { ...dual.enemies![0]!, hp: 5 },
      enemies: [{ ...dual.enemies![0]!, hp: 5 }, dual.enemies![1]!],
    };
    let sawHareFleeWithBeetleHit = false;
    for (let s = 1; s <= 20; s += 1) {
      const step = resolveCombatTurn(
        lowHpHare,
        { type: 'USE_SKILL', skillId: 'skill_diagonal_slash', targetIndex: 0 },
        createRngState(`flee-retarget-${s}`),
      );
      const fled = step.events.some((e) => e.type === 'ENEMY_FLED');
      const hitBeetle = step.events.some((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER');
      if (fled && hitBeetle) {
        sawHareFleeWithBeetleHit = true;
        expect(step.state.status).toBe('ONGOING');
        expect(step.state.enemies![1]!.hp).toBeLessThan(dual.enemies![1]!.hp);
        break;
      }
    }
    expect(sawHareFleeWithBeetleHit).toBe(true);
  });

  it('【深度压测】全六大二转职业持各自适配神兵实战讨伐「铁甲岩熊」与「霜星古殿守卫」均可稳定通关', () => {
    const builds: Array<{ classId: string; level: number; monsterId: string; equippedIds: string[] }> = [
      {
        classId: 'class_vanguard_knight',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_vanguard_starsteel_greatsword', 'equip_iron_bear_heavy_armor'],
      },
      {
        classId: 'class_crimson_blademaster',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_crimson_red_iron_katana', 'equip_lizard_scale_coat'],
      },
      {
        classId: 'class_star_stalker',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_starfall_recurve', 'equip_lizard_scale_coat'],
      },
      {
        classId: 'class_verdant_warden',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_venom_thorn_longbow', 'equip_lizard_scale_coat'],
      },
      {
        classId: 'class_leyline_artificer',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_leyline_conduit_staff', 'equip_star_iron_robe'],
      },
      {
        classId: 'class_astral_archmage',
        level: 6,
        monsterId: 'mon_ironclad_bear',
        equippedIds: ['equip_leyline_conduit_staff', 'equip_star_iron_robe'],
      },
      {
        classId: 'class_crimson_blademaster',
        level: 10,
        monsterId: 'mon_froststar_warden',
        equippedIds: ['equip_glacier_bloodblade', 'equip_frost_silk_cloak', 'equip_froststar_astrolabe_amulet'],
      },
      {
        classId: 'class_astral_archmage',
        level: 10,
        monsterId: 'mon_froststar_warden',
        equippedIds: ['equip_froststar_scepter', 'equip_frost_silk_cloak', 'equip_froststar_astrolabe_amulet'],
      },
    ];

    for (const b of builds) {
      let c = createCombatState({
        classId: b.classId,
        level: b.level,
        monsterId: b.monsterId,
        equippedIds: b.equippedIds,
        consumables: { cons_hemostatic_salve: 5, cons_starmoss_vial: 5 },
      });
      let rng = createRngState(`stress-${b.classId}-${b.monsterId}`);
      for (let t = 0; t < 28 && c.status === 'ONGOING'; t += 1) {
        let action;
        if (c.player.chanting) {
          action = { type: 'RELEASE_CHANT' as const };
        } else if (c.player.hp <= c.player.maxHp * 0.4 && (c.player.consumables['cons_hemostatic_salve'] ?? 0) > 0) {
          action = { type: 'USE_CONSUMABLE' as const, consumableId: 'cons_hemostatic_salve' };
        } else if (c.player.ether < 5 && (c.player.consumables['cons_starmoss_vial'] ?? 0) > 0) {
          action = { type: 'USE_CONSUMABLE' as const, consumableId: 'cons_starmoss_vial' };
        } else {
          // 优先破甲 / 构装 / 领域 / 职业高伤技
          const skills = (
            b.classId === 'class_vanguard_knight'
              ? ['skill_ironwall_charge', 'skill_aegis_bulwark', 'skill_shield_breaker', 'skill_diagonal_slash']
              : b.classId === 'class_crimson_blademaster'
                ? ['skill_judgment_iaido', 'skill_crimson_flurry', 'skill_shield_breaker', 'skill_diagonal_slash']
                : b.classId === 'class_star_stalker'
                  ? ['skill_starfall_salvo', 'skill_gap_snipe', 'skill_gale_volley']
                  : b.classId === 'class_verdant_warden'
                    ? ['skill_ancient_bramble', 'skill_venom_barrage', 'skill_gap_snipe', 'skill_gale_volley']
                    : b.classId === 'class_leyline_artificer'
                      ? ['skill_leyline_turret', 'skill_overload_nova', 'skill_leyline_converge', 'skill_ether_bolt']
                      : ['skill_astral_meteor', 'skill_ether_shatter', 'skill_leyline_converge', 'skill_ether_bolt']
          );
          const pick =
            skills.find((sid) => {
              if (sid === 'skill_leyline_turret' && c.activeConstruct) return false;
              if (sid === 'skill_ancient_bramble' && c.activeDomain) return false;
              if (sid === 'skill_ironwall_charge' && c.player.shield < 20) return false;
              if ((sid === 'skill_shield_breaker' || sid === 'skill_gap_snipe' || sid === 'skill_leyline_converge') && c.enemy.armorStacks <= 0 && c.nextEnemyIntent?.type !== 'CHARGE') {
                return false;
              }
              return true;
            }) ?? skills[skills.length - 1]!;
          try {
            const step = resolveCombatTurn(c, { type: 'USE_SKILL', skillId: pick }, rng);
            c = step.state;
            rng = step.rng;
            continue;
          } catch {
            action = { type: 'USE_SKILL' as const, skillId: skills[skills.length - 1]! };
          }
        }
        const step = resolveCombatTurn(c, action, rng);
        c = step.state;
        rng = step.rng;
      }
      expect(c.status).toBe('VICTORY');
    }
  });

  it('【复检修复】荒野奇遇负铜币选项严格校验余额、天平特使真实生效且守住防套利底线、简报品类数动态对齐', () => {
    // 1. 0 铜币不可在流浪行商处白嫖赤铁粗矿
    const brokeState: GameState = {
      ...createNewGameState({ playerName: '穷游侠', classId: 'class_ranger', seed: 'wild-copper-guard' }),
      player: {
        ...createNewGameState({ playerName: '穷游侠', classId: 'class_ranger', seed: 'wild-copper-guard' }).player,
        copper: 0,
      },
      pendingWildEvent: {
        eventId: 'evt_wandering_peddler',
        nodeId: 'moss_camp',
        triggeredDay: 1,
      },
    };
    const denied = resolveWildEventChoice(brokeState, 'evt_peddler_trade');
    expect(denied.ok).toBe(false);
    expect(denied.reason).toContain('铜币不足');
    expect(denied.state.player.inventory.materials['mat_raw_red_iron'] ?? 0).toBe(0);
    expect(denied.state.pendingWildEvent?.eventId).toBe('evt_wandering_peddler');

    // 铜币充足时正常扣除 20 铜并交付 2 份赤铁粗矿
    const richWild: GameState = {
      ...brokeState,
      player: { ...brokeState.player, copper: 25 },
    };
    const paid = resolveWildEventChoice(richWild, 'evt_peddler_trade');
    expect(paid.ok).toBe(true);
    expect(paid.state.player.copper).toBe(5);
    expect(paid.state.player.inventory.materials['mat_raw_red_iron']).toBe(2);

    // 2. 金色天平商联白银「天平特使」：买入 -10%、卖出 +10% 真实生效，盲盒不打折，且极端市价下仍零套利
    const baseShop = createNewGameState({ playerName: '商联特使', classId: 'class_squire', seed: 'golden-scales-perk' });
    expect(getGoldenScalesTradePerks(baseShop).active).toBe(false);

    const silverMerchant: GameState = {
      ...baseShop,
      reputation: {
        ...baseShop.reputation,
        faction_golden_scales: 300,
      },
      player: {
        ...baseShop.player,
        copper: 3000,
        inventory: {
          ...baseShop.player.inventory,
          materials: {
            ...baseShop.player.inventory.materials,
            mat_grey_jackal_fang: 2,
            mat_refined_iron_ingot: 1,
          },
          consumables: {
            ...baseShop.player.inventory.consumables,
            cons_hemostatic_salve: 1,
          },
        },
      },
    };
    expect(getGoldenScalesTradePerks(silverMerchant).active).toBe(true);

    // 买入精炼铁锭：基准 75 -> 9 折 68 铜
    const buyIngot = buyMaterialFromShop(silverMerchant, 'mat_refined_iron_ingot', 1);
    expect(buyIngot.ok).toBe(true);
    expect(buyIngot.meta?.unitPrice).toBe(68);

    // 买入止血草膏：基准 30 -> 9 折 27 铜；卖出基准 15 -> +10% 为 16 铜
    const buySalve = buyConsumableFromShop(silverMerchant, 'cons_hemostatic_salve', 1);
    expect(buySalve.ok).toBe(true);
    expect(buySalve.meta?.unitPrice).toBe(27);
    const sellSalve = sellConsumableToShop(silverMerchant, 'cons_hemostatic_salve', 1);
    expect(sellSalve.ok).toBe(true);
    expect(sellSalve.meta?.unitPrice).toBe(16);

    // 卖出普通材料灰豺利齿：基准 22 -> 收购 11 -> +10% 为 12 铜
    const sellFang = sellMaterialToShop(silverMerchant, 'mat_grey_jackal_fang', 1);
    expect(sellFang.ok).toBe(true);
    expect(sellFang.meta?.unitPrice).toBe(12);

    // 精选装备享受 9 折，盲盒维持原价防套利
    const firstOffer = silverMerchant.market.dailyEquipmentOffers?.[0];
    expect(firstOffer).toBeDefined();
    const buyOffer = buyFeaturedEquipmentFromShop(silverMerchant, firstOffer!.offerId);
    expect(buyOffer.ok).toBe(true);
    expect(buyOffer.meta?.unitPrice).toBe(Math.round(firstOffer!.price * 0.9));

    const buyBox = buyMysteryEquipmentBox(silverMerchant);
    expect(buyBox.ok).toBe(true);
    expect(buyBox.meta?.unitPrice).toBe(getMysteryBoxPriceForTier(1));

    // 极端市价（原料 0.65x + 9 折，成品 2.10x + +10% 收购）下精炼铁锭受防套利上限约束，绝无配方套利
    const smeltRecipe = RECIPES_DATA.find((r) => r.id === 'recipe_smelt_refined_iron_ingot')!;
    const minRawBuy = getPlayerMaterialTradePrices(silverMerchant, 'mat_raw_red_iron', {
      materialMultipliers: { mat_raw_red_iron: MARKET_RULES_DATA.priceMultiplierMin },
    }).buyPrice;
    const maxIngotSell = getPlayerMaterialTradePrices(silverMerchant, 'mat_refined_iron_ingot', {
      materialMultipliers: { mat_refined_iron_ingot: MARKET_RULES_DATA.priceMultiplierMax },
    }).sellPrice;
    expect(minRawBuy * 3 + smeltRecipe.craftFee).toBeGreaterThan(maxIngotSell);

    // 3. 每日生态简报品类数量动态与 MATERIALS_DATA 一致
    const briefings = generateDailyEcologyBriefings(baseShop);
    const marketBrief = briefings.find((b) => b.id.endsWith('_market'));
    expect(marketBrief?.text).toContain(`${MATERIALS_DATA.length} 类材料`);

    // 4. 调试准备函数对古代锻炉残片保持幂等（连点 20 次仅持有 1 份，无法刷钱）
    let dbg = baseShop;
    for (let i = 0; i < 20; i += 1) {
      dbg = debugPreparePromotionExam(dbg).state;
    }
    expect(dbg.player.inventory.materials['mat_ancient_forge_shard']).toBe(1);

    // 5. 酒馆整休费用辅助函数准确反映基础 15 铜与晨星圣堂白银 8 折 12 铜
    expect(getTavernRestCost(baseShop)).toBe(15);
    const dawnSilver: GameState = {
      ...baseShop,
      reputation: { ...baseShop.reputation, faction_astral_dawn: 300 },
    };
    expect(getTavernRestCost(dawnSilver)).toBe(12);
  });

  it('赤铁矿谷封路可自动解锁紧急疏通委托、奇遇宝箱超限有明确日志与补偿、且终局/二转本地模板不再串戏', async () => {
    const {
      acceptQuest,
      completeQuest,
      debugSimulatePredatorSurge,
      advanceWorldDay,
      renderTemplateWithRng,
      createRngState,
    } = await import('../src/engine/index.ts');

    // 1. 赤铁矿谷掠食者激增封路 -> 次日自动解锁 quest_clear_gorge_road 并可完成疏通
    let state = createNewGameState({
      playerName: '矿谷开拓者',
      classId: 'class_ranger',
      seed: 'audit-gorge-road-clearance',
    });
    state = debugSimulatePredatorSurge(state, 'region_red_iron_gorge').state;
    const nextDay = advanceWorldDay(state);
    expect(nextDay.ok).toBe(true);
    state = nextDay.state;
    expect(state.world.edgeStatuses['edge_greythorn_gorge_entrance']).toBe('BLOCKED');
    expect(state.quests['quest_clear_gorge_road']?.status).toBe('AVAILABLE');

    const acc = acceptQuest(state, 'quest_clear_gorge_road');
    expect(acc.ok).toBe(true);
    state = {
      ...acc.state,
      quests: {
        ...acc.state.quests,
        quest_clear_gorge_road: {
          ...acc.state.quests['quest_clear_gorge_road']!,
          status: 'READY',
          killProgress: { mon_red_claw_lizard: 4 },
        },
      },
    };
    const comp = completeQuest(state, 'quest_clear_gorge_road');
    expect(comp.ok).toBe(true);
    expect(comp.state.world.edgeStatuses['edge_greythorn_gorge_entrance']).toBe('OPEN');

    // 2. 奇遇宝箱达到每日上限（1/1）后不再静默吞奖励，而是给少量锻尘与铜币并写入明确日志
    const beforeDust = state.player.forgeDust;
    const beforeCopper = state.player.copper;
    const cappedState: GameState = {
      ...state,
      world: {
        ...state.world,
        currentNodeId: 'moss_camp',
        dailyWildChestClaimedCount: 1,
      },
      pendingWildEvent: {
        eventId: 'evt_abandoned_campfire',
        nodeId: 'moss_camp',
        triggeredDay: state.world.day,
      },
    };
    const chestRes = resolveWildEventChoice(cappedState, 'evt_campfire_search');
    expect(chestRes.ok).toBe(true);
    expect(chestRes.state.player.forgeDust).toBe(beforeDust + 4);
    expect(chestRes.state.player.copper).toBe(beforeCopper + 28 + 15);
    expect(chestRes.events.some((e) => e.message.includes('今日奇遇装备宝箱已达上限'))).toBe(true);

    // 3. boss_victory 与 class_promotion 模板不再硬编码崩塌竖井/四层岩甲/铁壁重甲
    let rng = createRngState('template-neutral-check');
    for (let i = 0; i < 15; i += 1) {
      const bv = renderTemplateWithRng(
        'boss_victory',
        {
          monsterName: '霜星古殿守卫',
          playerName: '芙蕾雅',
          regionName: '霜星裂谷',
          expGained: 420,
          copperGained: 260,
          lootSummary: '守卫者星盘×1',
          bountifulDays: 14,
        },
        rng,
      );
      rng = bv.rng;
      expect(bv.text).not.toContain('崩塌竖井');
      expect(bv.text).not.toContain('四层赤铁岩甲');
      expect(bv.text).not.toContain('矿谷');
      expect(bv.text).not.toContain('{');

      const cp = renderTemplateWithRng(
        'class_promotion',
        {
          playerName: '芙蕾雅',
          previousClassName: '林地游侠',
          newClassName: '狙翎',
          requiredMaterialName: '古代锻炉残片',
          passiveName: '星瞳穿心',
          signatureSkillName: '猎影穿甲',
          day: 5,
        },
        rng,
      );
      rng = cp.rng;
      expect(cp.text).not.toContain('铁壁');
      expect(cp.text).not.toContain('重甲共鸣');
      expect(cp.text).not.toContain('护盾可化作破阵真伤');
      expect(cp.text).not.toContain('{');
    }
  });
});
