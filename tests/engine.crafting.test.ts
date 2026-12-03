import { describe, expect, it } from 'vitest';
import {
  acceptQuest,
  batchSalvageEquipmentByRarity,
  buildMonsterCodexEntry,
  buyFeaturedEquipmentFromShop,
  buyMysteryEquipmentBox,
  buyConsumableFromShop,
  buyMaterialFromShop,
  canCraftRecipe,
  completeQuest,
  computePlayerStats,
  craftRecipe,
  createNewGameState,
  dispatchCombatAction,
  equipItem,
  exploreEncounter,
  gatherAtCurrentNode,
  getEquippedIdList,
  getMaterialBuyPrice,
  getMaterialSellPrice,
  makeEquipmentInstanceId,
  RECIPES_DATA,
  recordMonsterEncounter,
  recordMonsterKill,
  restAtTavern,
  salvageEquipmentInstance,
  sellConsumableToShop,
  sellEquipmentToShop,
  sellMaterialToShop,
  setPityCount,
  toggleEquipmentLock,
  travelToNode,
  unequipSlot,
  useExplorationConsumable,
  type GameState,
} from '../src/engine/index.ts';

function withResources(
  base: GameState,
  overrides: {
    copper?: number;
    materials?: Record<string, number>;
    consumables?: Record<string, number>;
    equipment?: Record<string, number>;
    hp?: number;
    ether?: number;
  },
): GameState {
  return {
    ...base,
    player: {
      ...base.player,
      copper: overrides.copper ?? base.player.copper,
      hp: overrides.hp ?? base.player.hp,
      ether: overrides.ether ?? base.player.ether,
      inventory: {
        materials: overrides.materials ?? base.player.inventory.materials,
        consumables: overrides.consumables ?? base.player.inventory.consumables,
        equipment: overrides.equipment ?? base.player.inventory.equipment,
      },
    },
  };
}

describe('M3 锻造、熔炼、合成与装备穿卸引擎（src/engine/crafting）', () => {
  it('能够完整锻造全部 6 件 MVP 装备并精确扣除材料与铜币', () => {
    const base = createNewGameState({
      playerName: '霍尔格试炼者',
      classId: 'class_squire',
      seed: 'craft-all-6',
    });

    const equipmentRecipes = RECIPES_DATA.filter((r) => r.category === 'EQUIPMENT');
    expect(equipmentRecipes.length).toBeGreaterThanOrEqual(9);

    for (const recipe of equipmentRecipes) {
      const exactMaterials: Record<string, number> = {};
      for (const ing of recipe.ingredients) {
        exactMaterials[ing.materialId] = ing.qty;
      }

      const readyState = withResources(base, {
        copper: recipe.craftFee,
        materials: exactMaterials,
      });

      const check = canCraftRecipe(readyState, recipe.id);
      expect(check.ok).toBe(true);

      const res = craftRecipe(readyState, recipe.id);
      expect(res.ok).toBe(true);
      expect(res.state.player.copper).toBe(0);

      // 所有原材料应当正好扣清且无负库存
      for (const ing of recipe.ingredients) {
        expect(res.state.player.inventory.materials[ing.materialId] ?? 0).toBe(0);
      }

      if (recipe.output.kind === 'EQUIPMENT') {
        expect(res.state.player.inventory.equipment[recipe.output.itemId]).toBe(1);
      }
    }
  });

  it('熔炼配方：3 赤铁粗矿 + 45 铜 -> 1 精炼铁锭，精确扣减不留负值', () => {
    const base = createNewGameState({
      playerName: '铁匠学徒',
      classId: 'class_squire',
      seed: 'smelt-test',
    });

    const state = withResources(base, {
      copper: 60,
      materials: { mat_raw_red_iron: 5 },
    });

    const res = craftRecipe(state, 'recipe_smelt_refined_iron_ingot');
    expect(res.ok).toBe(true);
    expect(res.state.player.copper).toBe(15);
    expect(res.state.player.inventory.materials['mat_raw_red_iron']).toBe(2);
    expect(res.state.player.inventory.materials['mat_refined_iron_ingot']).toBe(1);
    expect(res.meta?.outputId).toBe('mat_refined_iron_ingot');
  });

  it('消耗品合成：「止血草膏」与「星苔微光瓶」正确扣除原料与铜币并增加库存', () => {
    const base = createNewGameState({
      playerName: '药膏学徒',
      classId: 'class_arcanist',
      seed: 'cons-craft',
    });

    const state = withResources(base, {
      copper: 50,
      materials: {
        mat_tough_moss_shell: 2,
        mat_glowing_starmoss: 1,
      },
      consumables: {},
    });

    const salveRes = craftRecipe(state, 'recipe_craft_hemostatic_salve');
    expect(salveRes.ok).toBe(true);
    expect(salveRes.state.player.copper).toBe(34); // 50 - 16
    expect(salveRes.state.player.inventory.materials['mat_tough_moss_shell'] ?? 0).toBe(0);
    expect(salveRes.state.player.inventory.consumables['cons_hemostatic_salve']).toBe(1);

    const vialRes = craftRecipe(salveRes.state, 'recipe_craft_starmoss_vial');
    expect(vialRes.ok).toBe(true);
    expect(vialRes.state.player.copper).toBe(19); // 34 - 15
    expect(vialRes.state.player.inventory.materials['mat_glowing_starmoss'] ?? 0).toBe(0);
    expect(vialRes.state.player.inventory.consumables['cons_starmoss_vial']).toBe(1);
  });

  it('铜币或材料不足时严格拦截，杜绝负铜币或负库存且不修改原状态', () => {
    const base = createNewGameState({
      playerName: '精打细算者',
      classId: 'class_squire',
      seed: 'guard-test',
    });

    // 铜币不足：需要 45 铜，仅持有 44 铜
    const poorState = withResources(base, {
      copper: 44,
      materials: { mat_raw_red_iron: 3 },
    });
    const poorSnapshot = structuredClone(poorState);
    const poorRes = craftRecipe(poorState, 'recipe_smelt_refined_iron_ingot');
    expect(poorRes.ok).toBe(false);
    expect(poorRes.reason).toContain('铜币不足');
    expect(poorRes.state).toEqual(poorSnapshot);
    expect(poorState).toEqual(poorSnapshot);

    // 材料不足：需要 3 块赤铁粗矿，仅有 2 块
    const lackMatState = withResources(base, {
      copper: 200,
      materials: { mat_raw_red_iron: 2 },
    });
    const lackSnapshot = structuredClone(lackMatState);
    const lackRes = craftRecipe(lackMatState, 'recipe_smelt_refined_iron_ingot');
    expect(lackRes.ok).toBe(false);
    expect(lackRes.reason).toContain('材料不足');
    expect(lackRes.state).toEqual(lackSnapshot);
  });

  it('装备穿卸严格校验职业与库存，穿戴后属性与词条真实生效，卸下后安全回包并钳制上限', () => {
    const base = createNewGameState({
      playerName: '灰棘剑士',
      classId: 'class_squire',
      seed: 'equip-test',
    });

    const nakedStats = computePlayerStats(base.player.classId, base.player.level, []);
    expect(base.player.equipped.WEAPON).toBe('equip_starter_iron_blade');
    expect(base.player.equipped.ARMOR).toBe('equip_starter_traveler_tunic');

    // 放入背包：赤铁长剑（剑士可用）、苔壳皮甲（全职）、铁熊重甲（剑士可用）、豺筋短弓（仅游侠可用）
    const stocked = withResources(base, {
      equipment: {
        equip_red_iron_longsword: 1,
        equip_moss_shell_leather: 1,
        equip_iron_bear_heavy_armor: 1,
        equip_jackal_sinew_shortbow: 1,
      },
    });

    // 1. 职业不符的装备应被拒绝
    const wrongClassRes = equipItem(stocked, 'equip_jackal_sinew_shortbow');
    expect(wrongClassRes.ok).toBe(false);
    expect(wrongClassRes.reason).toContain('无法穿戴');

    // 2. 装备赤铁长剑：替换新手制式铁剑，ATK 为裸装 +14、词条 affix_extra_armor_break 生效，旧武器回包
    const eqSword = equipItem(stocked, 'equip_red_iron_longsword');
    expect(eqSword.ok).toBe(true);
    expect(eqSword.state.player.equipped.WEAPON).toBe('equip_red_iron_longsword');
    expect(eqSword.state.player.inventory.equipment['equip_red_iron_longsword'] ?? 0).toBe(0);
    expect(eqSword.state.player.inventory.equipment['equip_starter_iron_blade']).toBe(1);

    const statsWithSword = computePlayerStats(
      eqSword.state.player.classId,
      eqSword.state.player.level,
      getEquippedIdList(eqSword.state.player.equipped),
    );
    expect(statsWithSword.atk).toBe(nakedStats.atk + 14);
    expect(statsWithSword.affixIds).toContain('affix_extra_armor_break');

    // 3. 先穿苔壳皮甲（HP +25, DEF +10），再换铁熊重甲（自动将苔壳皮甲放回背包）
    const eqLeather = equipItem(eqSword.state, 'equip_moss_shell_leather');
    expect(eqLeather.ok).toBe(true);
    const eqBearArmor = equipItem(eqLeather.state, 'equip_iron_bear_heavy_armor');
    expect(eqBearArmor.ok).toBe(true);
    expect(eqBearArmor.state.player.equipped.ARMOR).toBe('equip_iron_bear_heavy_armor');
    expect(eqBearArmor.state.player.inventory.equipment['equip_moss_shell_leather']).toBe(1);

    const statsWithHeavy = computePlayerStats(
      eqBearArmor.state.player.classId,
      eqBearArmor.state.player.level,
      getEquippedIdList(eqBearArmor.state.player.equipped),
    );
    expect(statsWithHeavy.def).toBe(nakedStats.def + 22);
    expect(statsWithHeavy.maxHp).toBe(nakedStats.maxHp + 60);

    // 4. 先把当前 HP 设为穿重甲后的满血，再卸下重甲，当前 HP 必须被钳制回裸装 maxHp
    const fullWithHeavy: GameState = {
      ...eqBearArmor.state,
      player: {
        ...eqBearArmor.state.player,
        hp: statsWithHeavy.maxHp,
      },
    };
    const unequipped = unequipSlot(fullWithHeavy, 'ARMOR');
    expect(unequipped.ok).toBe(true);
    expect(unequipped.state.player.equipped.ARMOR).toBeNull();
    expect(unequipped.state.player.inventory.equipment['equip_iron_bear_heavy_armor']).toBe(1);
    expect(unequipped.state.player.hp).toBe(nakedStats.maxHp);
  });
});

describe('M3 经济、委托 FSM、探索成长与渐进图鉴闭环校验', () => {
  it('商行固定基准价 + 50% 收购价，每日限购拦截，且预留 M4 动态物价乘数参数接口', () => {
    expect(getMaterialBuyPrice('mat_refined_iron_ingot')).toBe(75);
    expect(getMaterialSellPrice('mat_refined_iron_ingot')).toBe(37); // floor(75 * 0.5)
    // 预留的 M4 动态乘数参数生效（2.0x 时 75 -> 150，收购 75）
    expect(
      getMaterialBuyPrice('mat_refined_iron_ingot', {
        materialMultipliers: { mat_refined_iron_ingot: 2.0 },
      }),
    ).toBe(150);
    expect(
      getMaterialSellPrice('mat_refined_iron_ingot', {
        materialMultipliers: { mat_refined_iron_ingot: 2.0 },
      }),
    ).toBe(75);

    const base = createNewGameState({
      playerName: '商行验货人',
      classId: 'class_ranger',
      seed: 'market-test',
    });
    const rich = withResources(base, {
      copper: 500,
      materials: { mat_soft_hare_pelt: 4 },
    });

    // 买入精炼铁锭（每日限量 3 件）
    const buy3 = buyMaterialFromShop(rich, 'mat_refined_iron_ingot', 3);
    expect(buy3.ok).toBe(true);
    expect(buy3.state.player.copper).toBe(500 - 225);
    expect(buy3.state.player.inventory.materials['mat_refined_iron_ingot']).toBe(3);

    // 同日再买第 4 件被每日限量拦截
    const buy4 = buyMaterialFromShop(buy3.state, 'mat_refined_iron_ingot', 1);
    expect(buy4.ok).toBe(false);
    expect(buy4.reason).toContain('今日商行库存');

    // 卖出 4 张柔软兔皮（基准 14，收购 7 铜 * 4 = 28 铜）
    const sold = sellMaterialToShop(buy3.state, 'mat_soft_hare_pelt', 4);
    expect(sold.ok).toBe(true);
    expect(sold.state.player.copper).toBe(275 + 28);
    expect(sold.state.player.inventory.materials['mat_soft_hare_pelt'] ?? 0).toBe(0);

    // 购买消耗品补给
    const boughtSalve = buyConsumableFromShop(sold.state, 'cons_hemostatic_salve', 2);
    expect(boughtSalve.ok).toBe(true);
    expect(boughtSalve.state.player.inventory.consumables['cons_hemostatic_salve']).toBe(4);
  });

  it('委托显式 FSM 流转：LOCKED 拦截 / AVAILABLE -> ACTIVE -> READY -> COMPLETED 并发放铜币经验声望', () => {
    const base = createNewGameState({
      playerName: '公会巡查员',
      classId: 'class_squire',
      seed: 'quest-fsm',
    });

    // LOCKED 状态不可接取（M3 道路全部畅通，疏通商路保持 LOCKED）
    expect(base.quests['quest_clear_moss_road'].status).toBe('LOCKED');
    const lockedTry = acceptQuest(base, 'quest_clear_moss_road');
    expect(lockedTry.ok).toBe(false);

    // 接取「青苔林道：豺狼清剿」（需 3 枚灰豺利齿）
    expect(base.quests['quest_moss_jackal_cull'].status).toBe('AVAILABLE');
    const accepted = acceptQuest(base, 'quest_moss_jackal_cull');
    expect(accepted.ok).toBe(true);
    expect(accepted.state.quests['quest_moss_jackal_cull'].status).toBe('ACTIVE');

    // 材料未齐不可提交
    const earlyComplete = completeQuest(accepted.state, 'quest_moss_jackal_cull');
    expect(earlyComplete.ok).toBe(false);

    // 模拟获得 3 枚灰豺利齿（通过卖出/重同步或重新接取前已有材料测试 READY 自动切换）
    const withFangs = withResources(base, {
      materials: { mat_grey_jackal_fang: 3 },
    });
    const acceptedReady = acceptQuest(withFangs, 'quest_moss_jackal_cull');
    expect(acceptedReady.ok).toBe(true);
    expect(acceptedReady.state.quests['quest_moss_jackal_cull'].status).toBe('READY');

    // 提交领奖：+110 铜币，+45 经验，+40 星环公会声望，扣除 3 枚利齿
    const completed = completeQuest(acceptedReady.state, 'quest_moss_jackal_cull');
    expect(completed.ok).toBe(true);
    expect(completed.state.quests['quest_moss_jackal_cull'].status).toBe('COMPLETED');
    expect(completed.state.quests['quest_moss_jackal_cull'].completedCount).toBe(1);
    expect(completed.state.player.copper).toBe(base.player.copper + 110);
    expect(completed.state.player.exp).toBe(45);
    expect(completed.state.reputation['faction_astral_ring']).toBe(40);
    expect(completed.state.player.inventory.materials['mat_grey_jackal_fang'] ?? 0).toBe(0);
  });

  it('野外移动、采集、遇敌无缝接入 M2 战斗、野外嗑药与酒馆休整推进次日', () => {
    let state = createNewGameState({
      playerName: '荒野旅人',
      classId: 'class_squire',
      seed: 'explore-loop',
    });

    // 灰棘堡 -> 伐木营地(2h) -> 碎石浅滩(2h)
    const step1 = travelToNode(state, 'moss_camp');
    expect(step1.ok).toBe(true);
    expect(step1.state.world.hour).toBe(10);

    const step2 = travelToNode(step1.state, 'moss_ford');
    expect(step2.ok).toBe(true);
    expect(step2.state.world.currentNodeId).toBe('moss_ford');
    expect(step2.state.world.hour).toBe(12);

    // 在 GATHER 节点碎石浅滩采集（推进 1h）
    const gathered = gatherAtCurrentNode(step2.state);
    expect(gathered.ok).toBe(true);
    expect(gathered.state.world.hour).toBe(13);

    // 探索遇敌并驱动 M2 战斗 1 回合
    const encountered = exploreEncounter(gathered.state);
    expect(encountered.ok).toBe(true);
    expect(encountered.state.activeCombat).not.toBeNull();
    const monId = encountered.meta!.monsterId;
    expect(encountered.state.codex[monId]?.encountered).toBe(true);

    const afterTurn = dispatchCombatAction(encountered.state, {
      type: 'USE_SKILL',
      skillId: 'skill_diagonal_slash',
    });
    expect(afterTurn.ok).toBe(true);

    // 野外吃止血草膏回血（先构造非战斗低血状态）
    const hurtInTown = withResources(state, { hp: 40 });
    const healed = useExplorationConsumable(hurtInTown, 'cons_hemostatic_salve');
    expect(healed.ok).toBe(true);
    expect(healed.state.player.hp).toBe(85);
    expect(healed.state.player.inventory.consumables['cons_hemostatic_salve']).toBe(1);

    // 酒馆休整：扣 15 铜，回满 HP/星素，推进至第 2 日 08:00
    const rested = restAtTavern(healed.state);
    expect(rested.ok).toBe(true);
    expect(rested.state.player.copper).toBe(state.player.copper - 15);
    expect(rested.state.world.day).toBe(2);
    expect(rested.state.world.hour).toBe(8);
    expect(rested.state.player.hp).toBe(105);
  });

  it('渐进式《生态图鉴》按 0 -> 初遇 -> 击杀3次 -> 击杀8次逐层解锁，并关联 reverse_index 与保底进度', () => {
    let codex = {};
    let pity = setPityCount({}, 'mon_thorn_stag', 'mat_thorn_antler_branch', 3);

    // Tier 0：未遭遇
    const t0 = buildMonsterCodexEntry('mon_thorn_stag', codex, pity);
    expect(t0.tier).toBe(0);
    expect(t0.displayName).toContain('未知');
    expect(t0.slotABDrops).toHaveLength(0);

    // Tier 1：初次遭遇
    codex = recordMonsterEncounter(codex, 'mon_thorn_stag');
    const t1 = buildMonsterCodexEntry('mon_thorn_stag', codex, pity);
    expect(t1.tier).toBe(1);
    expect(t1.displayName).toBe('棘角古鹿');
    expect(t1.stats).toBeNull();
    expect(t1.slotABDrops).toHaveLength(0);

    // Tier 2：击杀 3 次 -> 解锁弱点与 Slot A/B（关联 reverse_index 用途）
    for (let i = 0; i < 3; i += 1) {
      codex = recordMonsterKill(codex, 'mon_thorn_stag');
    }
    const t2 = buildMonsterCodexEntry('mon_thorn_stag', codex, pity);
    expect(t2.tier).toBe(2);
    expect(t2.mechanicSummary).toContain('破甲');
    expect(t2.slotABDrops.length).toBeGreaterThanOrEqual(2);
    expect(t2.slotABDrops[0].usagesSummary.length).toBeGreaterThan(0);
    expect(t2.slotCDrops).toHaveLength(0);

    // Tier 3：击杀 8 次 -> 解锁 Slot C 稀有掉落与实时保底进度
    for (let i = 0; i < 5; i += 1) {
      codex = recordMonsterKill(codex, 'mon_thorn_stag');
    }
    const t3 = buildMonsterCodexEntry('mon_thorn_stag', codex, pity);
    expect(t3.tier).toBe(3);
    expect(t3.slotCDrops).toHaveLength(1);
    expect(t3.slotCDrops[0].materialId).toBe('mat_thorn_antler_branch');
    expect(t3.slotCDrops[0].pityCount).toBe(3);
    expect(t3.slotCDrops[0].pityThreshold).toBe(4);
    expect(t3.slotCDrops[0].guaranteedNext).toBe(true);
  });
});


describe('锻造、拆解与交易的动作边界', () => {
  it('奇遇挂起时 13 个装备与商行动作均拒绝且不提交任何状态', () => {
    const start = createNewGameState({ playerName: '开拓者', classId: 'class_squire', seed: 'trade-pending' });
    const rich = withResources(start, {
      copper: 5000,
      materials: { mat_raw_red_iron: 10, mat_refined_iron_ingot: 10 },
      consumables: { cons_hemostatic_salve: 2 },
    });
    const add = unequipSlot(rich, 'WEAPON');
    const state: GameState = {
      ...add.state,
      pendingWildEvent: { eventId: 'evt_abandoned_campfire', nodeId: 'moss_camp', triggeredDay: 1 },
    };
    const before = structuredClone(state);
    const instanceId = state.player.bagEquipmentInstanceIds[0]!;
    const offerId = state.market.dailyEquipmentOffers![0]!.offerId;
    const actions = {
      craft: () => craftRecipe(state, 'recipe_smelt_refined_iron_ingot'),
      equip: () => equipItem(state, instanceId),
      unequip: () => unequipSlot(state, 'ARMOR'),
      salvage: () => salvageEquipmentInstance(state, instanceId),
      batchSalvage: () => batchSalvageEquipmentByRarity(state),
      lock: () => toggleEquipmentLock(state, instanceId),
      buyMaterial: () => buyMaterialFromShop(state, 'mat_refined_iron_ingot', 1),
      buyConsumable: () => buyConsumableFromShop(state, 'cons_hemostatic_salve', 1),
      sellMaterial: () => sellMaterialToShop(state, 'mat_refined_iron_ingot', 1),
      sellConsumable: () => sellConsumableToShop(state, 'cons_hemostatic_salve', 1),
      sellEquipment: () => sellEquipmentToShop(state, instanceId),
      featured: () => buyFeaturedEquipmentFromShop(state, offerId),
      mystery: () => buyMysteryEquipmentBox(state),
    };
    for (const [name, act] of Object.entries(actions)) {
      const out = act();
      expect(out, name).toMatchObject({ ok: false, reason: '请先处理当前的荒野奇遇抉择。', events: [] });
      expect(out.state, name).toBe(state);
      expect(state, name).toEqual(before);
    }
  });

  it('卸装和单件/批量拆解均能处理只存在于旧版模板镜像的装备', () => {
    const start = createNewGameState({ playerName: '开拓者', classId: 'class_squire', seed: 'legacy-dismantle' });
    const base = withResources(start, { equipment: { equip_red_iron_longsword: 2 } });
    const weaponId = base.player.equippedInstances.WEAPON;
    const legacyEquipped: GameState = {
      ...base,
      player: {
        ...base.player,
        equippedInstances: { ...base.player.equippedInstances, WEAPON: null },
        equipmentInstances: Object.fromEntries(Object.entries(base.player.equipmentInstances).filter(([id]) => id !== weaponId)),
      },
    };
    const unequipped = unequipSlot(legacyEquipped, 'WEAPON');
    expect(unequipped.ok).toBe(true);
    expect(unequipped.state.player.equipped.WEAPON).toBeNull();
    expect(unequipped.state.player.inventory.equipment).toMatchObject({ equip_starter_iron_blade: 1, equip_red_iron_longsword: 2 });
    const single = salvageEquipmentInstance(base, makeEquipmentInstanceId(base.player.nextEquipmentSeq));
    expect(single.ok).toBe(true);
    expect(single.state.player.inventory.equipment.equip_red_iron_longsword).toBe(1);
    const bulk = batchSalvageEquipmentByRarity(base, 'COMMON');
    expect(bulk.ok).toBe(true);
    expect(bulk.state.player.inventory.equipment.equip_red_iron_longsword).toBeUndefined();
    expect(bulk.state.player.forgeDust).toBe(single.state.player.forgeDust * 2);
  });
});
