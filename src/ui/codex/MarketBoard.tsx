import type { MaterialMarketQuote } from '../../engine/index.ts';

interface MarketBoardProps {
  readonly day: number;
  readonly quotes: readonly MaterialMarketQuote[];
  readonly ownedMaterials: Readonly<Record<string, number>>;
}

function formatSignedPct(pct: number): string {
  if (pct > 0) return `+${pct}%`;
  if (pct < 0) return `${pct}%`;
  return '0%';
}

function renderTrendBadge(quote: MaterialMarketQuote) {
  if (quote.trend === 'UP') {
    return (
      <span className="market-trend up" title={`较昨日 ${quote.previousPrice} 铜上涨`}>
        ▲ {formatSignedPct(quote.changeFromYesterdayPct)}
      </span>
    );
  }
  if (quote.trend === 'DOWN') {
    return (
      <span className="market-trend down" title={`较昨日 ${quote.previousPrice} 铜回落`}>
        ▼ {formatSignedPct(quote.changeFromYesterdayPct)}
      </span>
    );
  }
  return (
    <span className="market-trend flat" title={`与昨日 ${quote.previousPrice} 铜持平`}>
      ━ 0%
    </span>
  );
}

export default function MarketBoard({ day, quotes, ownedMaterials }: MarketBoardProps) {
  const anyBlocked = quotes.some((q) => q.blockaded);
  const anyHazard = quotes.some((q) => q.hazard);

  return (
    <div className="market-board-wrap">
      <div className="market-board-summary">
        <span className="muted" style={{ fontSize: 12 }}>
          第 {day} 日挂牌行市（价格区间 0.65x ~ 2.10x · 单日波幅 ≤ ±15% · 商行固定 50% 收购）
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {anyBlocked && <span className="pill danger">⛔ 存在产地封路稀缺</span>}
          {!anyBlocked && anyHazard && <span className="pill warn">⚠️ 存在商路警戒溢价</span>}
          {!anyBlocked && !anyHazard && <span className="pill safe">✓ 全线商路畅通</span>}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="market-table">
          <thead>
            <tr>
              <th>材料与产地</th>
              <th>当前市价</th>
              <th>较基准</th>
              <th>1 日趋势</th>
              <th>收购价(50%)</th>
              <th>库存与商路</th>
              <th>背包</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => {
              const basePctCls =
                q.changeFromBasePct > 0 ? 'up' : q.changeFromBasePct < 0 ? 'down' : 'flat';
              return (
                <tr key={q.materialId} className={q.blockaded ? 'market-row-blockaded' : ''}>
                  <td>
                    <div className="market-name-cell">
                      <strong>{q.name}</strong>
                      <span className="muted" style={{ fontSize: 11 }}>
                        {q.originRegionName} · {q.rarityLabel} · {q.cycle}
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong className="text-gold">{q.buyPrice} 铜</strong>
                    <div className="muted" style={{ fontSize: 10.5 }}>
                      基准 {q.basePrice} 铜
                    </div>
                  </td>
                  <td>
                    <span className={`market-delta ${basePctCls}`}>
                      {formatSignedPct(q.changeFromBasePct)}
                    </span>
                  </td>
                  <td>{renderTrendBadge(q)}</td>
                  <td className="text-gold">{q.sellPrice} 铜</td>
                  <td>
                    <div className="market-status-cell">
                      {q.blockaded && <span className="pill danger">封路稀缺</span>}
                      {!q.blockaded && q.hazard && <span className="pill warn">警戒溢价</span>}
                      <span
                        className={`pill ${
                          q.stockHaltedByBlockade
                            ? 'danger'
                            : q.shopBuyable && (q.remainingStock ?? 0) > 0
                              ? 'safe'
                              : ''
                        }`}
                      >
                        {q.stockStatusLabel}
                      </span>
                    </div>
                  </td>
                  <td>{ownedMaterials[q.materialId] ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
