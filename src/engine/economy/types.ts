/**
 * M4 动态物价乘数预留纯参数接口。
 * M3 阶段默认传入空对象或省略，所有乘数固定为 1.0（基准价）。
 */
export interface MarketPriceContext {
  readonly materialMultipliers?: Readonly<Record<string, number>>;
  readonly consumableMultipliers?: Readonly<Record<string, number>>;
}

export interface MaterialMarketQuote {
  readonly materialId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly basePrice: number;
  readonly multiplier: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly shopBuyable: boolean;
  readonly dailyLimit: number | null;
  readonly remainingStock: number | null;
}

export interface ConsumableMarketQuote {
  readonly consumableId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly basePrice: number;
  readonly multiplier: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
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
}
