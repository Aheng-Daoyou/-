import { describe, expect, it, vi } from 'vitest';
import * as random from '../src/engine/rng.ts';
import {
  addEquipmentInstancesToPlayer,
  advanceWorldDay,
  batchSalvageEquipmentByRarity,
  buyFeaturedEquipmentFromShop,
  buyMysteryEquipmentBox,
  CLASSES_DATA,
  computeEquipmentInstanceStats,
  computePlayerStats,
  craftRecipe,
  createCombatState,
  createFixedEquipmentInstance,
  createNewGameState,
  createRngState,
  CURRENT_SCHEMA_VERSION,
  EQUIPMENT_DATA,
  equipItem,
  exploreEncounter,
  getBlacksmithCraftBonusChance,
  getDropPoolTemplatesForTier,
  getEquipmentById,
  getEquipmentSellPrice,
  getEquippedInstanceList,
  getMonsterById,
  getMysteryBoxPriceForTier,
  getPlayerStamina,
  getRarityConfig,
  makeEquipmentInstanceId,
  MAX_DAILY_WILD_CHESTS,
  RARITY_RULES_DATA,
  resolveCombatTurn,
  resolveUnlockedEquipmentTier,
  resolveWildEventChoice,
  rollCraftRarity,
  rollEquipmentInstance,
  rollMonsterEquipmentDrop,
  salvageEquipmentInstance,
  scaleStatByRarity,
  sellEquipmentToShop,
  toggleEquipmentLock,
  unequipSlot,
  type EquipmentInstance,
} from '../src/engine/index.ts';
import { migrateAndValidateGameState } from '../src/state/saveManager.ts';

describe('Equipment Phase 1: Instanced Gear, Rarity, Multi-Channel Drops & Salvage', () => {
  it('relaxes all ARMOR and ACCESSORY templates to be usable by all 9 classes', () => {
    const allClassIds = CLASSES_DATA.map((c) => c.id);
    const nonWeapons = EQUIPMENT_DATA.filter((e) => e.slot !== 'WEAPON');
    expect(nonWeapons.length).toBeGreaterThanOrEqual(8);
    for (const eq of nonWeapons) {
      for (const cid of allClassIds) {
        expect(eq.allowedClasses).toContain(cid);
      }
    }
  });

  it('rolls rarity affix counts accurately, scales stats by rarity, and wires rolledModifiers into combat', () => {
    let rng = createRngState('phase1-roll-test');
    const [common, r1] = rollEquipmentInstance(
      { instanceId: 'eq_t1', templateId: 'equip_red_iron_longsword', rarity: 'COMMON', source: 'DROP' },
      rng,
    );
    rng = r1;
    const [rare, r2] = rollEquipmentInstance(
      { instanceId: 'eq_t2', templateId: 'equip_red_iron_longsword', rarity: 'RARE', source: 'DROP' },
      rng,
    );
    rng = r2;
    const [legendary] = rollEquipmentInstance(
      {
        instanceId: 'eq_t3',
        templateId: 'equip_red_iron_longsword',
        rarity: 'LEGENDARY',
        source: 'DROP',
        extraGreaterChance: 1.0,
      },
      rng,
    );

    expect(common.rolledAffixes).toHaveLength(0);
    expect(rare.rolledAffixes).toHaveLength(2);
    expect(legendary.rolledAffixes).toHaveLength(3);
    expect(legendary.rolledAffixes.every((a) => a.isGreater)).toBe(true);

    const commonStats = computeEquipmentInstanceStats(common);
    const legStats = computeEquipmentInstanceStats(legendary);
    expect(legStats.atk).toBeGreaterThan(commonStats.atk);

    // 构造一件携带破甲+1、吸血10%、护盾效能+25%、暴伤+40%的测试实例验证战斗真实生效
    const testWeapon: EquipmentInstance = {
      ...common,
      instanceId: 'eq_combat_hook',
      rarity: 'LEGENDARY',
      rolledAffixes: [
        {
          affixId: 'mod_armor_break_bonus',
          name: '碎甲',
          statKey: 'armorBreakBonus',
          valueType: 'FLAT',
          value: 1,
          isGreater: false,
          description: '[破甲] 技能额外削甲 +1 层',
        },
        {
          affixId: 'mod_lifesteal',
          name: '嗜血',
          statKey: 'lifestealRatio',
          valueType: 'RATIO',
          value: 0.15,
          isGreater: true,
          description: '造成伤害吸血 +15%',
        },
      ],
    };
    const stats = computePlayerStats('class_squire', 3, [testWeapon]);
    expect(stats.rolledModifiers.armorBreakBonus).toBe(1);
    expect(stats.rolledModifiers.lifestealRatio).toBeCloseTo(0.15);

    const combat = createCombatState({
      classId: 'class_squire',
      level: 3,
      monsterId: 'mon_moss_beetle',
      equippedInstances: [testWeapon],
      initialHp: 50,
    });
    // 见习剑士「碎甲重劈」(2层) + 赤铁长剑词缀(+1) + 碎甲词条(+1) => 应直接击碎苔甲甲虫 2 层护甲，并触发吸血回血
    const step = resolveCombatTurn(
      combat,
      { type: 'USE_SKILL', skillId: 'skill_shield_breaker' },
      createRngState('combat-hook-seed'),
    );
    expect(step.state.enemy.armorStacks).toBe(0);
    expect(step.events.some((e) => e.type === 'HEAL_APPLIED' && e.payload.source === 'mod_lifesteal')).toBe(
      true,
    );
  });

  it('wires faction_anvil_hearth fineAffixBonusChance into blacksmith crafting upgrade rolls', () => {
    const baseState = createNewGameState({ playerName: '工匠测试', classId: 'class_squire', seed: 'anvil' });
    expect(getBlacksmithCraftBonusChance(baseState)).toBe(0);

    const silverState = {
      ...baseState,
      reputation: { ...baseState.reputation, faction_anvil_hearth: 350 },
    };
    expect(getBlacksmithCraftBonusChance(silverState)).toBeCloseTo(0.12);

    let rngBase = createRngState('anvil-sim');
    let rngSilver = createRngState('anvil-sim');
    let baseUpgraded = 0;
    let silverUpgraded = 0;
    for (let i = 0; i < 200; i += 1) {
      const [rb, n1] = rollCraftRarity(rngBase, 0);
      rngBase = n1;
      if (rb !== 'COMMON') baseUpgraded += 1;

      const [rs, n2] = rollCraftRarity(rngSilver, 0.12);
      rngSilver = n2;
      if (rs !== 'COMMON') silverUpgraded += 1;
    }
    expect(silverUpgraded).toBeGreaterThan(baseUpgraded);

    // 实际调用 craftRecipe 产出独立装备实例并可按 instanceId 穿戴与卸下
    const readyToCraft = {
      ...silverState,
      player: {
        ...silverState.player,
        copper: 500,
        inventory: {
          ...silverState.player.inventory,
          materials: {
            mat_refined_iron_ingot: 4,
            mat_raw_red_iron: 4,
            mat_grey_jackal_fang: 4,
          },
        },
      },
    };
    const crafted = craftRecipe(readyToCraft, 'recipe_red_iron_longsword');
    expect(crafted.ok).toBe(true);
    expect(crafted.meta?.craftedInstance).toBeDefined();
    const instId = crafted.meta!.craftedInstance!.instanceId;
    expect(crafted.state.player.bagEquipmentInstanceIds).toContain(instId);

    const eqRes = equipItem(crafted.state, instId);
    expect(eqRes.ok).toBe(true);
    expect(eqRes.state.player.equippedInstances.WEAPON).toBe(instId);
    expect(eqRes.state.player.equipped.WEAPON).toBe('equip_red_iron_longsword');

    const unRes = unequipSlot(eqRes.state, 'WEAPON');
    expect(unRes.ok).toBe(true);
    expect(unRes.state.player.equippedInstances.WEAPON).toBeNull();
    expect(unRes.state.player.bagEquipmentInstanceIds).toContain(instId);
  });

  it('drops guaranteed RARE/LEGENDARY gear on LORD kills and drops chest gear on wild event chests', () => {
    const lord = getMonsterById('mon_ironclad_bear');
    let rng = createRngState('lord-drop-seed');
    for (let i = 0; i < 10; i += 1) {
      const [drop, nextRng] = rollMonsterEquipmentDrop(
        lord,
        { playerClassId: 'class_squire', instanceId: `eq_drop_${i}` },
        rng,
      );
      rng = nextRng;
      expect(drop).not.toBeNull();
      expect(['RARE', 'LEGENDARY']).toContain(drop!.rarity);
      expect(drop!.tier).toBe(2);
    }

    // 野外事件宝箱（矿壁古代铁箱）
    const s0 = createNewGameState({ playerName: '寻宝测试', classId: 'class_ranger', seed: 'chest-seed' });
    const withChestEvent = {
      ...s0,
      pendingWildEvent: {
        eventId: 'evt_ancient_iron_chest',
        nodeId: 'gorge_entrance',
        triggeredDay: 1,
      },
    };
    const resolved = resolveWildEventChoice(withChestEvent, 'evt_chest_pry');
    expect(resolved.ok).toBe(true);
    expect(resolved.state.player.bagEquipmentInstanceIds.length).toBe(1);
    const chestInst =
      resolved.state.player.equipmentInstances[resolved.state.player.bagEquipmentInstanceIds[0]!]!;
    expect(chestInst.source).toBe('CHEST');
    expect(['UNCOMMON', 'RARE', 'LEGENDARY']).toContain(chestInst.rarity);
  });

  it('supports merchant daily featured shelf, mystery box limits, anti-arbitrage pricing, lock & salvage', () => {
    let state = createNewGameState({ playerName: '行商测试', classId: 'class_arcanist', seed: 'shop-seed' });
    state = { ...state, player: { ...state.player, copper: 2000 } };

    const offers = state.market.dailyEquipmentOffers ?? [];
    expect(offers.length).toBe(RARITY_RULES_DATA.shopDailyFeaturedCount);

    // 严防套利：所有货架售价严格高于底材回收价的 2 倍
    for (const offer of offers) {
      const tpl = getEquipmentById(offer.instance.templateId);
      expect(offer.price).toBeGreaterThan(tpl.sellPrice * 2);
    }

    // 购入首件精选装备
    const buyOffer = buyFeaturedEquipmentFromShop(state, offers[0]!.offerId);
    expect(buyOffer.ok).toBe(true);
    expect(buyOffer.state.market.dailyEquipmentOffers![0]!.sold).toBe(true);
    expect(buyOffer.state.player.bagEquipmentInstanceIds.length).toBe(1);

    // 重复购买已售罄货品应被拒绝
    const dupBuy = buyFeaturedEquipmentFromShop(buyOffer.state, offers[0]!.offerId);
    expect(dupBuy.ok).toBe(false);

    // 连续开启 2 个尘封铁箱（每日限 2 个）
    const box1 = buyMysteryEquipmentBox(buyOffer.state);
    expect(box1.ok).toBe(true);
    const box2 = buyMysteryEquipmentBox(box1.state);
    expect(box2.ok).toBe(true);
    const box3 = buyMysteryEquipmentBox(box2.state);
    expect(box3.ok).toBe(false);

    // 推进至次日清晨后应自动刷新货架与盲盒限额
    const nextDay = advanceWorldDay(box2.state);
    expect(nextDay.ok).toBe(true);
    expect(nextDay.state.market.mysteryBoxRemaining).toBe(RARITY_RULES_DATA.shopMysteryBoxDailyLimit);
    expect(nextDay.state.market.dailyEquipmentOffers?.every((o) => !o.sold)).toBe(true);

    // 锁定保护 + 卖店防套利 + 拆解返星尘（不产铜币）+ 批量拆解跳过锁定与高品阶
    let s = box2.state;
    const bagIds = s.player.bagEquipmentInstanceIds;
    expect(bagIds.length).toBe(3);

    const firstId = bagIds[0]!;
    const lockRes = toggleEquipmentLock(s, firstId);
    expect(lockRes.ok).toBe(true);
    expect(lockRes.state.player.equipmentInstances[firstId]!.locked).toBe(true);
    s = lockRes.state;

    // 锁定装备禁止拆解与出售
    expect(salvageEquipmentInstance(s, firstId).ok).toBe(false);
    expect(sellEquipmentToShop(s, firstId, 1).ok).toBe(false);

    // 出售未锁定装备，回收铜币严格等于底材 sellPrice（绝不因品阶抬价）
    const secondId = bagIds[1]!;
    const secondInst = s.player.equipmentInstances[secondId]!;
    const copperBeforeSell = s.player.copper;
    const sellRes = sellEquipmentToShop(s, secondId, 1);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.state.player.copper - copperBeforeSell).toBe(
      getEquipmentSellPrice(secondInst.templateId),
    );
    s = sellRes.state;

    // 拆解剩余未锁定装备，仅增加 forgeDust，不增加铜币
    const thirdId = bagIds[2]!;
    const thirdInst = s.player.equipmentInstances[thirdId]!;
    const copperBeforeSalvage = s.player.copper;
    const salvRes = salvageEquipmentInstance(s, thirdId);
    expect(salvRes.ok).toBe(true);
    expect(salvRes.state.player.copper).toBe(copperBeforeSalvage);
    expect(salvRes.state.player.forgeDust).toBe(getRarityConfig(thirdInst.rarity).salvageDust);

    // 批量拆解白/绿装会保留锁定装备
    const unlockedCheck = toggleEquipmentLock(salvRes.state, firstId);
    expect(unlockedCheck.ok).toBe(true);
    const batchRes = batchSalvageEquipmentByRarity(s, 'UNCOMMON');
    // 无论成功或无可拆目标，firstId（已锁定）绝对不会被拆掉
    expect(batchRes.state.player.equipmentInstances[firstId]).toBeDefined();
  });

  it('migrates legacy v4 saves cleanly to v5 with instanced starter & bag equipment', () => {
    const v5Fresh = createNewGameState({ playerName: '老档测试', classId: 'class_squire', seed: 'mig' });
    // 构造一个标准 v4 快照（移除 v5 新增字段）
    const legacyV4 = {
      ...v5Fresh,
      schemaVersion: 4,
      player: {
        name: v5Fresh.player.name,
        classId: v5Fresh.player.classId,
        promotedFromClassId: null,
        promotedOnDay: null,
        level: 3,
        exp: 250,
        hp: 100,
        ether: 20,
        copper: 350,
        equipped: {
          WEAPON: 'equip_red_iron_longsword',
          ARMOR: 'equip_moss_shell_leather',
          ACCESSORY: null,
        },
        inventory: {
          materials: { mat_raw_red_iron: 5 },
          consumables: { cons_hemostatic_salve: 2 },
          equipment: { equip_starter_iron_blade: 1, equip_jackal_fang_talisman: 2 },
        },
      },
      market: {
        lastUpdatedDay: v5Fresh.market.lastUpdatedDay,
        materials: v5Fresh.market.materials,
        materialStock: v5Fresh.market.materialStock,
        consumableStock: v5Fresh.market.consumableStock,
      },
    };

    const migrated = migrateAndValidateGameState(legacyV4);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.player.equipped.WEAPON).toBe('equip_red_iron_longsword');
    expect(migrated.player.equipped.ARMOR).toBe('equip_moss_shell_leather');
    expect(migrated.player.equippedInstances.WEAPON).toBeTruthy();
    expect(migrated.player.equippedInstances.ARMOR).toBeTruthy();
    expect(migrated.player.bagEquipmentInstanceIds).toHaveLength(3);
    expect(migrated.player.inventory.equipment['equip_jackal_fang_talisman']).toBe(2);
    expect(migrated.player.forgeDust).toBe(0);
    expect(migrated.market.dailyEquipmentOffers?.length).toBe(RARITY_RULES_DATA.shopDailyFeaturedCount);
    expect(getEquippedInstanceList(migrated.player)).toHaveLength(2);
  });

  it('closes all audited exploits: tiered mystery box pricing, level-gated shop tier, T1 pool completeness, wild chest daily cap & stat scaling', () => {
    // 1. T1 装备池必须完整包含 5 件（含剑、弓、杖、皮甲、护符），且每日 3 格货架无重复模板
    const t1Pool = getDropPoolTemplatesForTier(1).map((e) => e.itemId);
    expect(t1Pool).toContain('equip_red_iron_longsword');
    expect(t1Pool).toContain('equip_jackal_sinew_shortbow');
    expect(t1Pool).toContain('equip_starmoss_oak_staff');
    expect(t1Pool).toContain('equip_moss_shell_leather');
    expect(t1Pool).toContain('equip_jackal_fang_talisman');

    const fresh = createNewGameState({ playerName: '防漏洞测试', classId: 'class_squire', seed: 'exploit-guard' });
    const offerTemplates = new Set((fresh.market.dailyEquipmentOffers ?? []).map((o) => o.instance.templateId));
    expect(offerTemplates.size).toBe(RARITY_RULES_DATA.shopDailyFeaturedCount);

    // 2. Lv.1 即使走遍 frost_ridge 也绝不能越级解锁 T2/T3 商行货架
    const lv1Visitor = {
      ...fresh,
      visitedNodeIds: ['town_greythorn', 'gorge_entrance', 'frost_ridge'],
    };
    expect(resolveUnlockedEquipmentTier(lv1Visitor)).toBe(1);
    const lv6FrostVisitor = {
      ...lv1Visitor,
      player: { ...lv1Visitor.player, level: 6 },
    };
    expect(resolveUnlockedEquipmentTier(lv6FrostVisitor)).toBe(3);

    // 3. 分阶盲盒定价严格高于同池最高卖店价，买盒倒卖必亏、零刷钱漏洞
    for (const tier of [1, 2, 3] as const) {
      const boxPrice = getMysteryBoxPriceForTier(tier);
      const maxPoolSell = EQUIPMENT_DATA.filter((e) => {
        if (e.itemId.startsWith('equip_starter_')) return false;
        const inTier =
          getDropPoolTemplatesForTier(1).some((x) => x.itemId === e.itemId)
            ? 1
            : getDropPoolTemplatesForTier(2).some((x) => x.itemId === e.itemId)
              ? 2
              : 3;
        return inTier <= tier;
      }).reduce((m, e) => Math.max(m, e.sellPrice), 0);
      expect(boxPrice).toBeGreaterThan(maxPoolSell);
    }

    // 4. 触发荒野奇遇同样消耗 1 精力，且每日奇遇装备宝箱限领 1 次、跨日重置
    const wildState = {
      ...fresh,
      world: { ...fresh.world, currentNodeId: 'frost_ridge', hour: 12 },
    };
    const trig = exploreEncounter(wildState, { forceWildEvent: true });
    expect(trig.ok).toBe(true);
    expect(getPlayerStamina(trig.state.player).stamina).toBe(11);

    const chest1State = {
      ...trig.state,
      pendingWildEvent: { eventId: 'evt_frozen_caravan', nodeId: 'frost_ridge', triggeredDay: 1 },
    };
    const claim1 = resolveWildEventChoice(chest1State, 'evt_caravan_extract');
    expect(claim1.ok).toBe(true);
    expect(claim1.state.player.bagEquipmentInstanceIds).toHaveLength(1);
    expect(claim1.state.world.dailyWildChestClaimedCount).toBe(MAX_DAILY_WILD_CHESTS);

    // 当日第 2 次奇遇选宝箱分支，仍给事件材料/铜币，但不再掉装备宝箱
    const chest2State = {
      ...claim1.state,
      pendingWildEvent: { eventId: 'evt_ancient_iron_chest', nodeId: 'gorge_entrance', triggeredDay: 1 },
    };
    const claim2 = resolveWildEventChoice(chest2State, 'evt_chest_pry');
    expect(claim2.ok).toBe(true);
    expect(claim2.state.player.bagEquipmentInstanceIds).toHaveLength(1);

    // 跨日后重置奇遇宝箱限额
    const nextDay = advanceWorldDay(claim2.state).state;
    expect(nextDay.world.dailyWildChestClaimedCount).toBe(0);

    // 5. 奇遇触发的战斗也完整继承夜战与实例词条
    const wildCombatState = {
      ...nextDay,
      world: { ...nextDay.world, hour: 23 },
      pendingWildEvent: { eventId: 'evt_frozen_caravan', nodeId: 'frost_ridge', triggeredDay: nextDay.world.day },
    };
    const combatRes = resolveWildEventChoice(wildCombatState, 'evt_caravan_guard');
    expect(combatRes.state.activeCombat?.isNightAmbush).toBe(true);

    // 6. 小数值品阶缩放平滑，不出现白->绿+100%跳跃
    expect(scaleStatByRarity(1, 'COMMON')).toBe(1);
    expect(scaleStatByRarity(1, 'UNCOMMON')).toBe(1);
    expect(scaleStatByRarity(1, 'RELIC')).toBe(2);
    expect(scaleStatByRarity(3, 'UNCOMMON')).toBe(3);
    expect(scaleStatByRarity(3, 'RARE')).toBe(4);
    expect(scaleStatByRarity(14, 'LEGENDARY')).toBe(17);

    // 7. 精确按 instanceId 出售时保留 ensureInventoryEquipmentMaterialized 推进后的 nextEquipmentSeq，防止 ID 撞号覆盖
    const mintedForSell = buyFeaturedEquipmentFromShop(
      { ...fresh, player: { ...fresh.player, copper: 2000 } },
      fresh.market.dailyEquipmentOffers![0]!.offerId,
    );
    expect(mintedForSell.ok).toBe(true);
    const exactId = mintedForSell.state.player.bagEquipmentInstanceIds[0]!;
    const withExtraLegacy = {
      ...mintedForSell.state,
      player: {
        ...mintedForSell.state.player,
        inventory: {
          ...mintedForSell.state.player.inventory,
          equipment: {
            ...mintedForSell.state.player.inventory.equipment,
            equip_jackal_fang_talisman:
              (mintedForSell.state.player.inventory.equipment['equip_jackal_fang_talisman'] ?? 0) + 1,
          },
        },
      },
    };
    const soldExact = sellEquipmentToShop(withExtraLegacy, exactId, 1);
    expect(soldExact.ok).toBe(true);
    expect(soldExact.state.player.nextEquipmentSeq).toBeGreaterThan(
      mintedForSell.state.player.nextEquipmentSeq,
    );
  });
});


describe('装备词条与实例完整性回归', () => {
  it('固定各 Roll 200 次：纯攻武器排除废攻击词条，双攻和饰品保留两类', () => {
    for (const [templateId, expectedAtk, expectedMatk] of [
      ['equip_froststar_scepter', false, true],
      ['equip_vanguard_starsteel_greatsword', true, false],
      ['equip_venom_thorn_longbow', true, true],
      ['equip_jackal_fang_talisman', true, true],
    ] as const) {
      let rng = createRngState(`affixes-${templateId}`);
      const seen = new Set<string>();
      let sawBothTogether = false;
      for (let i = 0; i < 200; i += 1) {
        const [instance, next] = rollEquipmentInstance({
          templateId, instanceId: makeEquipmentInstanceId(i + 1), rarity: 'LEGENDARY', source: 'CRAFT',
        }, rng);
        rng = next;
        const ids = instance.rolledAffixes.map((affix) => affix.affixId);
        ids.forEach((id) => seen.add(id));
        sawBothTogether ||= ids.includes('mod_flat_atk') && ids.includes('mod_flat_matk');
      }
      expect(seen.has('mod_flat_atk'), templateId).toBe(expectedAtk);
      expect(seen.has('mod_flat_matk'), templateId).toBe(expectedMatk);
      if (expectedAtk && expectedMatk) expect(sawBothTogether, templateId).toBe(true);
    }
  });

  it.each([[0, 38], [100, 44], [300, 50]])('锻炉声望 %i：总权重 100，非普通权重精确为 %i', (points, nonCommonWeight) => {
    const start = createNewGameState({ playerName: '铁匠', classId: 'class_squire', seed: 'craft-weight' });
    const state = { ...start, reputation: { ...start.reputation, faction_anvil_hearth: points } };
    const pick = vi.spyOn(random, 'pickWeighted');
    try {
      rollCraftRarity(start.rng, getBlacksmithCraftBonusChance(state));
      const candidates = pick.mock.calls[0]![1];
      expect(candidates.reduce((sum, entry) => sum + entry.weight, 0)).toBe(100);
      expect(candidates.filter((entry) => entry.item !== 'COMMON').reduce((sum, entry) => sum + entry.weight, 0)).toBe(nonCommonWeight);
    } finally {
      pick.mockRestore();
    }
  });

  it('背包及已穿戴实例不会被撞号覆盖，同批重复 ID 会重新分配并通过存档校验', () => {
    const start = createNewGameState({ playerName: '开拓者', classId: 'class_squire', seed: 'instance-collisions' });
    const weaponId = start.player.equippedInstances.WEAPON!;
    const existingBagId = makeEquipmentInstanceId(start.player.nextEquipmentSeq);
    const make = (instanceId: string) => createFixedEquipmentInstance({
      instanceId, templateId: 'equip_red_iron_longsword', rarity: 'COMMON', source: 'CRAFT',
    });
    const first = addEquipmentInstancesToPlayer(start.player, [make(existingBagId)]);
    const nextFreeId = makeEquipmentInstanceId(first.nextEquipmentSeq);
    const player = addEquipmentInstancesToPlayer(first, [make(weaponId), make(existingBagId), make(nextFreeId), make(nextFreeId)]);
    expect(player.equipmentInstances[weaponId]).toBe(start.player.equipmentInstances[weaponId]);
    expect(player.equipmentInstances[existingBagId]).toBe(first.equipmentInstances[existingBagId]);
    expect(player.bagEquipmentInstanceIds).toContain(nextFreeId);
    expect(player.bagEquipmentInstanceIds).toHaveLength(5);
    expect(new Set(player.bagEquipmentInstanceIds).size).toBe(5);
    expect(player.inventory.equipment.equip_red_iron_longsword).toBe(5);
    for (const id of player.bagEquipmentInstanceIds) expect(player.equipmentInstances[id]?.instanceId).toBe(id);
    expect(() => migrateAndValidateGameState({ ...start, player })).not.toThrow();
  });
});
