import {
  CONSUMABLES_DATA,
  getConsumableById,
  getEquipmentById,
  getFactionById,
  getMaterialById,
  getRegionById,
  hasEquipment,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  MONSTERS_DATA,
  RARITY_RULES_DATA,
  RECIPES_DATA,
} from '../data.ts';
import {
  getRegionPrimaryTradeEdgeId,
  type RegionEcologyState,
} from '../ecology/index.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  ensureInventoryEquipmentMaterialized,
  formatInstanceDisplayName,
  generateDailyShopEquipmentOffers,
  makeEquipmentInstanceId,
  resolveBagEquipmentInstanceId,
  rollMysteryBoxEquipment,
  syncPlayerEquipmentMirrors,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { meetsFactionRank } from '../progression/factions.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import { createRngState, type RngState } from '../rng.ts';
import type {
  EdgeStatus,
  EngineActionOutcome,
  EquipmentInstance,
  FactEvent,
  GameState,
} from '../types.ts';
import type {
  ConsumableMarketQuote,
  MarketPriceContext,
  MarketState,
  MaterialMarketQuote,
  MaterialMarketState,
  PriceTrend,
  TradeResultMeta,
} from './types.ts';

export const HAZARD_EVENT_MULTIPLIER = 1.12;
export const BOUNTIFUL_EVENT_MULTIPLIER = 0.9;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeMultiplier(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) {
    return 1.0;
  }
  return clamp(
    raw,
    MARKET_RULES_DATA.priceMultiplierMin,
    MARKET_RULES_DATA.priceMultiplierMax,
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

export interface MarketRefreshOptions {
  readonly maxTier?: 1 | 2 | 3;
  readonly playerClassId?: string;
  readonly rng?: RngState;
}

/**
 * 根据玩家等级与已探访区域共同判定商行可刷出的装备阶位，防止 Lv.1 零战斗跑图提前解锁 T3 终局池。
 */
export function resolveUnlockedEquipmentTier(state: Pick<GameState, 'player' | 'visitedNodeIds'>): 1 | 2 | 3 {
  const visited = state.visitedNodeIds ?? [];
  const level = state.player.level;
  if (
    level >= 7 ||
    (level >= 6 && visited.some((id) => id.startsWith('frost_')))
  ) {
    return 3;
  }
  if (
    level >= 4 ||
    (level >= 3 && visited.some((id) => id.startsWith('gorge_')))
  ) {
    return 2;
  }
  return 1;
}

/**
 * 读取指定阶位「尘封铁箱」盲盒价格（严格大于该阶位装备池最高回收价，杜绝倒卖套利）。
 */
export function getMysteryBoxPriceForTier(tier: 1 | 2 | 3): number {
  return RARITY_RULES_DATA.shopMysteryBoxPriceByTier[String(tier) as '1' | '2' | '3'] ?? 460;
}

/**
 * 创建开局默认第 1 日行市状态：所有材料处于 1.00x 基准价，商行每日限量补满，并生成当日精选装备货架。
 */
export function createInitialMarketState(
  day = 1,
  options?: MarketRefreshOptions,
): MarketState {
  const materials: Record<string, MaterialMarketState> = {};
  for (const mat of MATERIALS_DATA) {
    materials[mat.id] = {
      materialId: mat.id,
      currentPrice: mat.basePrice,
      previousPrice: mat.basePrice,
      multiplier: 1.0,
      supplyFactor: 1.0,
      eventMultiplier: 1.0,
      trend: 'FLAT',
      changeFromBasePct: 0,
      changeFromYesterdayPct: 0,
      blockaded: false,
      hazard: false,
    };
  }

  const materialStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
    materialStock[entry.materialId] = entry.dailyLimit;
  }

  const consumableStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
    consumableStock[entry.consumableId] = entry.dailyLimit;
  }

  const shopRng = options?.rng ?? createRngState(`kalain-shop-d${day}-${options?.playerClassId ?? 'any'}`);
  const [dailyEquipmentOffers] = generateDailyShopEquipmentOffers(
    day,
    options?.maxTier ?? 1,
    options?.playerClassId,
    shopRng,
  );

  return {
    lastUpdatedDay: day,
    materials,
    materialStock,
    consumableStock,
    dailyEquipmentOffers,
    mysteryBoxRemaining: RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
  };
}

/**
 * 确定每种材料受其产地生态位哪一层密度驱动供给系数：
 * - 仅由中层掠食者掉落的材料：追踪 predator 密度
 * - 仅由精英掉落的材料：追踪 apex（与 prey 混合，避免长期 0 锁死）
 * - 领主核心材料：追踪 lord 与 prey 均值
 * - 其余基础/采集/熔炼材料：追踪 prey（底层与资源供给）密度
 */
function resolveOriginSupplyDensity(
  materialId: string,
  eco: RegionEcologyState | undefined,
): number {
  if (!eco) {
    return MARKET_RULES_DATA.supplyFactor.baselineDensity;
  }

  const isSmelted = RECIPES_DATA.some((recipe) => recipe.category === 'SMELTING'
    && recipe.output.kind === 'MATERIAL' && recipe.output.materialId === materialId);
  if (isSmelted) return eco.density.prey;

  const droppingMonsters = MONSTERS_DATA.filter(
    (m) =>
      m.loot.slotA.some((s) => s.materialId === materialId) ||
      m.loot.slotB.entries.some((s) => s.materialId === materialId) ||
      m.loot.slotC.some((s) => s.materialId === materialId),
  );

  const niches = new Set(droppingMonsters.map((m) => m.niche));
  if (niches.size === 1 && niches.has('PREDATOR')) {
    return eco.density.predator;
  }
  if (niches.size === 1 && niches.has('APEX')) {
    // 精英处于冷却时 apex=0 会体现稀缺，存活时随 apex 与 prey 联动
    return Math.round((eco.density.apex + eco.density.prey) / 2);
  }
  if (niches.size === 1 && niches.has('LORD')) {
    return Math.round(eco.density.prey * 0.6 + (eco.density.lord > 0 ? 40 : 65) * 0.4);
  }
  return eco.density.prey;
}

/**
 * 计算单日动态市价并严格钳制：
 * 1. 总区间严格处于 [priceMultiplierMin (0.65), priceMultiplierMax (2.10)]（含整数取整校验）
 * 2. 单日波幅严格 <= maxDailyPriceChangeRatio (±15%)（含整数取整校验）
 * 3. 产地道路 BLOCKED 时停补库存并叠加 blockadeEventMultiplier (1.30x)
 */
export function refreshDailyMarket(
  prevMarket: MarketState,
  ecology: Readonly<Record<string, RegionEcologyState>>,
  edgeStatuses: Readonly<Record<string, EdgeStatus>>,
  day: number,
  options?: MarketRefreshOptions,
): { readonly market: MarketState; readonly events: readonly FactEvent[]; readonly rng?: RngState } {
  const {
    priceMultiplierMin,
    priceMultiplierMax,
    maxDailyPriceChangeRatio,
    supplyFactor: supplyRule,
    blockadeEventMultiplier,
  } = MARKET_RULES_DATA;

  const nextMaterials: Record<string, MaterialMarketState> = {};
  let notableMover: { name: string; price: number; pct: number } | null = null;

  for (const mat of MATERIALS_DATA) {
    const prevEntry = prevMarket.materials[mat.id];
    const prevPrice = prevEntry?.currentPrice ?? mat.basePrice;
    const prevMult = prevEntry?.multiplier ?? 1.0;

    const eco = ecology[mat.originRegionId];
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    const blockaded = roadStatus === 'BLOCKED';
    const hazard = roadStatus === 'HAZARD';

    const originDensity = resolveOriginSupplyDensity(mat.id, eco);
    const supplyFactor = clamp(
      1.0 + (supplyRule.baselineDensity - originDensity) * supplyRule.slope,
      supplyRule.minFactor,
      supplyRule.maxFactor,
    );

    let eventMultiplier = 1.0;
    if (blockaded) {
      eventMultiplier = blockadeEventMultiplier;
    } else if (hazard) {
      eventMultiplier = HAZARD_EVENT_MULTIPLIER;
    } else if ((eco?.bountifulDaysLeft ?? 0) > 0) {
      eventMultiplier = BOUNTIFUL_EVENT_MULTIPLIER;
    }

    // 目标乘数严格限制在 [0.65, 2.10]
    const rawTargetMult = clamp(
      supplyFactor * eventMultiplier,
      priceMultiplierMin,
      priceMultiplierMax,
    );

    // 乘数单日波幅钳制 ±15%
    const minMultStep = Math.max(priceMultiplierMin, prevMult * (1 - maxDailyPriceChangeRatio));
    const maxMultStep = Math.min(priceMultiplierMax, prevMult * (1 + maxDailyPriceChangeRatio));
    const steppedMult = clamp(rawTargetMult, minMultStep, maxMultStep);

    // 整数铜币双重边界锁：保证整数价格本身也严格满足 [0.65x, 2.10x] 与单日波幅 <= 15%
    const absMinCopper = Math.max(1, Math.ceil(mat.basePrice * priceMultiplierMin));
    const absMaxCopper = Math.max(absMinCopper, Math.floor(mat.basePrice * priceMultiplierMax));
    const stepMinCopper = Math.max(
      absMinCopper,
      Math.ceil(prevPrice * (1 - maxDailyPriceChangeRatio)),
    );
    const stepMaxCopper = Math.min(
      absMaxCopper,
      Math.floor(prevPrice * (1 + maxDailyPriceChangeRatio)),
    );

    const lowBound = Math.min(stepMinCopper, stepMaxCopper);
    const highBound = Math.max(stepMinCopper, stepMaxCopper);
    const currentPrice = clamp(Math.round(mat.basePrice * steppedMult), lowBound, highBound);

    const effectiveMultiplier = Number((currentPrice / mat.basePrice).toFixed(4));
    const trend: PriceTrend =
      currentPrice > prevPrice ? 'UP' : currentPrice < prevPrice ? 'DOWN' : 'FLAT';
    const changeFromBasePct = Math.round(((currentPrice - mat.basePrice) / mat.basePrice) * 100);
    const changeFromYesterdayPct = Math.round(((currentPrice - prevPrice) / Math.max(1, prevPrice)) * 100);

    nextMaterials[mat.id] = {
      materialId: mat.id,
      currentPrice,
      previousPrice: prevPrice,
      multiplier: effectiveMultiplier,
      supplyFactor: Number(supplyFactor.toFixed(4)),
      eventMultiplier: Number(eventMultiplier.toFixed(4)),
      trend,
      changeFromBasePct,
      changeFromYesterdayPct,
      blockaded,
      hazard,
    };

    if (!notableMover || Math.abs(changeFromYesterdayPct) > Math.abs(notableMover.pct)) {
      notableMover = { name: mat.name, price: currentPrice, pct: changeFromYesterdayPct };
    }
  }

  // 刷新商行每日限量库存：产地道路 BLOCKED 时停补对应特产库存（置 0）
  const nextMaterialStock: Record<string, number> = {};
  const haltedNames: string[] = [];
  for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
    const mat = getMaterialById(entry.materialId);
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    if (roadStatus === 'BLOCKED') {
      nextMaterialStock[entry.materialId] = 0;
      haltedNames.push(mat.name);
    } else {
      nextMaterialStock[entry.materialId] = entry.dailyLimit;
    }
  }

  // 补给消耗品每日清晨正常补齐，避免玩家无药可买造成卡死
  const nextConsumableStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
    nextConsumableStock[entry.consumableId] = entry.dailyLimit;
  }

  const events: FactEvent[] = [];
  const moverDesc =
    notableMover && notableMover.pct !== 0
      ? `波动最显：「${notableMover.name}」${notableMover.price} 铜（较昨日 ${notableMover.pct > 0 ? '+' : ''}${notableMover.pct}%）`
      : '整体行市平稳';
  const haltedDesc =
    haltedNames.length > 0 ? `；因产地封路，${haltedNames.join('、')}今日停补库存` : '';

  events.push({
    turn: 0,
    type: 'MARKET_PRICES_UPDATED',
    actor: 'SYSTEM',
    message: `【金色天平商行】第 ${day} 日清晨行市已挂牌（${moverDesc}${haltedDesc}）。`,
    payload: {
      day,
      haltedMaterials: haltedNames,
      notableMover,
    },
  });

  const shopRng =
    options?.rng ?? createRngState(`kalain-shop-d${day}-${options?.playerClassId ?? 'any'}`);
  const [dailyEquipmentOffers, nextRng] = generateDailyShopEquipmentOffers(
    day,
    options?.maxTier ?? 1,
    options?.playerClassId,
    shopRng,
  );

  return {
    market: {
      lastUpdatedDay: day,
      materials: nextMaterials,
      materialStock: nextMaterialStock,
      consumableStock: nextConsumableStock,
      dailyEquipmentOffers,
      mysteryBoxRemaining: RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
    },
    events,
    rng: options?.rng ? nextRng : undefined,
  };
}

export interface GoldenScalesTradePerks {
  readonly active: boolean;
  readonly buyDiscountRatio: number;
  readonly sellBonusRatio: number;
}

/**
 * 读取金色天平商联「天平特使」（白银声望）实时买卖费率加成。
 */
export function getGoldenScalesTradePerks(
  state: Pick<GameState, 'reputation'>,
): GoldenScalesTradePerks {
  const active = meetsFactionRank(
    'faction_golden_scales',
    state.reputation['faction_golden_scales'] ?? 0,
    'SILVER',
  );
  if (!active) {
    return { active: false, buyDiscountRatio: 0, sellBonusRatio: 0 };
  }
  const perks = getFactionById('faction_golden_scales').perks;
  return {
    active: true,
    buyDiscountRatio: Math.max(0, Math.min(0.3, perks['buyDiscountRatio'] ?? 0.1)),
    sellBonusRatio: Math.max(0, Math.min(0.3, perks['sellBonusRatio'] ?? 0.1)),
  };
}

function getCraftOutputAntiArbitrageSellCap(
  outputKind: 'MATERIAL' | 'CONSUMABLE',
  outputId: string,
  buyDiscountRatio: number,
): number | null {
  let minCap: number | null = null;
  for (const recipe of RECIPES_DATA) {
    if (recipe.output.kind === 'EQUIPMENT') continue;
    const matches =
      (outputKind === 'MATERIAL' &&
        recipe.output.kind === 'MATERIAL' &&
        recipe.output.materialId === outputId) ||
      (outputKind === 'CONSUMABLE' &&
        recipe.output.kind === 'CONSUMABLE' &&
        recipe.output.consumableId === outputId);
    if (!matches) continue;

    let minIngredientCost = 0;
    for (const ing of recipe.ingredients) {
      const mat = getMaterialById(ing.materialId);
      const minUnit = Math.max(
        1,
        Math.round(
          Math.ceil(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMin) * (1 - buyDiscountRatio),
        ),
      );
      minIngredientCost += minUnit * ing.qty;
    }
    const perOutputFloor = (minIngredientCost + recipe.craftFee) / Math.max(1, recipe.output.qty);
    const safeUnitSellCap = Math.max(1, Math.floor(perOutputFloor - 1e-6) - 1);
    if (safeUnitSellCap * recipe.output.qty >= minIngredientCost + recipe.craftFee) {
      continue;
    }
    minCap = minCap === null ? safeUnitSellCap : Math.min(minCap, safeUnitSellCap);
  }
  return minCap;
}

function applyGoldenScalesBuyDiscount(baseBuyPrice: number, state: Pick<GameState, 'reputation'>): number {
  const perks = getGoldenScalesTradePerks(state);
  if (!perks.active || perks.buyDiscountRatio <= 0) {
    return baseBuyPrice;
  }
  return Math.max(1, Math.round(baseBuyPrice * (1 - perks.buyDiscountRatio)));
}

function applyGoldenScalesSellBonus(
  baseSellPrice: number,
  outputKind: 'MATERIAL' | 'CONSUMABLE',
  outputId: string,
  state: Pick<GameState, 'reputation'>,
): number {
  const perks = getGoldenScalesTradePerks(state);
  if (!perks.active || perks.sellBonusRatio <= 0) {
    return baseSellPrice;
  }
  const boosted = Math.max(1, Math.floor(baseSellPrice * (1 + perks.sellBonusRatio)));
  const cap = getCraftOutputAntiArbitrageSellCap(outputKind, outputId, perks.buyDiscountRatio);
  if (cap !== null) {
    return Math.max(baseSellPrice, Math.min(boosted, cap));
  }
  return boosted;
}

export function getPlayerMaterialTradePrices(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): { readonly buyPrice: number; readonly sellPrice: number; readonly baseBuyPrice: number; readonly baseSellPrice: number } {
  const baseBuyPrice = getEffectiveMaterialBuyPriceFromState(state, materialId, priceContext);
  const baseSellPrice = getEffectiveMaterialSellPriceFromState(state, materialId, priceContext);
  return {
    baseBuyPrice,
    baseSellPrice,
    buyPrice: applyGoldenScalesBuyDiscount(baseBuyPrice, state),
    sellPrice: applyGoldenScalesSellBonus(baseSellPrice, 'MATERIAL', materialId, state),
  };
}

export function getPlayerConsumableTradePrices(
  state: Pick<GameState, 'reputation'>,
  consumableId: string,
  priceContext?: MarketPriceContext,
): { readonly buyPrice: number; readonly sellPrice: number; readonly baseBuyPrice: number; readonly baseSellPrice: number } {
  const baseBuyPrice = getConsumableBuyPrice(consumableId, priceContext);
  const baseSellPrice = getConsumableSellPrice(consumableId, priceContext);
  return {
    baseBuyPrice,
    baseSellPrice,
    buyPrice: applyGoldenScalesBuyDiscount(baseBuyPrice, state),
    sellPrice: applyGoldenScalesSellBonus(baseSellPrice, 'CONSUMABLE', consumableId, state),
  };
}

export function getPlayerFeaturedEquipmentPrice(
  state: Pick<GameState, 'reputation'>,
  baseOfferPrice: number,
): number {
  return applyGoldenScalesBuyDiscount(baseOfferPrice, state);
}

function getEffectiveMaterialBuyPriceFromState(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  if (priceContext?.materialMultipliers?.[materialId] !== undefined) {
    return getMaterialBuyPrice(materialId, priceContext);
  }
  const entry = state.market.materials[materialId];
  if (entry) {
    return entry.currentPrice;
  }
  return getMaterialBuyPrice(materialId, priceContext);
}

function getEffectiveMaterialSellPriceFromState(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getEffectiveMaterialBuyPriceFromState(state, materialId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

function getRemainingMaterialStock(state: GameState, materialId: string): number | null {
  const dailyLimit = getDailyLimitForMaterial(materialId);
  if (dailyLimit === null) {
    return null;
  }
  const explicitStock = state.market.materialStock[materialId];
  if (explicitStock !== undefined) {
    return Math.max(0, Math.floor(explicitStock));
  }
  const purchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? Math.max(0, Math.floor(state.world.shopDailyPurchased.materials[materialId] ?? 0))
      : 0;
  return Math.max(0, dailyLimit - purchased);
}

function getRemainingConsumableStock(state: GameState, consumableId: string): number | null {
  const dailyLimit = getDailyLimitForConsumable(consumableId);
  if (dailyLimit === null) {
    return null;
  }
  const explicitStock = state.market.consumableStock[consumableId];
  if (explicitStock !== undefined) {
    return Math.max(0, Math.floor(explicitStock));
  }
  const purchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? Math.max(0, Math.floor(state.world.shopDailyPurchased.consumables[consumableId] ?? 0))
      : 0;
  return Math.max(0, dailyLimit - purchased);
}

export function getMaterialBuyPrice(
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const mat = getMaterialById(materialId);
  const multiplier = normalizeMultiplier(priceContext?.materialMultipliers?.[materialId]);
  const absMin = Math.max(1, Math.ceil(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMin));
  const absMax = Math.max(absMin, Math.floor(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMax));
  return clamp(Math.round(mat.basePrice * multiplier), absMin, absMax);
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
    const marketEntry = state.market.materials[mat.id];
    const originRegion = getRegionById(mat.originRegionId);
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    const blockaded = marketEntry?.blockaded ?? roadStatus === 'BLOCKED';
    const hazard = marketEntry?.hazard ?? roadStatus === 'HAZARD';

    const { baseBuyPrice: buyPrice, baseSellPrice: sellPrice, buyPrice: playerBuyPrice, sellPrice: playerSellPrice } =
      getPlayerMaterialTradePrices(state, mat.id, priceContext);
    const previousPrice = marketEntry?.previousPrice ?? mat.basePrice;
    const multiplier = Number((buyPrice / mat.basePrice).toFixed(4));
    const trend: PriceTrend =
      buyPrice > previousPrice ? 'UP' : buyPrice < previousPrice ? 'DOWN' : 'FLAT';
    const changeFromBasePct = Math.round(((buyPrice - mat.basePrice) / mat.basePrice) * 100);
    const changeFromYesterdayPct = Math.round(
      ((buyPrice - previousPrice) / Math.max(1, previousPrice)) * 100,
    );

    const dailyLimit = getDailyLimitForMaterial(mat.id);
    const remainingStock = getRemainingMaterialStock(state, mat.id);
    const stockHaltedByBlockade = dailyLimit !== null && blockaded && (remainingStock ?? 0) === 0;

    let stockStatusLabel: string;
    if (dailyLimit !== null) {
      if (stockHaltedByBlockade) {
        stockStatusLabel = '封路断货';
      } else if ((remainingStock ?? 0) <= 0) {
        stockStatusLabel = '今日售罄';
      } else {
        stockStatusLabel = `限量 ${remainingStock}/${dailyLimit}`;
      }
    } else if (blockaded) {
      stockStatusLabel = '封路外运受阻';
    } else if (hazard) {
      stockStatusLabel = '商路警戒';
    } else {
      stockStatusLabel = '野外/加工';
    }

    return {
      materialId: mat.id,
      name: mat.name,
      rarityLabel: mat.rarityLabel,
      cycle: mat.cycle,
      originRegionId: mat.originRegionId,
      originRegionName: originRegion.name,
      basePrice: mat.basePrice,
      previousPrice,
      multiplier,
      buyPrice,
      sellPrice,
      playerBuyPrice,
      playerSellPrice,
      trend,
      changeFromBasePct,
      changeFromYesterdayPct,
      blockaded,
      hazard,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
      stockHaltedByBlockade,
      stockStatusLabel,
    };
  });
}

export function getConsumableMarketQuotes(
  state: GameState,
  priceContext?: MarketPriceContext,
): readonly ConsumableMarketQuote[] {
  return CONSUMABLES_DATA.map((cons) => {
    const multiplier = normalizeMultiplier(priceContext?.consumableMultipliers?.[cons.id]);
    const { baseBuyPrice: buyPrice, baseSellPrice: sellPrice, buyPrice: playerBuyPrice, sellPrice: playerSellPrice } =
      getPlayerConsumableTradePrices(state, cons.id, priceContext);
    const dailyLimit = getDailyLimitForConsumable(cons.id);
    const remainingStock = getRemainingConsumableStock(state, cons.id);
    return {
      consumableId: cons.id,
      name: cons.name,
      rarityLabel: cons.rarityLabel,
      basePrice: cons.basePrice,
      multiplier,
      buyPrice,
      sellPrice,
      playerBuyPrice,
      playerSellPrice,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
    };
  });
}

/**
 * 在金色天平商行买入限量材料（如精炼铁锭），受动态市价与产地封路断货约束。
 */
export function buyMaterialFromShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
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

  const remaining = getRemainingMaterialStock(state, materialId) ?? 0;
  if (safeQty > remaining) {
    const marketEntry = state.market.materials[materialId];
    const reason =
      marketEntry?.blockaded && remaining === 0
        ? `产地商路封锁，「${mat.name}」今日商行库存停补断货，请先疏通商路。`
        : `「${mat.name}」今日商行库存仅剩 ${remaining} 件，次日清晨补货。`;
    return {
      ok: false,
      reason,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerMaterialTradePrices(state, materialId, priceContext).buyPrice;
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
  const prevPurchasedToday = Math.max(0, Math.floor(basePurchased.materials[materialId] ?? 0));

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
          [materialId]: prevPurchasedToday + safeQty,
        },
      },
    },
    market: {
      ...state.market,
      materialStock: {
        ...state.market.materialStock,
        [materialId]: Math.max(0, remaining - safeQty),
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
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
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

  const remaining = getRemainingConsumableStock(state, consumableId) ?? 0;
  if (safeQty > remaining) {
    return {
      ok: false,
      reason: `「${cons.name}」今日补给库存仅剩 ${remaining} 件，次日清晨补货。`,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerConsumableTradePrices(state, consumableId, priceContext).buyPrice;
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
  const prevPurchasedToday = Math.max(0, Math.floor(basePurchased.consumables[consumableId] ?? 0));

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
            [consumableId]: prevPurchasedToday + safeQty,
          },
        },
      },
      market: {
        ...state.market,
        consumableStock: {
          ...state.market.consumableStock,
          [consumableId]: Math.max(0, remaining - safeQty),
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
 * 向商行出售背包中的材料（固定当前市价 50% 收购价）。
 */
export function sellMaterialToShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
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

  const unitPrice = getPlayerMaterialTradePrices(state, materialId, priceContext).sellPrice;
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
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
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

  const unitPrice = getPlayerConsumableTradePrices(state, consumableId, priceContext).sellPrice;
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
 * 向商行出售背包中未穿戴且未锁定的装备（支持传入精确 instanceId 或旧版模板 templateId）。
 * 回收价严格锚定底材 sellPrice（basePrice * 0.50），绝不因品阶或词条抬高回收铜币，严防套利。
 */
export function sellEquipmentToShop(
  state: GameState,
  idOrInstanceId: string,
  qty = 1,
): EngineActionOutcome<TradeResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);
  const instances = normalizedPlayer.equipmentInstances ?? {};
  const bagIds = normalizedPlayer.bagEquipmentInstanceIds ?? [];

  // 情况 1：精确按 instanceId 出售单件
  if (bagIds.includes(idOrInstanceId) && instances[idOrInstanceId]) {
    if (safeQty > 1) {
      return { ok: false, reason: '独立装备实例每次只能出售 1 件。', state, events: [] };
    }
    const inst = instances[idOrInstanceId]!;
    if (inst.locked) {
      return {
        ok: false,
        reason: `「${formatInstanceDisplayName(inst)}」处于锁定状态，请先解锁再出售。`,
        state,
        events: [],
      };
    }
    const eq = getEquipmentById(inst.templateId);
    const unitPrice = getEquipmentSellPrice(eq.itemId);
    const nextMap = { ...instances };
    delete nextMap[inst.instanceId];
    const nextBagIds = bagIds.filter((id) => id !== inst.instanceId);
    const nextPlayer = syncPlayerEquipmentMirrors({
      ...normalizedPlayer,
      copper: normalizedPlayer.copper + unitPrice,
      equipmentInstances: nextMap,
      bagEquipmentInstanceIds: nextBagIds,
    });
    const displayName = formatInstanceDisplayName(inst);
    const event: FactEvent = {
      turn: 0,
      type: 'MARKET_SELL',
      actor: 'PLAYER',
      message: `向商行出售装备「${displayName}」，收回 ${unitPrice} 铜币。`,
      payload: {
        itemKind: 'EQUIPMENT',
        itemId: eq.itemId,
        instanceId: inst.instanceId,
        qty: 1,
        unitPrice,
        totalCopper: unitPrice,
      },
    };
    return {
      ok: true,
      state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
      events: [event],
      meta: {
        direction: 'SELL',
        itemKind: 'EQUIPMENT',
        itemId: eq.itemId,
        itemName: displayName,
        qty: 1,
        unitPrice,
        totalCopper: unitPrice,
        instance: inst,
      },
    };
  }

  // 情况 2：按模板 templateId 出售（兼容旧调用与批量测试）
  if (!hasEquipment(idOrInstanceId)) {
    return { ok: false, reason: `未知装备：${idOrInstanceId}`, state, events: [] };
  }
  const eq = getEquipmentById(idOrInstanceId);
  const owned = state.player.inventory.equipment[idOrInstanceId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中未穿戴的「${eq.name}」数量不足（当前 ${owned}）。`,
      state,
      events: [],
    };
  }

  let workingPlayer = normalizedPlayer;
  const removedIds: string[] = [];
  for (let i = 0; i < safeQty; i += 1) {
    const instId = resolveBagEquipmentInstanceId(workingPlayer, idOrInstanceId, 'WORST_UNLOCKED');
    if (!instId) {
      return {
        ok: false,
        reason: `背包中未锁定的「${eq.name}」数量不足（其余已被保护锁定）。`,
        state,
        events: [],
      };
    }
    removedIds.push(instId);
    const nextMap = { ...workingPlayer.equipmentInstances };
    delete nextMap[instId];
    workingPlayer = syncPlayerEquipmentMirrors({
      ...workingPlayer,
      equipmentInstances: nextMap,
      bagEquipmentInstanceIds: workingPlayer.bagEquipmentInstanceIds.filter((id) => id !== instId),
    });
  }

  const unitPrice = getEquipmentSellPrice(idOrInstanceId);
  const totalCopper = unitPrice * safeQty;
  const nextPlayer = {
    ...workingPlayer,
    copper: workingPlayer.copper + totalCopper,
  };

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售装备「${eq.name}」×${safeQty}，收回 ${totalCopper} 铜币。`,
    payload: {
      itemKind: 'EQUIPMENT',
      itemId: idOrInstanceId,
      instanceIds: removedIds,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      direction: 'SELL',
      itemKind: 'EQUIPMENT',
      itemId: idOrInstanceId,
      itemName: eq.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 在金色天平商行购入今日精选装备货架上的指定成品实例。
 */
export function buyFeaturedEquipmentFromShop(
  state: GameState,
  offerId: string,
): EngineActionOutcome<TradeResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const offers = state.market.dailyEquipmentOffers ?? [];
  const offer = offers.find((o) => o.offerId === offerId);
  if (!offer) {
    return { ok: false, reason: `未找到精选装备货品：${offerId}`, state, events: [] };
  }
  if (offer.sold) {
    return { ok: false, reason: '该精选装备今日已售罄。', state, events: [] };
  }
  const effectivePrice = getPlayerFeaturedEquipmentPrice(state, offer.price);
  if (state.player.copper < effectivePrice) {
    return {
      ok: false,
      reason: `铜币不足（需 ${effectivePrice} 铜，当前 ${state.player.copper} 铜）。`,
      state,
      events: [],
    };
  }

  const seq = allocateNextEquipmentSeq(state.player);
  const mintedInstance: EquipmentInstance = {
    ...offer.instance,
    instanceId: makeEquipmentInstanceId(seq),
    source: 'SHOP',
  };
  const nextPlayer = addEquipmentInstancesToPlayer(
    {
      ...state.player,
      copper: state.player.copper - effectivePrice,
    },
    [mintedInstance],
    seq + 1,
  );
  const nextOffers = offers.map((o) => (o.offerId === offerId ? { ...o, sold: true } : o));
  const displayName = formatInstanceDisplayName(mintedInstance);

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行精选货架购入「${displayName}」，花费 ${effectivePrice} 铜币。`,
    payload: {
      itemKind: 'EQUIPMENT',
      offerId,
      itemId: mintedInstance.templateId,
      instanceId: mintedInstance.instanceId,
      rarity: mintedInstance.rarity,
      qty: 1,
      unitPrice: effectivePrice,
      totalCopper: effectivePrice,
    },
  };

  return {
    ok: true,
    state: appendFactLogs(
      {
        ...state,
        player: nextPlayer,
        market: {
          ...state.market,
          dailyEquipmentOffers: nextOffers,
        },
      },
      [event],
    ),
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'EQUIPMENT',
      itemId: mintedInstance.templateId,
      itemName: displayName,
      qty: 1,
      unitPrice: effectivePrice,
      totalCopper: effectivePrice,
      instance: mintedInstance,
    },
  };
}

/**
 * 在金色天平商行开启每日限量的「尘封铁箱」随机装备盲盒（保底精良~传奇）。
 */
export function buyMysteryEquipmentBox(
  state: GameState,
): EngineActionOutcome<TradeResultMeta> {
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法开启装备盲盒。', state, events: [] };
  }
  const remaining =
    state.market.mysteryBoxRemaining ?? RARITY_RULES_DATA.shopMysteryBoxDailyLimit;
  if (remaining <= 0) {
    return { ok: false, reason: '今日「尘封铁箱」盲盒已售罄，请次日清晨再来。', state, events: [] };
  }
  const maxTier = resolveUnlockedEquipmentTier(state);
  const price = getMysteryBoxPriceForTier(maxTier);
  if (state.player.copper < price) {
    return {
      ok: false,
      reason: `开启 T${maxTier}「尘封铁箱」需要 ${price} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const seq = allocateNextEquipmentSeq(state.player);
  const [instance, nextRng] = rollMysteryBoxEquipment(
    {
      maxTier,
      playerClassId: state.player.classId,
      instanceId: makeEquipmentInstanceId(seq),
    },
    state.rng,
  );

  const nextPlayer = addEquipmentInstancesToPlayer(
    {
      ...state.player,
      copper: state.player.copper - price,
    },
    [instance],
    seq + 1,
  );
  const displayName = formatInstanceDisplayName(instance);

  const event: FactEvent = {
    turn: 0,
    type: 'MYSTERY_BOX_OPENED',
    actor: 'PLAYER',
    message: `🎁 花费 ${price} 铜币撬开商行「尘封铁箱」，开出了「${displayName}」！`,
    payload: {
      price,
      instanceId: instance.instanceId,
      templateId: instance.templateId,
      rarity: instance.rarity,
      remainingAfter: remaining - 1,
    },
  };

  return {
    ok: true,
    state: appendFactLogs(
      {
        ...state,
        rng: nextRng,
        player: nextPlayer,
        market: {
          ...state.market,
          mysteryBoxRemaining: remaining - 1,
        },
      },
      [event],
    ),
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'EQUIPMENT',
      itemId: instance.templateId,
      itemName: displayName,
      qty: 1,
      unitPrice: price,
      totalCopper: price,
      instance,
    },
  };
}
