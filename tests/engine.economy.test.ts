import { describe, expect, it } from 'vitest';
import {
  advanceWorldDay,
  buyConsumableFromShop,
  buyMaterialFromShop,
  createNewGameState,
  debugSimulatePredatorClearance,
  debugSimulatePredatorSurge,
  debugSimulatePreyCull,
  getConsumableMarketQuotes,
  getConsumableSellPrice,
  getEquipmentSellPrice,
  getMaterialMarketQuotes,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  RECIPES_DATA,
  refreshDailyMarket,
  sellConsumableToShop,
  sellMaterialToShop,
  type GameState,
} from '../src/engine/index.ts';

function computeRecipeMinCostAndMaxRevenue(state: GameState) {
  const violations: string[] = [];

  for (const recipe of RECIPES_DATA) {
    // 1. 当日市价买齐全部原料 + 手工费
    let sameDayIngredientCost = 0;
    for (const ing of recipe.ingredients) {
      const matPrice = state.market.materials[ing.materialId]?.currentPrice;
      expect(matPrice).toBeDefined();
      sameDayIngredientCost += matPrice! * ing.qty;
    }
    const sameDayTotalCost = sameDayIngredientCost + recipe.craftFee;

    // 2. 成品当日卖店回收价
    let sameDayOutputSell = 0;
    if (recipe.output.kind === 'EQUIPMENT') {
      sameDayOutputSell = getEquipmentSellPrice(recipe.output.itemId) * recipe.output.qty;
    } else if (recipe.output.kind === 'MATERIAL') {
      const outBuy = state.market.materials[recipe.output.materialId]!.currentPrice;
      sameDayOutputSell =
        Math.max(1, Math.floor(outBuy * MARKET_RULES_DATA.shopSellRatio)) * recipe.output.qty;
    } else {
      sameDayOutputSell = getConsumableSellPrice(recipe.output.consumableId) * recipe.output.qty;
    }

    if (sameDayOutputSell >= sameDayTotalCost) {
      violations.push(
        `Day ${state.world.day} 配方 ${recipe.id} 存在当日套利：总成本 ${sameDayTotalCost} <= 卖店价 ${sameDayOutputSell}`,
      );
    }
  }

  return violations;
}

describe('M4 动态物价引擎 100 游戏日模拟与防套利硬校验（src/engine/economy）', () => {
  it('连续模拟 100 个游戏日（含生态扰动与封路），严格守住 0.65x~2.10x 区间、单日波幅 <=15%、零负库存与零配方套利', () => {
    let state = createNewGameState({
      playerName: '行市审计师',
      classId: 'class_squire',
      seed: 'm4-100day-economy-sim',
    });

    // 记录全 100 天内每个材料出现过的最低买价与最高收购价，用于跨日套利审计
    const minObservedBuy = new Map<string, number>();
    const maxObservedSell = new Map<string, number>();
    for (const mat of MATERIALS_DATA) {
      minObservedBuy.set(mat.id, mat.basePrice);
      maxObservedSell.set(
        mat.id,
        Math.max(1, Math.floor(mat.basePrice * MARKET_RULES_DATA.shopSellRatio)),
      );
    }

    let sawPriceIncrease = false;
    let sawPriceDecrease = false;
    let sawBlockadedStockHalt = false;

    for (let step = 1; step <= 100; step += 1) {
      // 在关键周期穿插真实玩家生态行为（猛刷底层、掠食者激增、清剿疏通），充分压测极端波动场景
      if (step === 10) {
        state = debugSimulatePreyCull(state, 'region_moss_trail', 5).state;
      } else if (step === 15) {
        state = debugSimulatePredatorClearance(state, 'region_moss_trail', 4).state;
      } else if (step === 30) {
        state = debugSimulatePredatorSurge(state, 'region_red_iron_gorge').state;
      } else if (step === 35) {
        state = debugSimulatePredatorClearance(state, 'region_red_iron_gorge', 4).state;
      } else if (step === 60) {
        state = debugSimulatePreyCull(state, 'region_red_iron_gorge', 5).state;
      }

      const prevPrices = new Map<string, number>();
      for (const mat of MATERIALS_DATA) {
        prevPrices.set(mat.id, state.market.materials[mat.id].currentPrice);
      }

      const tick = advanceWorldDay(state);
      expect(tick.ok).toBe(true);
      state = tick.state;

      // 1. 校验全部 14 种材料价格边界、单日波幅 <= 15% 与 50% 收购价
      const quotes = getMaterialMarketQuotes(state);
      expect(quotes).toHaveLength(19);

      for (const q of quotes) {
        const prev = prevPrices.get(q.materialId)!;
        const entry = state.market.materials[q.materialId];

        expect(entry.previousPrice).toBe(prev);
        expect(q.buyPrice).toBe(entry.currentPrice);

        // 价格严格处于 [0.65x, 2.10x] 基准价区间
        const ratioToBase = q.buyPrice / q.basePrice;
        expect(ratioToBase).toBeGreaterThanOrEqual(MARKET_RULES_DATA.priceMultiplierMin - 1e-9);
        expect(ratioToBase).toBeLessThanOrEqual(MARKET_RULES_DATA.priceMultiplierMax + 1e-9);

        // 单日波幅严格 <= 15%
        const dailyChangeRatio = Math.abs(q.buyPrice - prev) / prev;
        expect(dailyChangeRatio).toBeLessThanOrEqual(
          MARKET_RULES_DATA.maxDailyPriceChangeRatio + 1e-9,
        );

        // 商行收购价严格固定为当前市价 50%（向下取整，最低 1 铜）
        expect(q.sellPrice).toBe(Math.max(1, Math.floor(q.buyPrice * MARKET_RULES_DATA.shopSellRatio)));

        if (q.trend === 'UP') sawPriceIncrease = true;
        if (q.trend === 'DOWN') sawPriceDecrease = true;

        minObservedBuy.set(q.materialId, Math.min(minObservedBuy.get(q.materialId)!, q.buyPrice));
        maxObservedSell.set(
          q.materialId,
          Math.max(maxObservedSell.get(q.materialId)!, q.sellPrice),
        );
      }

      // 2. 校验无负库存，且赤铁矿谷封路时精炼铁锭停补库存（= 0）且无法购买
      for (const stock of Object.values(state.market.materialStock)) {
        expect(stock).toBeGreaterThanOrEqual(0);
      }
      for (const stock of Object.values(state.market.consumableStock)) {
        expect(stock).toBeGreaterThanOrEqual(0);
      }

      if (state.world.edgeStatuses['edge_greythorn_gorge_entrance'] === 'BLOCKED') {
        expect(state.market.materialStock['mat_refined_iron_ingot']).toBe(0);
        const richState: GameState = {
          ...state,
          player: { ...state.player, copper: 5000 },
        };
        const buyBlocked = buyMaterialFromShop(richState, 'mat_refined_iron_ingot', 1);
        expect(buyBlocked.ok).toBe(false);
        expect(buyBlocked.reason).toContain('断货');
        sawBlockadedStockHalt = true;
      }

      // 3. 当日任意配方均无法通过「买料 -> 熔炼/锻造 -> 卖店」套利
      expect(computeRecipeMinCostAndMaxRevenue(state)).toEqual([]);
    }

    // 确认 100 天内确实发生了动态上涨、回落与封路停补库存，而非僵尸静态价格
    expect(sawPriceIncrease).toBe(true);
    expect(sawPriceDecrease).toBe(true);
    expect(sawBlockadedStockHalt).toBe(true);

    // 4. 跨 100 日极端套利审计：即使在 100 天中最低价买齐原料、在最高价那天卖店成品，也绝无正利润
    for (const recipe of RECIPES_DATA) {
      let minIngredientCost = 0;
      for (const ing of recipe.ingredients) {
        minIngredientCost += (minObservedBuy.get(ing.materialId) ?? 0) * ing.qty;
      }
      const totalMinCost = minIngredientCost + recipe.craftFee;

      let maxOutputSell = 0;
      if (recipe.output.kind === 'EQUIPMENT') {
        maxOutputSell = getEquipmentSellPrice(recipe.output.itemId) * recipe.output.qty;
      } else if (recipe.output.kind === 'MATERIAL') {
        maxOutputSell = (maxObservedSell.get(recipe.output.materialId) ?? 0) * recipe.output.qty;
      } else {
        maxOutputSell = getConsumableSellPrice(recipe.output.consumableId) * recipe.output.qty;
      }

      expect(totalMinCost).toBeGreaterThan(maxOutputSell);
    }
  });
});


describe('行市报价与供给来源回归', () => {
  it('白银玩家成交字段等于实际扣款和回收单价，挂牌不受声望影响', () => {
    const base = createNewGameState({ playerName: '行商', classId: 'class_squire', seed: 'merchant-quotes' });
    const silver: GameState = {
      ...base,
      player: { ...base.player, copper: 2000 },
      reputation: { ...base.reputation, faction_golden_scales: 300 },
    };
    const materialId = 'mat_refined_iron_ingot';
    const consumableId = 'cons_hemostatic_salve';
    for (const context of [undefined, { materialMultipliers: { [materialId]: 2.1 }, consumableMultipliers: { [consumableId]: 2.1 } }]) {
      const matQuote = (state: GameState) => getMaterialMarketQuotes(state, context).find((q) => q.materialId === materialId)!;
      const consQuote = (state: GameState) => getConsumableMarketQuotes(state, context).find((q) => q.consumableId === consumableId)!;
      const quotes = [matQuote(silver), consQuote(silver)];
      const baseQuotes = [matQuote(base), consQuote(base)];
      const buys = [buyMaterialFromShop(silver, materialId, 1, context), buyConsumableFromShop(silver, consumableId, 1, context)];
      const sells = [sellMaterialToShop(buys[0].state, materialId, 1, context), sellConsumableToShop(buys[1].state, consumableId, 1, context)];
      for (const [i, quote] of quotes.entries()) {
        expect(quote.buyPrice).toBe(baseQuotes[i].buyPrice);
        expect(quote.sellPrice).toBe(baseQuotes[i].sellPrice);
        expect(quote.playerBuyPrice).toBeLessThan(quote.buyPrice);
        expect(quote.playerSellPrice).toBeGreaterThanOrEqual(quote.sellPrice);
        expect(buys[i]).toMatchObject({ ok: true, meta: { unitPrice: quote.playerBuyPrice } });
        expect(sells[i]).toMatchObject({ ok: true, meta: { unitPrice: quote.playerSellPrice } });
        expect(buys[i].state.player.copper).toBe(silver.player.copper - quote.playerBuyPrice);
        expect(sells[i].state.player.copper).toBe(buys[i].state.player.copper + quote.playerSellPrice);
      }
      if (context) expect(matQuote(silver).playerSellPrice).toBeLessThan(Math.floor(matQuote(silver).sellPrice * 1.1));
      else expect(quotes.every((quote) => quote.playerSellPrice > quote.sellPrice)).toBe(true);
    }
  });

  it('精炼铁锭供给追随底层矿产密度，同密度下不受领主存亡影响', () => {
    const state = createNewGameState({ playerName: '矿商', classId: 'class_squire', seed: 'smelted-supply' });
    const region = state.ecology.region_red_iron_gorge;
    const refresh = (prey: number, lord: number) => refreshDailyMarket(state.market, {
      ...state.ecology,
      region_red_iron_gorge: { ...region, density: { ...region.density, prey, lord } },
    }, state.world.edgeStatuses, 2).market.materials.mat_refined_iron_ingot;
    const live = refresh(70, 100);
    const dead = refresh(70, 0);
    const depleted = refresh(30, 100);
    expect(live.supplyFactor).toBeCloseTo(0.76);
    expect(depleted.supplyFactor).toBeCloseTo(1.24);
    expect(live).toEqual(dead);
    expect(depleted.currentPrice).toBeGreaterThan(live.currentPrice);
  });
});
