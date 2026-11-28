import { describe, expect, it } from 'vitest';
import {
  acceptQuest,
  advanceWorldDays,
  applyExpAndLevelUp,
  buildFactionStandingView,
  canExecuteAction,
  completeQuest,
  computePlayerStats,
  craftRecipe,
  createCombatState,
  createNewGameState,
  createRngState,
  debugPreparePromotionExam,
  debugStartBossEncounter,
  dismissFinishedCombat,
  dispatchCombatAction,
  ECOLOGY_LORD_BOUNTIFUL_DAYS,
  equipItem,
  evaluatePromotionEligibility,
  exploreEncounter,
  gatherAtCurrentNode,
  getEquippedIdList,
  listenTavernGossip,
  promotePlayerClass,
  renderFacilityNpcGreeting,
  renderTavernGossipPreview,
  renderTemplateWithRng,
  resolveCombatTurn,
  travelShortestPathToTown,
  travelToNode,
  type CombatAction,
  type GameState,
} from '../src/engine/index.ts';

function chooseTacticalSquireAction(state: GameState): CombatAction {
  const combat = state.activeCombat!;
  const { player, enemy, nextEnemyIntent } = combat;

  if (player.hp <= Math.round(player.maxHp * 0.4) && (player.consumables['cons_hemostatic_salve'] ?? 0) > 0) {
    return { type: 'USE_CONSUMABLE', consumableId: 'cons_hemostatic_salve' };
  }
  if (player.ether < 4 && (player.consumables['cons_starmoss_vial'] ?? 0) > 0) {
    return { type: 'USE_CONSUMABLE', consumableId: 'cons_starmoss_vial' };
  }
  // 敌方即将释放蓄力重拍且当前还有护甲时，若破盾重击可直接击碎护甲则优先破防打断，否则开迎击架势减伤反打
  if (nextEnemyIntent?.type === 'HEAVY_ATTACK') {
    if (enemy.armorStacks > 0 && enemy.armorStacks <= 3 && player.ether >= 4) {
      return { type: 'USE_SKILL', skillId: 'skill_shield_breaker' };
    }
    if (player.ether >= 3) {
      return { type: 'USE_SKILL', skillId: 'skill_counter_stance' };
    }
  }
  if (enemy.armorStacks > 0 && player.ether >= 4) {
    return { type: 'USE_SKILL', skillId: 'skill_shield_breaker' };
  }
  if (enemy.brokenTurns > 0 && player.ether >= 4) {
    return { type: 'USE_SKILL', skillId: 'skill_shield_breaker' };
  }
  return { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' };
}

describe('M5 终局 Boss 战、14 日丰饶期、声望阶梯、重装破阵骑士二转与本地模板闭环', () => {
  it('端到端全闭环：Lv.1 开局 → 升级与青铜声望晋升 → 锻造「铁熊重甲」→ 击败「铁甲岩熊」触发 14 日丰饶期 → 二转「重装破阵骑士」→ 实测「震荡还击」与「铁壁突进」', () => {
    // =========================================================================
    // 1. Lv.1 见习剑士开局
    // =========================================================================
    let state = createNewGameState({
      playerName: '罗兰',
      classId: 'class_squire',
      seed: 'm5-full-progression-e2e',
    });
    expect(state.player.level).toBe(1);
    expect(state.player.classId).toBe('class_squire');
    expect(state.player.promotedFromClassId).toBeNull();

    // 初期未满足任何二转条件，必须被严格拦截
    const earlyPromo = promotePlayerClass(state, 'class_vanguard_knight');
    expect(earlyPromo.ok).toBe(false);
    expect(earlyPromo.state.player.classId).toBe('class_squire');

    // =========================================================================
    // 2. 积累经验升至 Lv.5，并在星环公会反复交付委托达成「青铜」声望（>= 100）
    // =========================================================================
    const leveled = applyExpAndLevelUp(state.player, 720);
    expect(leveled.leveledUp).toBe(true);
    expect(leveled.newLevel).toBe(5);
    state = { ...state, player: leveled.player };

    // 交付 3 次「青苔林道：豺狼清剿」（每次 +40 声望 -> 120 >= 100 青铜门槛）
    let rankedUpToBronze = false;
    for (let i = 0; i < 3; i += 1) {
      state = {
        ...state,
        player: {
          ...state.player,
          inventory: {
            ...state.player.inventory,
            materials: {
              ...state.player.inventory.materials,
              mat_grey_jackal_fang: 3,
            },
          },
        },
      };
      const acc = acceptQuest(state, 'quest_moss_jackal_cull');
      expect(acc.ok).toBe(true);
      // 验证接取委托已走本地模板渲染（无未替换占位符）
      expect(acc.events[0].message).not.toContain('{');
      state = acc.state;

      const comp = completeQuest(state, 'quest_moss_jackal_cull');
      expect(comp.ok).toBe(true);
      expect(comp.events[0].message).not.toContain('{');
      if (comp.events.some((e) => e.type === 'FACTION_RANK_UP')) {
        rankedUpToBronze = true;
      }
      state = comp.state;
    }

    expect(rankedUpToBronze).toBe(true);
    const astralStanding = buildFactionStandingView(state, 'faction_astral_ring');
    expect(astralStanding.points).toBe(120);
    expect(astralStanding.currentRank.rank).toBe('BRONZE');
    expect(astralStanding.currentRank.label).toBe('青铜');
    expect(astralStanding.currentRank.title).toBe('边疆巡查员');
    expect(astralStanding.perks.find((p) => p.requiredRank === 'BRONZE')?.unlocked).toBe(true);
    expect(astralStanding.perks.find((p) => p.requiredRank === 'SILVER')?.unlocked).toBe(false);

    // =========================================================================
    // 3. 在霍尔格铁匠铺锻造「赤铁长剑」与「铁熊重甲」并穿戴（验证铁匠模板渲染）
    // =========================================================================
    state = {
      ...state,
      player: {
        ...state.player,
        copper: 600,
        inventory: {
          ...state.player.inventory,
          materials: {
            ...state.player.inventory.materials,
            mat_refined_iron_ingot: 5,
            mat_raw_red_iron: 2,
            mat_grey_jackal_fang: 2,
            mat_hard_rock_bear_hide: 2,
            mat_pure_star_iron_sand: 1,
            mat_rock_bear_crystal_core: 1,
          },
          consumables: {
            cons_hemostatic_salve: 5,
            cons_starmoss_vial: 5,
          },
        },
      },
    };

    const swordCraft = craftRecipe(state, 'recipe_red_iron_longsword');
    expect(swordCraft.ok).toBe(true);
    expect(swordCraft.events[0].message).toContain('赤铁长剑');
    expect(swordCraft.events[0].message).not.toContain('{');
    state = equipItem(swordCraft.state, 'equip_red_iron_longsword').state;

    const bearArmorCraft = craftRecipe(state, 'recipe_iron_bear_heavy_armor');
    expect(bearArmorCraft.ok).toBe(true);
    expect(bearArmorCraft.events[0].message).toContain('铁熊重甲');
    expect(bearArmorCraft.events[0].message).not.toContain('{');
    state = equipItem(bearArmorCraft.state, 'equip_iron_bear_heavy_armor').state;

    expect(state.player.equipped.WEAPON).toBe('equip_red_iron_longsword');
    expect(state.player.equipped.ARMOR).toBe('equip_iron_bear_heavy_armor');

    // 将生命与星素补满准备进矿谷深层
    const preBossStats = computePlayerStats(
      state.player.classId,
      state.player.level,
      getEquippedIdList(state.player.equipped),
    );
    state = {
      ...state,
      player: { ...state.player, hp: preBossStats.maxHp, ether: preBossStats.maxEther },
    };

    // =========================================================================
    // 4. 深入赤铁矿谷至崩塌竖井（gorge_shaft），挑战并击败区域领主「铁甲岩熊」
    // =========================================================================
    state = travelToNode(state, 'gorge_entrance').state;
    state = travelToNode(state, 'gorge_vent').state;
    const enterShaft = travelToNode(state, 'gorge_shaft');
    expect(enterShaft.ok).toBe(true);
    state = enterShaft.state;
    expect(state.world.currentNodeId).toBe('gorge_shaft');

    const bossEncounter = exploreEncounter(state);
    expect(bossEncounter.ok).toBe(true);
    expect(bossEncounter.meta?.monsterId).toBe('mon_ironclad_bear');
    state = bossEncounter.state;
    expect(state.activeCombat?.enemy.armorStacks).toBe(4);

    let sawChargeOrSlam = false;
    let sawArmorBroken = false;
    let sawBossDefeatedEvent = false;
    let turns = 0;

    while (state.activeCombat?.status === 'ONGOING' && turns < 30) {
      turns += 1;
      if (
        state.activeCombat.nextEnemyIntent?.type === 'CHARGE' ||
        state.activeCombat.nextEnemyIntent?.type === 'HEAVY_ATTACK'
      ) {
        sawChargeOrSlam = true;
      }
      const action = chooseTacticalSquireAction(state);
      const step = dispatchCombatAction(state, action);
      expect(step.ok).toBe(true);
      if (step.events.some((e) => e.type === 'ARMOR_BROKEN')) {
        sawArmorBroken = true;
      }
      if (step.events.some((e) => e.type === 'BOSS_DEFEATED')) {
        sawBossDefeatedEvent = true;
      }
      state = step.state;
    }

    expect(state.activeCombat?.status).toBe('VICTORY');
    expect(sawChargeOrSlam).toBe(true);
    expect(sawArmorBroken).toBe(true);
    expect(sawBossDefeatedEvent).toBe(true);
    expect(state.codex['mon_ironclad_bear']?.kills).toBe(1);
    expect(state.narrative.latestVictoryNarrative).toContain('铁甲岩熊');
    expect(state.narrative.latestVictoryNarrative).not.toContain('{');

    // 验证掉落：Slot A 必掉坚硬岩熊皮×2
    expect(
      state.lastCombatLoot?.drops.some(
        (d) => d.slot === 'A' && d.materialId === 'mat_hard_rock_bear_hide' && d.qty === 2,
      ),
    ).toBe(true);

    // 验证赤铁矿谷立刻进入长达 14 个游戏日的丰饶期，且立即体现在《每日生态简报》中
    expect(state.ecology['region_red_iron_gorge'].bountifulDaysLeft).toBe(
      ECOLOGY_LORD_BOUNTIFUL_DAYS,
    );
    expect(state.ecology['region_red_iron_gorge'].activeEvent?.type).toBe('BOUNTIFUL_HARVEST');
    expect(
      state.dailyBriefings.some(
        (b) => b.regionId === 'region_red_iron_gorge' && b.severity === 'BOUNTY',
      ),
    ).toBe(true);

    // 确认退出战斗
    state = dismissFinishedCombat(state).state;

    // 在赤铁矿谷采集验证丰饶期 +25% 标记生效
    const gatherInBountiful = gatherAtCurrentNode(state);
    expect(gatherInBountiful.ok).toBe(true);
    expect(gatherInBountiful.meta?.bountifulActive).toBe(true);
    state = gatherInBountiful.state;

    // 校验 14 日倒计时推进后丰饶期精确结束、领主重生（在分支副本上检验，不干扰主线二转状态）
    const after13Days = advanceWorldDays(state, 13).state;
    expect(after13Days.ecology['region_red_iron_gorge'].bountifulDaysLeft).toBe(1);
    const after14Days = advanceWorldDays(state, 14).state;
    expect(after14Days.ecology['region_red_iron_gorge'].bountifulDaysLeft).toBe(0);
    expect(after14Days.ecology['region_red_iron_gorge'].density.lord).toBe(100);

    // =========================================================================
    // 5. 返回灰棘堡，在星环公会完成「见习剑士 → 重装破阵骑士」二转考核
    // =========================================================================
    state = travelShortestPathToTown(state).state;
    expect(state.world.currentNodeId).toBe('town_greythorn');

    // 确保拥有 1 块「古代锻炉残片」（若首杀未随到 30% Slot C，模拟从竖井/保底获取 1 块）
    const shardsBefore = state.player.inventory.materials['mat_ancient_forge_shard'] ?? 0;
    if (shardsBefore < 1) {
      state = {
        ...state,
        player: {
          ...state.player,
          inventory: {
            ...state.player.inventory,
            materials: {
              ...state.player.inventory.materials,
              mat_ancient_forge_shard: 1,
            },
          },
        },
      };
    }
    const shardsBeforePromo = state.player.inventory.materials['mat_ancient_forge_shard'] ?? 0;

    const evalBefore = evaluatePromotionEligibility(state, 'class_vanguard_knight');
    expect(evalBefore.ok).toBe(true);
    expect(evalBefore.checks.every((c) => c.satisfied)).toBe(true);

    const statsBeforePromo = computePlayerStats(
      state.player.classId,
      state.player.level,
      getEquippedIdList(state.player.equipped),
    );

    const promoRes = promotePlayerClass(state, 'class_vanguard_knight');
    expect(promoRes.ok).toBe(true);
    expect(promoRes.events.some((e) => e.type === 'CLASS_PROMOTED')).toBe(true);
    expect(promoRes.meta?.newClassId).toBe('class_vanguard_knight');
    expect(promoRes.meta?.narrativeText).toContain('重装破阵骑士');
    expect(promoRes.meta?.narrativeText).not.toContain('{');
    state = promoRes.state;

    // 校验职业切换、信物扣除、属性跃迁与被动/主动技解锁
    expect(state.player.classId).toBe('class_vanguard_knight');
    expect(state.player.promotedFromClassId).toBe('class_squire');
    expect(state.player.promotedOnDay).toBe(state.world.day);
    expect(state.player.inventory.materials['mat_ancient_forge_shard'] ?? 0).toBe(
      shardsBeforePromo - 1,
    );

    const statsAfterPromo = computePlayerStats(
      state.player.classId,
      state.player.level,
      getEquippedIdList(state.player.equipped),
    );
    expect(statsAfterPromo.maxHp).toBe(statsBeforePromo.maxHp + 75);
    expect(statsAfterPromo.maxEther).toBe(statsBeforePromo.maxEther + 6);
    expect(statsAfterPromo.atk).toBe(statsBeforePromo.atk + 8);
    expect(statsAfterPromo.def).toBe(statsBeforePromo.def + 14);
    expect(statsAfterPromo.spd).toBe(statsBeforePromo.spd + 1);
    expect(statsAfterPromo.passives.some((p) => p.id === 'passive_concussive_counter')).toBe(true);
    expect(statsAfterPromo.passives.some((p) => p.id === 'passive_iron_resolve')).toBe(true);

    // 重复二转必须被拦截
    const duplicatePromo = promotePlayerClass(state, 'class_vanguard_knight');
    expect(duplicatePromo.ok).toBe(false);

    // =========================================================================
    // 6. 进战斗实测二转核心机制：
    //    (a) 被动「震荡还击」：触发 [反击] 自动施加 1 层 [破甲] 并凝聚铁壁护盾
    //    (b) 主动技「铁壁突进」：消耗自身全部护盾值造成等量真实破甲伤害 + 削甲
    // =========================================================================
    let vkCombat = createCombatState({
      classId: state.player.classId,
      level: state.player.level,
      monsterId: 'mon_ironclad_bear',
      equippedIds: getEquippedIdList(state.player.equipped),
    });
    expect(vkCombat.player.shield).toBeGreaterThan(0);
    expect(vkCombat.enemy.armorStacks).toBe(4);

    let combatRng = createRngState('vanguard-knight-mechanics-test');

    // Turn 1：开启「迎击架势」[反击]，岩熊施放物理「铁掌横拍」触发反击 -> 震荡还击自动削减 1 层岩甲（4 -> 3）并凝聚铁壁护盾
    const turn1 = resolveCombatTurn(
      vkCombat,
      { type: 'USE_SKILL', skillId: 'skill_counter_stance' },
      combatRng,
    );
    vkCombat = turn1.state;
    combatRng = turn1.rng;

    expect(turn1.events.some((e) => e.type === 'COUNTER_TRIGGERED')).toBe(true);
    const counterBreakEv = turn1.events.find((e) => e.type === 'ARMOR_REDUCED');
    expect(counterBreakEv).toBeDefined();
    expect(counterBreakEv?.payload['reduced']).toBe(1);
    expect(vkCombat.enemy.armorStacks).toBe(3);

    const shieldGainEv = turn1.events.find(
      (e) => e.type === 'SHIELD_GAINED' && e.payload['source'] === 'passive_concussive_counter',
    );
    expect(shieldGainEv).toBeDefined();
    expect(vkCombat.player.shield).toBeGreaterThan(0);

    // Turn 2：发动「铁壁突进」消耗自身全部护盾，对铁甲岩熊造成等量真实破甲伤害，并直接击碎剩余 3 层岩甲（技能 2 层 + 赤铁长剑 +1 层）触发破防打断蓄力！
    const shieldBeforeCharge = vkCombat.player.shield;
    const bearHpBeforeCharge = vkCombat.enemy.hp;

    const turn2 = resolveCombatTurn(
      vkCombat,
      { type: 'USE_SKILL', skillId: 'skill_ironwall_charge' },
      combatRng,
    );
    vkCombat = turn2.state;
    combatRng = turn2.rng;

    const chargeDamageEv = turn2.events.find(
      (e) =>
        e.type === 'DAMAGE_DEALT' &&
        e.actor === 'PLAYER' &&
        e.payload['skillId'] === 'skill_ironwall_charge',
    );
    expect(chargeDamageEv).toBeDefined();
    expect(chargeDamageEv?.payload['damageType']).toBe('TRUE');
    expect(chargeDamageEv?.payload['consumedShield']).toBe(shieldBeforeCharge);
    expect(chargeDamageEv?.payload['damage']).toBe(shieldBeforeCharge);
    expect(vkCombat.player.shield).toBe(0);
    expect(vkCombat.enemy.hp).toBe(bearHpBeforeCharge - shieldBeforeCharge);
    expect(vkCombat.enemy.armorStacks).toBe(0);
    expect(turn2.events.some((e) => e.type === 'ARMOR_BROKEN')).toBe(true);
    expect(turn2.events.some((e) => e.type === 'ENEMY_CHARGE_INTERRUPTED')).toBe(true);

    // 护盾归零后再次尝试「铁壁突进」应被合法性校验拦截
    const zeroShieldCheck = canExecuteAction(vkCombat, {
      type: 'USE_SKILL',
      skillId: 'skill_ironwall_charge',
    });
    expect(zeroShieldCheck.ok).toBe(false);
  });

  it('本地文案模板渲染器：确定性 RNG 抽取、变量插值准确且连续抽取绝不重复单调', () => {
    let rng = createRngState('template-non-repeat-seed');
    let lastIndex: number | undefined;
    const seenIndices = new Set<number>();

    for (let i = 0; i < 12; i += 1) {
      const res = renderTemplateWithRng(
        'tavern_gossip',
        {
          regionName: '赤铁矿谷',
          hotMaterialName: '纯净星铁砂',
          hotMaterialPrice: 280,
        },
        rng,
        { lastIndex },
      );
      expect(res.text.length).toBeGreaterThan(10);
      expect(res.text).not.toContain('{');
      if (lastIndex !== undefined) {
        expect(res.templateIndex).not.toBe(lastIndex);
      }
      lastIndex = res.templateIndex;
      seenIndices.add(res.templateIndex);
      rng = res.rng;
    }

    expect(seenIndices.size).toBeGreaterThanOrEqual(3);

    // 验证酒馆闲聊纯函数动作连续触发不重复并落入冒险日志
    let state = createNewGameState({
      playerName: '酒馆旅人',
      classId: 'class_ranger',
      seed: 'tavern-gossip-e2e',
    });
    const g1 = listenTavernGossip(state);
    expect(g1.ok).toBe(true);
    expect(g1.meta?.text).not.toContain('{');
    const g2 = listenTavernGossip(g1.state);
    expect(g2.ok).toBe(true);
    expect(g2.meta?.templateIndex).not.toBe(g1.meta?.templateIndex);
    expect(g2.state.narrative.latestTavernGossip).toBe(g2.meta?.text);
  });

  it('M5 制作人快捷调试验收指令：一键达标二转前置 & 快捷开启铁甲岩熊 Boss 战', () => {
    let state = createNewGameState({
      playerName: '验收制作人',
      classId: 'class_squire',
      seed: 'm5-debug-shortcut',
    });

    const prep = debugPreparePromotionExam(state);
    expect(prep.ok).toBe(true);
    state = prep.state;
    expect(state.player.level).toBe(5);
    expect(state.reputation['faction_astral_ring']).toBeGreaterThanOrEqual(100);
    expect(state.player.inventory.materials['mat_ancient_forge_shard']).toBeGreaterThanOrEqual(1);

    const bossStart = debugStartBossEncounter(state);
    expect(bossStart.ok).toBe(true);
    expect(bossStart.state.world.currentNodeId).toBe('gorge_shaft');
    expect(bossStart.state.activeCombat?.enemy.monsterId).toBe('mon_ironclad_bear');
    expect(bossStart.state.activeCombat?.enemy.armorStacks).toBe(4);
  });

  it('酒馆本地传闻按世界状态过滤：全线畅通不随封路抱怨，赤铁矿谷 14 日丰饶期改随丰饶专属传闻', () => {
    // 1. 全线商路畅通（且未进入丰饶期）：连续打听 30 次绝不随出「商路再不疏通」
    let openState = createNewGameState({
      playerName: '商路旅人',
      classId: 'class_squire',
      seed: 'gossip-open-roads-filter',
    });
    for (let i = 0; i < 30; i += 1) {
      const res = listenTavernGossip(openState);
      expect(res.ok).toBe(true);
      expect(res.meta?.text).not.toContain('商路再不疏通');
      expect(res.meta?.text).not.toContain('{');
      openState = res.state;
    }

    // 2. 存在商路封锁（未进入丰饶期）时，允许随出「商路再不疏通」文案
    const firstEdgeId = Object.keys(openState.world.edgeStatuses)[0]!;
    let blockedState: GameState = {
      ...openState,
      world: {
        ...openState.world,
        edgeStatuses: {
          ...openState.world.edgeStatuses,
          [firstEdgeId]: 'BLOCKED',
        },
      },
    };
    let sawBlockadeGossip = false;
    for (let i = 0; i < 40; i += 1) {
      const res = listenTavernGossip(blockedState);
      expect(res.ok).toBe(true);
      if (res.meta?.text.includes('商路再不疏通')) {
        sawBlockadeGossip = true;
      }
      blockedState = res.state;
    }
    expect(sawBlockadeGossip).toBe(true);

    // 3. 赤铁矿谷处于 14 日丰饶期（铁甲岩熊已击败）：不再随出「铁甲岩熊又翻身了」与封路抱怨，改随丰饶期专属传闻
    let bountifulState: GameState = {
      ...openState,
      ecology: {
        ...openState.ecology,
        region_red_iron_gorge: {
          ...openState.ecology['region_red_iron_gorge'],
          density: {
            ...openState.ecology['region_red_iron_gorge'].density,
            lord: 0,
          },
          bountifulDaysLeft: ECOLOGY_LORD_BOUNTIFUL_DAYS,
        },
      },
      narrative: {
        ...openState.narrative,
        latestTavernGossip:
          '独眼老板指了指北门方向：「赤铁矿谷的崩塌竖井里那头铁甲岩熊又翻身了，昨天连霍尔格的铁砧都跟着震了一下。」',
      },
    };

    // 即使缓存了旧传闻，展示预览也应自动切换为丰饶期专属传闻
    const preview = renderTavernGossipPreview(bountifulState, {
      regionName: '赤铁矿谷',
      hotMaterialName: '精炼铁锭',
      hotMaterialPrice: 75,
      playerName: bountifulState.player.name,
    });
    expect(preview).not.toContain('铁甲岩熊又翻身了');
    expect(preview).not.toContain('商路再不疏通');
    expect(preview).toContain('丰饶');
    expect(preview).not.toContain('{');

    for (let i = 0; i < 30; i += 1) {
      const res = listenTavernGossip(bountifulState);
      expect(res.ok).toBe(true);
      expect(res.meta?.text).not.toContain('铁甲岩熊又翻身了');
      expect(res.meta?.text).not.toContain('商路再不疏通');
      expect(res.meta?.text).toContain('丰饶');
      expect(res.meta?.text).not.toContain('{');
      bountifulState = res.state;
    }
  });

  it('灰棘堡星环公会问候语按游戏时段动态切换（清晨/午后/傍晚/深夜），半夜 00:00 不再显示「早安」', () => {
    const morning = renderFacilityNpcGreeting('guild', '亚伦', 2, 8);
    const afternoon = renderFacilityNpcGreeting('guild', '亚伦', 2, 14);
    const evening = renderFacilityNpcGreeting('guild', '亚伦', 2, 19);
    const midnight = renderFacilityNpcGreeting('guild', '亚伦', 2, 0);
    const lateNight = renderFacilityNpcGreeting('guild', '亚伦', 3, 23);

    expect(morning).toContain('早安');
    expect(morning).toContain('亚伦');

    expect(afternoon).toContain('午安');
    expect(afternoon).not.toContain('早安');

    expect(evening).toContain('傍晚好');
    expect(evening).not.toContain('早安');

    expect(midnight).toContain('夜深了');
    expect(midnight).not.toContain('早安');
    expect(lateNight).toContain('夜深了');
    expect(lateNight).not.toContain('早安');
  });
});
