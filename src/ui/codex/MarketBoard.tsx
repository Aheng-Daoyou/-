import { useState } from 'react';
import type { MaterialMarketQuote } from '../../engine/index.ts';
import { getItemIconUrl } from '../components/ArtSlot.tsx';

interface MarketBoardProps {
  readonly day: number;
  readonly quotes: readonly MaterialMarketQuote[];
  readonly ownedMaterials: Readonly<Record<string, number>>;
}

type BoardFilter = 'ALL' | 'region_moss_trail' | 'region_red_iron_gorge' | 'region_froststar_rift' | 'MOVERS';

const fmtSigned = (n: number) => (n > 0 ? `▲ +${n}%` : n < 0 ? `▼ ${n}%` : '— 平盘');

function MarketPrice({ listed, effective, className }: { listed: number; effective: number; className: string }) {
  const adjusted = effective !== listed;
  return (
    <div role="cell" className={`${className} v10-num`}>
      <span style={{ display: 'block', color: 'var(--v21-vellum-ink)' }}>
        <strong>{effective} 铜</strong>
        {adjusted && <small style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>挂牌 {listed} 铜</small>}
      </span>
    </div>
  );
}

export default function MarketBoard({ day, quotes, ownedMaterials }: MarketBoardProps) {
  const [filter, setFilter] = useState<BoardFilter>('ALL');

  const visibleQuotes = quotes.filter((q) => {
    if (filter === 'ALL') return true;
    if (filter === 'MOVERS') return q.changeFromBasePct !== 0 || q.blockaded;
    return q.originRegionId === filter;
  });

  const hasAdjustedPrices = quotes.some((q) => q.playerBuyPrice !== q.buyPrice || q.playerSellPrice !== q.sellPrice);
  const risingCount = quotes.filter((q) => q.changeFromBasePct > 0).length;
  const fallingCount = quotes.filter((q) => q.changeFromBasePct < 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="v10-market-bar">
        <div className="v10-market-filters" role="tablist" aria-label="行市筛选">
          {(
            [
              ['ALL', `全品类 (${quotes.length})`],
              ['region_moss_trail', '青苔林道产'],
              ['region_red_iron_gorge', '赤铁矿谷产'],
              ['region_froststar_rift', '霜星裂隙产'],
              ['MOVERS', `仅看波动 (${risingCount + fallingCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={`v10-filter-pill ${filter === id ? 'active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <span style={{ fontSize: '0.78rem', color: 'var(--v21-vellum-muted)' }}>
          第 <strong style={{ color: 'var(--gold-accent)' }}>{day}</strong> 日 · {hasAdjustedPrices ? '天平特使 · 显示你的成交价' : '挂牌收购价为挂牌买价的 50%'}
        </span>
      </div>

      <div className="v10-market-ledger" role="table" aria-label="灰棘堡行市价目账簿">
        <div className="v10-ledger-head" role="row">
          <span role="columnheader">物产名录</span>
          <span role="columnheader">产地与周期</span>
          <span role="columnheader">供需库存</span>
          <span role="columnheader" style={{ textAlign: 'center' }}>涨跌</span>
          <span role="columnheader" style={{ textAlign: 'right' }}>{hasAdjustedPrices ? '你的买价' : '挂牌买价'}</span>
          <span role="columnheader" style={{ textAlign: 'right' }}>{hasAdjustedPrices ? '你的卖价' : '商行收购'}</span>
          <span role="columnheader" style={{ textAlign: 'center' }}>持有</span>
        </div>

        {visibleQuotes.length === 0 ? (
          <div style={{ padding: '22px 16px', textAlign: 'center', fontSize: '0.82rem', color: 'var(--ink-dim)' }}>
            今日该分类下暂无涨跌波动，全线维持基准平盘报价。
          </div>
        ) : (
          visibleQuotes.map((q) => {
            const iconUrl = getItemIconUrl(q.materialId);
            const owned = ownedMaterials[q.materialId] ?? 0;
            const trendTone =
              q.changeFromBasePct > 0 ? 'wine' : q.changeFromBasePct < 0 ? 'moss' : 'gold';

            return (
              <div key={q.materialId} className="v10-ledger-row" role="row">
                <div className="v10-ledger-item" role="cell">
                  <span className="v10-ledger-icon">
                    {iconUrl ? (
                      <img src={iconUrl} alt={q.name} />
                    ) : (
                      <span className="diamond-mark filled" />
                    )}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <strong>{q.name}</strong>
                    <small>{q.rarityLabel} · 基准 {q.basePrice} 铜</small>
                  </div>
                </div>

                <div role="cell" style={{ fontSize: '0.76rem', color: 'var(--ink-dim)' }}>
                  {q.originRegionName} · {q.cycle}
                </div>

                <div role="cell" style={{ fontSize: '0.75rem' }}>
                  {q.blockaded ? (
                    <span style={{ color: '#9c1f30', fontWeight: 700 }}>封路断货</span>
                  ) : (
                    <span style={{ color: 'var(--emerald)', fontWeight: 600 }}>{q.stockStatusLabel}</span>
                  )}
                </div>

                <div role="cell" style={{ textAlign: 'center' }}>
                  <span className={`status-tag ${trendTone}`}>{fmtSigned(q.changeFromBasePct)}</span>
                </div>

                <MarketPrice className="v10-price-buy" listed={q.buyPrice} effective={q.playerBuyPrice} />
                <MarketPrice className="v10-price-sell" listed={q.sellPrice} effective={q.playerSellPrice} />

                <div role="cell" className={`v10-owned-cell v10-num ${owned === 0 ? 'zero' : ''}`}>
                  {owned > 0 ? `×${owned}` : '—'}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
