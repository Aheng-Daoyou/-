import type { BriefingSeverity, EcologyBriefingItem } from '../../engine/index.ts';

interface EcologyBriefingCardProps {
  readonly day: number;
  readonly items: readonly EcologyBriefingItem[];
  readonly compact?: boolean;
}

const SEVERITY_TONE: Record<BriefingSeverity, string> = {
  INFO: '',
  WARN: 'ether',
  DANGER: 'wine',
  BOUNTY: 'moss',
};

export default function EcologyBriefingCard({
  day,
  items,
  compact = false,
}: EcologyBriefingCardProps) {
  return (
    <div className="briefing-folio" style={compact ? { padding: '8px 10px' } : undefined}>
      <div className="ledger-row-head" style={{ marginBottom: 6 }}>
        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: compact ? '0.84rem' : '0.92rem' }}>
          《每日生态简报》· 第 {day} 日清晨
        </strong>
        {!compact && (
          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            星环公会巡查实录
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="ledger-row-desc">今日清晨全境生态平稳，暂无特殊异动报告。</p>
      ) : (
        <div className="ledger-list">
          {items.map((item) => (
            <div key={item.id} className="ledger-row" style={{ paddingBlock: 7 }}>
              <div className="ledger-row-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                  <span className={`status-tag ${SEVERITY_TONE[item.severity]}`}>
                    {item.tag}
                  </span>
                  <strong>{item.regionName}</strong>
                </span>
              </div>
              <p className="ledger-row-desc">{item.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
