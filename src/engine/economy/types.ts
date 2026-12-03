import type { EquipmentInstance, ShopEquipmentOffer } from '../types.ts';

export type PriceTrend = 'UP' | 'DOWN' | 'FLAT';

/**
 * 动态物价乘数纯参数接口（保留兼容 M3 显式覆写，未传入时默认读取 GameState.market 动态行市）。
 */
export interface MarketPriceContext {
  readonly materialMultipliers?: Readonly<Record<string, number>>;
  readonly consumableMultipliers?: Readonly<Record<string, number>>;
}

export interface MaterialMarketState {
  readonly materialId: string;
  readonly currentPrice: number;
  readonly previousPrice: number;
  readonly multiplier: number;
  readonly supplyFactor: number;
  readonly eventMultiplier: number;
  readonly trend: PriceTrend;
  readonly changeFromBasePct: number;
  readonly changeFromYesterdayPct: number;
  readonly blockaded: boolean;
  readonly hazard: boolean;
}

export interface MarketState {
  readonly lastUpdatedDay: number;
  readonly materials: Readonly<Record<string, MaterialMarketState>>;
  readonly materialStock: Readonly<Record<string, number>>;
  readonly consumableStock: Readonly<Record<string, number>>;
  readonly dailyEquipmentOffers?: readonly ShopEquipmentOffer[];
  readonly mysteryBoxRemaining?: number;
}

export interface MaterialMarketQuote {
  readonly materialId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly originRegionId: string;
  readonly originRegionName: string;
  readonly basePrice: number;
  readonly previousPrice: number;
  readonly multiplier: number;
  /** 挂牌价，用于行情波动与原价对照。 */
  readonly buyPrice: number;
  readonly sellPrice: number;
  /** 按玩家当前特权与防套利上限计算的实际成交价。 */
  readonly playerBuyPrice: number;
  readonly playerSellPrice: number;
  readonly trend: PriceTrend;
  readonly changeFromBasePct: number;
  readonly changeFromYesterdayPct: number;
  readonly blockaded: boolean;
  readonly hazard: boolean;
  readonly shopBuyable: boolean;
  readonly dailyLimit: number | null;
  readonly remainingStock: number | null;
  readonly stockHaltedByBlockade: boolean;
  readonly stockStatusLabel: string;
}

export interface ConsumableMarketQuote {
  readonly consumableId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly basePrice: number;
  readonly multiplier: number;
  /** 挂牌价，用于行情波动与原价对照。 */
  readonly buyPrice: number;
  readonly sellPrice: number;
  /** 按玩家当前特权与防套利上限计算的实际成交价。 */
  readonly playerBuyPrice: number;
  readonly playerSellPrice: number;
  readonly shopBuyable: boolean;
  readonly dailyLimit: number | null;
  readonly remainingStock: number | null;
}

export interface TradeResultMeta {
  readonly direction: 'BUY' | 'SELL';
  readonly itemKind: 'MATERIAL' | 'CONSUMABLE' | 'EQUIPMENT';
  readonly itemId: string;
  readonly itemName: string;
  readonly qty: number;
  readonly unitPrice: number;
  readonly totalCopper: number;
  readonly instance?: EquipmentInstance;
}
