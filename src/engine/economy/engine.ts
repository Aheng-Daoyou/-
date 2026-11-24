import {
  CONSUMABLES_DATA,
  getConsumableById,
  getEquipmentById,
  getMaterialById,
  hasEquipment,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
} from '../data.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import type { EngineActionOutcome, FactEvent, GameState } from '../types.ts';
import type {
  ConsumableMarketQuote,
  MarketPriceContext,
  MaterialMarketQuote,
  TradeResultMeta,
} from './types.ts';

function normalizeMultiplier(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) {
    return 1.0;
  }
  return Math.max(
    MARKET_RULES_DATA.priceMultiplierMin,
    Math.min(MARKET_RULES_DATA.priceMultiplierMax, raw),
  );
}

function getDailyLimitForMaterial(materialId: string): number | null {
  const found = MARKET_RULES_DATA.shopDailyStock.materials.find(
    (entry) => entry.materialId === materialId,
  );
  return found ? found.dailyLimit : null;
}

function getDailyLimitForConsumable(consumableId: string): number | null {
  const found = MARKET_RULES_DATA.shopDailyStock.consumables.find(
    (entry) => entry.consumableId === consumableId,
  );
  return found ? found.dailyLimit : null;
}

function getPurchasedCountToday(
  state: GameState,
  kind: 'MATERIAL' | 'CONSUMABLE',
  itemId: string,
): number {
  if (state.world.shopDailyPurchased.day !== state.world.day) {
    return 0;
  }
  const bucket =
    kind === 'MATERIAL'
      ? state.world.shopDailyPurchased.materials
      : state.world.shopDailyPurchased.consumables;
  return Math.max(0, Math.floor(bucket[itemId] ?? 0));
}

export function getMaterialBuyPrice(
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const mat = getMaterialById(materialId);
  const multiplier = normalizeMultiplier(priceContext?.materialMultipliers?.[materialId]);
  return Math.max(1, Math.round(mat.basePrice * multiplier));
}

export function getMaterialSellPrice(
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getMaterialBuyPrice(materialId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

export function getConsumableBuyPrice(
  consumableId: string,
  priceContext?: MarketPriceContext,
): number {
  const cons = getConsumableById(consumableId);
  const multiplier = normalizeMultiplier(priceContext?.consumableMultipliers?.[consumableId]);
  return Math.max(1, Math.round(cons.basePrice * multiplier));
}

export function getConsumableSellPrice(
  consumableId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getConsumableBuyPrice(consumableId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

export function getEquipmentSellPrice(equipmentId: string): number {
  const eq = getEquipmentById(equipmentId);
  return Math.max(1, Math.floor(eq.sellPrice));
}

export function getMaterialMarketQuotes(
  state: GameState,
  priceContext?: MarketPriceContext,
): readonly MaterialMarketQuote[] {
  return MATERIALS_DATA.map((mat) => {
    const multiplier = normalizeMultiplier(priceContext?.materialMultipliers?.[mat.id]);
    const buyPrice = Math.max(1, Math.round(mat.basePrice * multiplier));
    const sellPrice = Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
    const dailyLimit = getDailyLimitForMaterial(mat.id);
    const remainingStock =
      dailyLimit === null
        ? null
        : Math.max(0, dailyLimit - getPurchasedCountToday(state, 'MATERIAL', mat.id));
    return {
      materialId: mat.id,
      name: mat.name,
      rarityLabel: mat.rarityLabel,
      cycle: mat.cycle,
      basePrice: mat.basePrice,
      multiplier,
      buyPrice,
      sellPrice,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
    };
  });
}

export function getConsumableMarketQuotes(
  state: GameState,
  priceContext?: MarketPriceContext,
): readonly ConsumableMarketQuote[] {
  return CONSUMABLES_DATA.map((cons) => {
    const multiplier = normalizeMultiplier(priceContext?.consumableMultipliers?.[cons.id]);
    const buyPrice = Math.max(1, Math.round(cons.basePrice * multiplier));
    const sellPrice = Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
    const dailyLimit = getDailyLimitForConsumable(cons.id);
    const remainingStock =
      dailyLimit === null
        ? null
        : Math.max(0, dailyLimit - getPurchasedCountToday(state, 'CONSUMABLE', cons.id));
    return {
      consumableId: cons.id,
      name: cons.name,
      rarityLabel: cons.rarityLabel,
      basePrice: cons.basePrice,
      multiplier,
      buyPrice,
      sellPrice,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
    };
  });
}

/**
 * 在金色天平商行买入限量材料（如精炼铁锭）。
 */
export function buyMaterialFromShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '购买数量必须为正整数。', state, events: [] };
  }

  let mat;
  try {
    mat = getMaterialById(materialId);
  } catch {
    return { ok: false, reason: `未知材料：${materialId}`, state, events: [] };
  }

  const dailyLimit = getDailyLimitForMaterial(materialId);
  if (dailyLimit === null) {
    return {
      ok: false,
      reason: `商行不常驻出售「${mat.name}」，请通过野外狩猎、采集或铁匠铺加工获取。`,
      state,
      events: [],
    };
  }

  const purchasedToday = getPurchasedCountToday(state, 'MATERIAL', materialId);
  const remaining = Math.max(0, dailyLimit - purchasedToday);
  if (safeQty > remaining) {
    return {
      ok: false,
      reason: `「${mat.name}」今日商行库存仅剩 ${remaining} 件，次日清晨补货。`,
      state,
      events: [],
    };
  }

  const unitPrice = getMaterialBuyPrice(materialId, priceContext);
  const totalCopper = unitPrice * safeQty;
  if (state.player.copper < totalCopper) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${totalCopper} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const nextMaterials = adjustRecordCount(state.player.inventory.materials, materialId, safeQty);
  const basePurchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? state.world.shopDailyPurchased
      : { day: state.world.day, materials: {}, consumables: {} };

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行购入「${mat.name}」×${safeQty}，花费 ${totalCopper} 铜币（单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'MATERIAL',
      itemId: materialId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: state.player.copper - totalCopper,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
    world: {
      ...state.world,
      shopDailyPurchased: {
        ...basePurchased,
        materials: {
          ...basePurchased.materials,
          [materialId]: purchasedToday + safeQty,
        },
      },
    },
  };
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...synced.events],
    meta: {
      direction: 'BUY',
      itemKind: 'MATERIAL',
      itemId: materialId,
      itemName: mat.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 在金色天平商行买入基础补给（消耗品）。
 */
export function buyConsumableFromShop(
  state: GameState,
  consumableId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '购买数量必须为正整数。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  const dailyLimit = getDailyLimitForConsumable(consumableId);
  if (dailyLimit === null) {
    return { ok: false, reason: `商行暂不出售「${cons.name}」。`, state, events: [] };
  }

  const purchasedToday = getPurchasedCountToday(state, 'CONSUMABLE', consumableId);
  const remaining = Math.max(0, dailyLimit - purchasedToday);
  if (safeQty > remaining) {
    return {
      ok: false,
      reason: `「${cons.name}」今日补给库存仅剩 ${remaining} 件，次日清晨补货。`,
      state,
      events: [],
    };
  }

  const unitPrice = getConsumableBuyPrice(consumableId, priceContext);
  const totalCopper = unitPrice * safeQty;
  if (state.player.copper < totalCopper) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${totalCopper} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const nextConsumables = adjustRecordCount(
    state.player.inventory.consumables,
    consumableId,
    safeQty,
  );
  const basePurchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? state.world.shopDailyPurchased
      : { day: state.world.day, materials: {}, consumables: {} };

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行购入补给「${cons.name}」×${safeQty}，花费 ${totalCopper} 铜币（单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper - totalCopper,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
      world: {
        ...state.world,
        shopDailyPurchased: {
          ...basePurchased,
          consumables: {
            ...basePurchased.consumables,
            [consumableId]: purchasedToday + safeQty,
          },
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      itemName: cons.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中的材料（固定 50% 收购价，预留 M4 乘数接口）。
 */
export function sellMaterialToShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  let mat;
  try {
    mat = getMaterialById(materialId);
  } catch {
    return { ok: false, reason: `未知材料：${materialId}`, state, events: [] };
  }

  const owned = state.player.inventory.materials[materialId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中「${mat.name}」数量不足（当前 ${owned}，尝试出售 ${safeQty}）。`,
      state,
      events: [],
    };
  }

  const unitPrice = getMaterialSellPrice(materialId, priceContext);
  const totalCopper = unitPrice * safeQty;
  const nextMaterials = adjustRecordCount(state.player.inventory.materials, materialId, -safeQty);

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售「${mat.name}」×${safeQty}，收回 ${totalCopper} 铜币（收购单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'MATERIAL',
      itemId: materialId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: state.player.copper + totalCopper,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
  };
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...synced.events],
    meta: {
      direction: 'SELL',
      itemKind: 'MATERIAL',
      itemId: materialId,
      itemName: mat.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中的消耗品。
 */
export function sellConsumableToShop(
  state: GameState,
  consumableId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  const owned = state.player.inventory.consumables[consumableId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中「${cons.name}」数量不足（当前 ${owned}）。`,
      state,
      events: [],
    };
  }

  const unitPrice = getConsumableSellPrice(consumableId, priceContext);
  const totalCopper = unitPrice * safeQty;
  const nextConsumables = adjustRecordCount(
    state.player.inventory.consumables,
    consumableId,
    -safeQty,
  );

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售「${cons.name}」×${safeQty}，收回 ${totalCopper} 铜币。`,
    payload: {
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper + totalCopper,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      direction: 'SELL',
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      itemName: cons.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中未穿戴的装备。
 */
export function sellEquipmentToShop(
  state: GameState,
  equipmentId: string,
  qty = 1,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }
  if (!hasEquipment(equipmentId)) {
    return { ok: false, reason: `未知装备：${equipmentId}`, state, events: [] };
  }

  const eq = getEquipmentById(equipmentId);
  const owned = state.player.inventory.equipment[equipmentId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中未穿戴的「${eq.name}」数量不足（当前 ${owned}）。`,
      state,
      events: [],
    };
  }

  const unitPrice = getEquipmentSellPrice(equipmentId);
  const totalCopper = unitPrice * safeQty;
  const nextEquipment = adjustRecordCount(state.player.inventory.equipment, equipmentId, -safeQty);

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售装备「${eq.name}」×${safeQty}，收回 ${totalCopper} 铜币。`,
    payload: {
      itemKind: 'EQUIPMENT',
      itemId: equipmentId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper + totalCopper,
        inventory: {
          ...state.player.inventory,
          equipment: nextEquipment,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      direction: 'SELL',
      itemKind: 'EQUIPMENT',
      itemId: equipmentId,
      itemName: eq.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}
