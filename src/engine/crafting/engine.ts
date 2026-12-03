import {
  computePlayerStats,
  getConsumableById,
  getEquipmentById,
  getFactionById,
  getMaterialById,
  getRecipeById,
  hasEquipment,
  hasRecipe,
  isEquipmentAllowedForClass,
} from '../data.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  ensureInventoryEquipmentMaterialized,
  formatInstanceDisplayName,
  getEquippedInstanceList,
  getRarityConfig,
  getRarityRank,
  makeEquipmentInstanceId,
  resolveBagEquipmentInstanceId,
  rollCraftRarity,
  rollEquipmentInstance,
  syncPlayerEquipmentMirrors,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { addNpcAffinity, renderTemplateFromState } from '../narrative/index.ts';
import { ANVIL_BRONZE_CRAFT_BONUS, meetsFactionRank } from '../progression/factions.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import type {
  EngineActionOutcome,
  EquipmentInstance,
  EquipmentRarity,
  EquipmentSlot,
  FactEvent,
  GameState,
  PlayerInventory,
  RecipeData,
} from '../types.ts';
import type {
  CraftResultMeta,
  CraftValidationResult,
  MissingIngredient,
  SalvageResultMeta,
} from './types.ts';

/**
 * 读取锻炉兄弟会声望对铁匠铺精工升阶（fineAffixBonusChance）的实际加成。
 * - 铁砧学徒 (INITIATE): 0
 * - 秘铁匠徒 (BRONZE): 0.06
 * - 赤炉匠师 (SILVER): faction.perks.fineAffixBonusChance (0.12)
 */
export function getBlacksmithCraftBonusChance(state: GameState): number {
  const rep = state.reputation['faction_anvil_hearth'] ?? 0;
  if (meetsFactionRank('faction_anvil_hearth', rep, 'SILVER')) {
    return getFactionById('faction_anvil_hearth').perks['fineAffixBonusChance'] ?? 0.12;
  }
  if (meetsFactionRank('faction_anvil_hearth', rep, 'BRONZE')) {
    return ANVIL_BRONZE_CRAFT_BONUS;
  }
  return 0;
}

/**
 * 校验当前玩家状态是否满足指定锻造/熔炼/合成配方的全部材料与铜币条件。
 */
export function canCraftRecipe(state: GameState, recipeId: string): CraftValidationResult {
  if (!hasRecipe(recipeId)) {
    return {
      ok: false,
      reason: `未知配方：${recipeId}`,
      missingCopper: 0,
      missingIngredients: [],
    };
  }

  const recipe = getRecipeById(recipeId);
  const missingCopper = Math.max(0, recipe.craftFee - state.player.copper);
  const missingIngredients: MissingIngredient[] = [];

  for (const ingredient of recipe.ingredients) {
    const owned = Math.max(
      0,
      Math.floor(state.player.inventory.materials[ingredient.materialId] ?? 0),
    );
    if (owned < ingredient.qty) {
      const mat = getMaterialById(ingredient.materialId);
      missingIngredients.push({
        materialId: ingredient.materialId,
        materialName: mat.name,
        required: ingredient.qty,
        owned,
      });
    }
  }

  if (missingCopper > 0 || missingIngredients.length > 0) {
    const reasons: string[] = [];
    if (missingCopper > 0) {
      reasons.push(`铜币不足（还差 ${missingCopper} 铜）`);
    }
    if (missingIngredients.length > 0) {
      const desc = missingIngredients
        .map((m) => `${m.materialName} ${m.owned}/${m.required}`)
        .join('、');
      reasons.push(`材料不足（${desc}）`);
    }
    return {
      ok: false,
      reason: reasons.join('；'),
      missingCopper,
      missingIngredients,
    };
  }

  return {
    ok: true,
    missingCopper: 0,
    missingIngredients: [],
  };
}

function getRecipeOutputDisplay(recipe: RecipeData): {
  readonly outputId: string;
  readonly outputName: string;
  readonly outputQty: number;
} {
  if (recipe.output.kind === 'EQUIPMENT') {
    return {
      outputId: recipe.output.itemId,
      outputName: recipe.output.name,
      outputQty: recipe.output.qty,
    };
  }
  if (recipe.output.kind === 'MATERIAL') {
    const mat = getMaterialById(recipe.output.materialId);
    return {
      outputId: mat.id,
      outputName: mat.name,
      outputQty: recipe.output.qty,
    };
  }
  const cons = getConsumableById(recipe.output.consumableId);
  return {
    outputId: cons.id,
    outputName: cons.name,
    outputQty: recipe.output.qty,
  };
}

/**
 * 执行铁匠铺锻造、熔炼或消耗品合成。
 * 装备打造会走确定性 PRNG 判定品阶与词条（受锻炉兄弟会 fineAffixBonusChance 加成）。
 */
export function craftRecipe(
  state: GameState,
  recipeId: string,
): EngineActionOutcome<CraftResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法进行锻造或合成。', state, events: [] };
  }

  const check = canCraftRecipe(state, recipeId);
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      state,
      events: [],
    };
  }

  const recipe = getRecipeById(recipeId);
  let nextMaterials = state.player.inventory.materials;
  let nextConsumables = state.player.inventory.consumables;
  let currentRng = state.rng;

  // 先严格扣除原料
  for (const ingredient of recipe.ingredients) {
    nextMaterials = adjustRecordCount(nextMaterials, ingredient.materialId, -ingredient.qty);
  }

  const nextCopper = state.player.copper - recipe.craftFee;
  if (nextCopper < 0) {
    return { ok: false, reason: '铜币余额不足。', state, events: [] };
  }

  let nextPlayer = state.player;
  const createdInstances: EquipmentInstance[] = [];

  // 发放产出
  if (recipe.output.kind === 'EQUIPMENT') {
    const bonusChance = getBlacksmithCraftBonusChance(state);
    let seq = allocateNextEquipmentSeq(state.player);
    for (let i = 0; i < recipe.output.qty; i += 1) {
      const [rarity, rngAfterRarity] = rollCraftRarity(currentRng, bonusChance);
      currentRng = rngAfterRarity;
      const [inst, rngAfterInst] = rollEquipmentInstance(
        {
          instanceId: makeEquipmentInstanceId(seq),
          templateId: recipe.output.itemId,
          rarity,
          source: 'CRAFT',
          extraGreaterChance: bonusChance > 0 ? bonusChance * 0.25 : 0,
        },
        currentRng,
      );
      currentRng = rngAfterInst;
      seq += 1;
      createdInstances.push(inst);
    }
    nextPlayer = addEquipmentInstancesToPlayer(
      {
        ...nextPlayer,
        copper: nextCopper,
        inventory: {
          ...nextPlayer.inventory,
          materials: nextMaterials,
          consumables: nextConsumables,
        },
      },
      createdInstances,
      seq,
    );
  } else {
    if (recipe.output.kind === 'MATERIAL') {
      nextMaterials = adjustRecordCount(nextMaterials, recipe.output.materialId, recipe.output.qty);
    } else {
      nextConsumables = adjustRecordCount(
        nextConsumables,
        recipe.output.consumableId,
        recipe.output.qty,
      );
    }
    const nextInventory: PlayerInventory = {
      ...nextPlayer.inventory,
      materials: nextMaterials,
      consumables: nextConsumables,
    };
    nextPlayer = {
      ...nextPlayer,
      copper: nextCopper,
      inventory: nextInventory,
    };
  }

  const outputInfo = getRecipeOutputDisplay(recipe);
  const primaryCrafted = createdInstances[0];
  const displayName = primaryCrafted
    ? formatInstanceDisplayName(primaryCrafted)
    : outputInfo.outputQty > 1
      ? `${outputInfo.outputName}×${outputInfo.outputQty}`
      : outputInfo.outputName;

  const renderedCraft = renderTemplateFromState(
    { rng: currentRng, narrative: state.narrative },
    'blacksmith_craft',
    {
      itemName: displayName,
      craftFee: recipe.craftFee,
      playerName: state.player.name,
    },
  );

  const craftEvent: FactEvent = {
    turn: 0,
    type: 'CRAFT_COMPLETED',
    actor: 'PLAYER',
    message: renderedCraft.text,
    payload: {
      recipeId: recipe.id,
      category: recipe.category,
      craftFee: recipe.craftFee,
      outputKind: recipe.output.kind,
      outputId: outputInfo.outputId,
      outputQty: outputInfo.outputQty,
      craftedInstanceId: primaryCrafted?.instanceId ?? null,
      craftedRarity: primaryCrafted?.rarity ?? null,
      templateIndex: renderedCraft.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedCraft.rng,
    narrative: renderedCraft.narrative,
    player: nextPlayer,
  };
  nextState = appendFactLogs(nextState, [craftEvent]);
  const holgerBond = addNpcAffinity(nextState, 'npc_holger', 4);
  nextState = holgerBond.state;

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [craftEvent, ...holgerBond.events, ...synced.events],
    meta: {
      recipeId: recipe.id,
      recipeName: recipe.name,
      craftFee: recipe.craftFee,
      outputKind: recipe.output.kind,
      outputId: outputInfo.outputId,
      outputName: displayName,
      outputQty: outputInfo.outputQty,
      craftedInstance: primaryCrafted,
    },
  };
}

/**
 * 穿戴背包中的指定装备（支持传入精确 instanceId 或旧版模板 templateId）。
 * 自动校验职业限制与背包库存，替换同部位旧装备并重算属性上限。
 */
export function equipItem(state: GameState, idOrInstanceId: string): EngineActionOutcome {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat && state.activeCombat.status === 'ONGOING') {
    return { ok: false, reason: '战斗中无法更换装备。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);
  const targetInstanceId = resolveBagEquipmentInstanceId(normalizedPlayer, idOrInstanceId, 'BEST');

  if (!targetInstanceId) {
    if (!hasEquipment(idOrInstanceId)) {
      return { ok: false, reason: `未知装备或背包中未找到：${idOrInstanceId}`, state, events: [] };
    }
    const eq = getEquipmentById(idOrInstanceId);
    if (!isEquipmentAllowedForClass(eq, normalizedPlayer.classId)) {
      return { ok: false, reason: `当前职业无法穿戴「${eq.name}」。`, state, events: [] };
    }
    return { ok: false, reason: `背包中没有未穿戴的「${eq.name}」。`, state, events: [] };
  }

  const targetInstance = normalizedPlayer.equipmentInstances[targetInstanceId];
  if (!targetInstance || !hasEquipment(targetInstance.templateId)) {
    return { ok: false, reason: `未知装备实例：${targetInstanceId}`, state, events: [] };
  }

  const equipment = getEquipmentById(targetInstance.templateId);
  if (!isEquipmentAllowedForClass(equipment, normalizedPlayer.classId)) {
    return { ok: false, reason: `当前职业无法穿戴「${equipment.name}」。`, state, events: [] };
  }

  const nextBagIds = normalizedPlayer.bagEquipmentInstanceIds.filter((id) => id !== targetInstanceId);
  const prevEquippedInstanceId = normalizedPlayer.equippedInstances[equipment.slot];
  const prevEquippedInstance = prevEquippedInstanceId
    ? normalizedPlayer.equipmentInstances[prevEquippedInstanceId]
    : null;
  if (prevEquippedInstanceId && prevEquippedInstance) {
    nextBagIds.push(prevEquippedInstanceId);
  }

  const nextEquippedInstances = {
    ...normalizedPlayer.equippedInstances,
    [equipment.slot]: targetInstanceId,
  };

  let nextPlayer = syncPlayerEquipmentMirrors({
    ...normalizedPlayer,
    equippedInstances: nextEquippedInstances,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const newStats = computePlayerStats(
    nextPlayer.classId,
    nextPlayer.level,
    getEquippedInstanceList(nextPlayer),
  );
  nextPlayer = {
    ...nextPlayer,
    hp: Math.min(nextPlayer.hp, newStats.maxHp),
    ether: Math.min(nextPlayer.ether, newStats.maxEther),
  };

  const targetLabel = formatInstanceDisplayName(targetInstance);
  const prevLabel = prevEquippedInstance ? formatInstanceDisplayName(prevEquippedInstance) : null;

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: prevLabel
      ? `装备了「${targetLabel}」，换下的「${prevLabel}」已放回背包。`
      : `装备了「${targetLabel}」。`,
    payload: {
      action: 'EQUIP',
      slot: equipment.slot,
      equipmentId: equipment.itemId,
      instanceId: targetInstanceId,
      replacedEquipmentId: prevEquippedInstance?.templateId ?? null,
      replacedInstanceId: prevEquippedInstanceId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: nextPlayer,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

/**
 * 卸下指定部位的当前装备，放回背包并重算属性上限。
 */
export function unequipSlot(state: GameState, slot: EquipmentSlot): EngineActionOutcome {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法卸下装备。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);

  const currentInstanceId = normalizedPlayer.equippedInstances[slot];
  if (!currentInstanceId) {
    return { ok: false, reason: '该装备槽位当前为空。', state, events: [] };
  }

  const currentInstance = normalizedPlayer.equipmentInstances[currentInstanceId];
  if (!currentInstance) {
    return { ok: false, reason: '该装备实例记录异常。', state, events: [] };
  }

  const nextEquippedInstances = {
    ...normalizedPlayer.equippedInstances,
    [slot]: null,
  };
  const nextBagIds = [...normalizedPlayer.bagEquipmentInstanceIds, currentInstanceId];

  let nextPlayer = syncPlayerEquipmentMirrors({
    ...normalizedPlayer,
    equippedInstances: nextEquippedInstances,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const newStats = computePlayerStats(
    nextPlayer.classId,
    nextPlayer.level,
    getEquippedInstanceList(nextPlayer),
  );
  nextPlayer = {
    ...nextPlayer,
    hp: Math.min(nextPlayer.hp, newStats.maxHp),
    ether: Math.min(nextPlayer.ether, newStats.maxEther),
  };

  const label = formatInstanceDisplayName(currentInstance);
  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: `卸下了「${label}」，已放回背包。`,
    payload: {
      action: 'UNEQUIP',
      slot,
      equipmentId: currentInstance.templateId,
      instanceId: currentInstanceId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: nextPlayer,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

/**
 * 锁定或解锁指定装备实例（锁定后防误卖、防误拆解）。
 */
export function toggleEquipmentLock(
  state: GameState,
  instanceId: string,
): EngineActionOutcome<{ readonly instanceId: string; readonly locked: boolean }> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  const inst = state.player.equipmentInstances[instanceId];
  if (!inst) {
    return { ok: false, reason: `未找到装备实例：${instanceId}`, state, events: [] };
  }
  const nextLocked = !inst.locked;
  const updated: EquipmentInstance = { ...inst, locked: nextLocked };
  const label = formatInstanceDisplayName(updated);

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_LOCK_TOGGLED',
    actor: 'PLAYER',
    message: nextLocked
      ? `🔒 已锁定装备「${label}」，防止误拆解或误售。`
      : `🔓 已解除装备「${label}」的保护锁定。`,
    payload: { instanceId, locked: nextLocked },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        equipmentInstances: {
          ...state.player.equipmentInstances,
          [instanceId]: updated,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: { instanceId, locked: nextLocked },
  };
}

/**
 * 拆解背包中单件未穿戴且未锁定的装备实例，换取「锻造星尘」（不产铜币，严防套利）。
 */
export function salvageEquipmentInstance(
  state: GameState,
  instanceId: string,
): EngineActionOutcome<SalvageResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法拆解装备。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);
  if (!normalizedPlayer.bagEquipmentInstanceIds.includes(instanceId)) {
    return { ok: false, reason: '只能拆解背包中未穿戴的装备。', state, events: [] };
  }
  const inst = normalizedPlayer.equipmentInstances[instanceId];
  if (!inst) {
    return { ok: false, reason: `未找到装备实例：${instanceId}`, state, events: [] };
  }
  if (inst.locked) {
    return {
      ok: false,
      reason: `「${formatInstanceDisplayName(inst)}」处于锁定状态，请先解锁再拆解。`,
      state,
      events: [],
    };
  }

  const dustGained = getRarityConfig(inst.rarity).salvageDust;
  const nextMap = { ...normalizedPlayer.equipmentInstances };
  delete nextMap[instanceId];
  const nextBagIds = normalizedPlayer.bagEquipmentInstanceIds.filter((id) => id !== instanceId);
  const totalForgeDust = (normalizedPlayer.forgeDust ?? 0) + dustGained;

  const nextPlayer = syncPlayerEquipmentMirrors({
    ...normalizedPlayer,
    forgeDust: totalForgeDust,
    equipmentInstances: nextMap,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const label = formatInstanceDisplayName(inst);
  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_SALVAGED',
    actor: 'PLAYER',
    message: `✨ 拆解了「${label}」，回收 ${dustGained} 点锻造星尘（当前星尘 ${totalForgeDust}）。`,
    payload: {
      instanceId,
      templateId: inst.templateId,
      rarity: inst.rarity,
      dustGained,
      totalForgeDust,
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      salvagedCount: 1,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: [instanceId],
    },
  };
}

/**
 * 按最高品阶一键批量拆解背包中所有未穿戴、未锁定的装备实例（自动跳过锁定与更高品阶装备）。
 */
export function batchSalvageEquipmentByRarity(
  state: GameState,
  maxRarity: Exclude<EquipmentRarity, 'LEGENDARY' | 'RELIC'> = 'UNCOMMON',
): EngineActionOutcome<SalvageResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法批量拆解装备。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);

  const maxRank = getRarityRank(maxRarity);
  const toSalvage: EquipmentInstance[] = [];

  for (const instId of normalizedPlayer.bagEquipmentInstanceIds) {
    const inst = normalizedPlayer.equipmentInstances[instId];
    if (!inst || inst.locked) continue;
    if (getRarityRank(inst.rarity) <= maxRank) {
      toSalvage.push(inst);
    }
  }

  if (toSalvage.length === 0) {
    return {
      ok: false,
      reason: `背包中没有可拆解的未锁定「${getRarityConfig(maxRarity).label}」及以下装备。`,
      state,
      events: [],
    };
  }

  const salvageSet = new Set(toSalvage.map((i) => i.instanceId));
  let dustGained = 0;
  const nextMap = { ...normalizedPlayer.equipmentInstances };
  for (const inst of toSalvage) {
    dustGained += getRarityConfig(inst.rarity).salvageDust;
    delete nextMap[inst.instanceId];
  }
  const nextBagIds = normalizedPlayer.bagEquipmentInstanceIds.filter((id) => !salvageSet.has(id));
  const totalForgeDust = (normalizedPlayer.forgeDust ?? 0) + dustGained;

  const nextPlayer = syncPlayerEquipmentMirrors({
    ...normalizedPlayer,
    forgeDust: totalForgeDust,
    equipmentInstances: nextMap,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_SALVAGED',
    actor: 'PLAYER',
    message: `✨ 批量拆解 ${toSalvage.length} 件「${getRarityConfig(maxRarity).label}」及以下装备，共获得 ${dustGained} 点锻造星尘（当前 ${totalForgeDust}）。`,
    payload: {
      salvagedCount: toSalvage.length,
      maxRarity,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: Array.from(salvageSet),
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      salvagedCount: toSalvage.length,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: Array.from(salvageSet),
      maxRarity,
    },
  };
}
