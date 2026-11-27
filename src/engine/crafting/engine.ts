import {
  computePlayerStats,
  getConsumableById,
  getEquipmentById,
  getEquippedIdList,
  getMaterialById,
  getRecipeById,
  hasEquipment,
  hasRecipe,
  isEquipmentAllowedForClass,
} from '../data.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { addNpcAffinity, renderTemplateFromState } from '../narrative/index.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import type {
  EngineActionOutcome,
  EquipmentSlot,
  FactEvent,
  GameState,
  PlayerInventory,
  RecipeData,
} from '../types.ts';
import type { CraftResultMeta, CraftValidationResult, MissingIngredient } from './types.ts';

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
    const owned = Math.max(0, Math.floor(state.player.inventory.materials[ingredient.materialId] ?? 0));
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
 * 严格校验材料与铜币余额，杜绝负库存或负铜币。
 */
export function craftRecipe(
  state: GameState,
  recipeId: string,
): EngineActionOutcome<CraftResultMeta> {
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
  let nextEquipment = state.player.inventory.equipment;

  // 先严格扣除原料
  for (const ingredient of recipe.ingredients) {
    nextMaterials = adjustRecordCount(nextMaterials, ingredient.materialId, -ingredient.qty);
  }

  // 发放产出
  if (recipe.output.kind === 'EQUIPMENT') {
    nextEquipment = adjustRecordCount(nextEquipment, recipe.output.itemId, recipe.output.qty);
  } else if (recipe.output.kind === 'MATERIAL') {
    nextMaterials = adjustRecordCount(nextMaterials, recipe.output.materialId, recipe.output.qty);
  } else {
    nextConsumables = adjustRecordCount(
      nextConsumables,
      recipe.output.consumableId,
      recipe.output.qty,
    );
  }

  const nextCopper = state.player.copper - recipe.craftFee;
  if (nextCopper < 0) {
    return { ok: false, reason: '铜币余额不足。', state, events: [] };
  }

  const outputInfo = getRecipeOutputDisplay(recipe);
  const renderedCraft = renderTemplateFromState(state, 'blacksmith_craft', {
    itemName:
      outputInfo.outputQty > 1
        ? `${outputInfo.outputName}×${outputInfo.outputQty}`
        : outputInfo.outputName,
    craftFee: recipe.craftFee,
    playerName: state.player.name,
  });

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
      templateIndex: renderedCraft.templateIndex,
    },
  };

  const nextInventory: PlayerInventory = {
    materials: nextMaterials,
    consumables: nextConsumables,
    equipment: nextEquipment,
  };

  let nextState: GameState = {
    ...state,
    rng: renderedCraft.rng,
    narrative: renderedCraft.narrative,
    player: {
      ...state.player,
      copper: nextCopper,
      inventory: nextInventory,
    },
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
      outputName: outputInfo.outputName,
      outputQty: outputInfo.outputQty,
    },
  };
}

/**
 * 穿戴背包中的指定装备：校验职业限制与背包库存，自动替换同部位旧装备并重算属性上限。
 */
export function equipItem(state: GameState, equipmentId: string): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法更换装备。', state, events: [] };
  }

  if (!hasEquipment(equipmentId)) {
    return { ok: false, reason: `未知装备：${equipmentId}`, state, events: [] };
  }

  const equipment = getEquipmentById(equipmentId);
  if (!isEquipmentAllowedForClass(equipment, state.player.classId)) {
    return { ok: false, reason: `当前职业无法穿戴「${equipment.name}」。`, state, events: [] };
  }

  const owned = state.player.inventory.equipment[equipmentId] ?? 0;
  if (owned < 1) {
    return { ok: false, reason: `背包中没有未穿戴的「${equipment.name}」。`, state, events: [] };
  }

  let nextEquipmentBag = adjustRecordCount(state.player.inventory.equipment, equipmentId, -1);
  const previousEquippedId = state.player.equipped[equipment.slot];
  if (previousEquippedId) {
    nextEquipmentBag = adjustRecordCount(nextEquipmentBag, previousEquippedId, 1);
  }

  const nextEquipped = {
    ...state.player.equipped,
    [equipment.slot]: equipmentId,
  };

  const newStats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedIdList(nextEquipped),
  );
  const clampedHp = Math.min(state.player.hp, newStats.maxHp);
  const clampedEther = Math.min(state.player.ether, newStats.maxEther);

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: previousEquippedId
      ? `装备了「${equipment.name}」，换下的「${getEquipmentById(previousEquippedId).name}」已放回背包。`
      : `装备了「${equipment.name}」。`,
    payload: {
      action: 'EQUIP',
      slot: equipment.slot,
      equipmentId,
      replacedEquipmentId: previousEquippedId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: clampedHp,
        ether: clampedEther,
        equipped: nextEquipped,
        inventory: {
          ...state.player.inventory,
          equipment: nextEquipmentBag,
        },
      },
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
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法卸下装备。', state, events: [] };
  }

  const currentId = state.player.equipped[slot];
  if (!currentId) {
    return { ok: false, reason: '该装备槽位当前为空。', state, events: [] };
  }

  const equipment = getEquipmentById(currentId);
  const nextEquipmentBag = adjustRecordCount(state.player.inventory.equipment, currentId, 1);
  const nextEquipped = {
    ...state.player.equipped,
    [slot]: null,
  };

  const newStats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedIdList(nextEquipped),
  );
  const clampedHp = Math.min(state.player.hp, newStats.maxHp);
  const clampedEther = Math.min(state.player.ether, newStats.maxEther);

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: `卸下了「${equipment.name}」，已放回背包。`,
    payload: {
      action: 'UNEQUIP',
      slot,
      equipmentId: currentId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: clampedHp,
        ether: clampedEther,
        equipped: nextEquipped,
        inventory: {
          ...state.player.inventory,
          equipment: nextEquipmentBag,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}
