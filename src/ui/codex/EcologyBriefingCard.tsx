import type { BriefingSeverity, EcologyBriefingItem } from '../../engine/index.ts';

interface EcologyBriefingCardProps {
  readonly day: number;
  readonly items: readonly EcologyBriefingItem[];
  readonly compact?: boolean;
}

const SEVERITY_CLASS: Record<BriefingSeverity, string> = {
  INFO: 'info',
  WARN: 'warn',
  DANGER: 'danger',
  BOUNTY: 'safe',
};

const SEVERITY_ICON: Record<BriefingSeverity, string> = {
  INFO: '📜',
  WARN: '⚠️',
  DANGER: '🚨',
  BOUNTY: '🌿',
};

export default function EcologyBriefingCard({
  day,
  items,
  compact = false,
}: EcologyBriefingCardProps) {
  return (
    <div className={`briefing-scroll-card ${compact ? 'compact' : ''}`}>
      <div className="briefing-scroll-head">
        <span className="briefing-scroll-title">🗞️ 每日生态简报 · 第 {day} 日清晨</span>
        <span className="muted" style={{ fontSize: 11 }}>
          星环公会巡查实录 · 每日清晨更新
        </span>
      </div>

      {items.length === 0 ? (
        <div className="muted" style={{ fontSize: 12 }}>
          今日清晨暂无生态简报记录。
        </div>
      ) : (
        <div className="briefing-list">
          {items.map((item) => (
            <div key={item.id} className={`briefing-row ${SEVERITY_CLASS[item.severity]}`}>
              <div className="briefing-row-meta">
                <span className={`pill ${SEVERITY_CLASS[item.severity]}`}>
                  {SEVERITY_ICON[item.severity]} {item.tag}
                </span>
                <span className="briefing-region-name">{item.regionName}</span>
              </div>
              <div className="briefing-row-text">{item.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
