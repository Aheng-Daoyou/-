import { buildAllMonsterCodexEntries } from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import ArtSlot from '../components/ArtSlot.tsx';

const TIER_LABELS: Record<0 | 1 | 2 | 3, string> = {
  0: '未遭遇',
  1: 'Lv.1 基础记录',
  2: 'Lv.2 弱点与常规掉落',
  3: 'Lv.3 完整解剖与保底',
};

export default function CodexPanel() {
  const gameState = useGameStore((s) => s.gameState);
  if (!gameState) return null;

  const entries = buildAllMonsterCodexEntries(gameState.codex, gameState.pityTracker);
  const discoveredCount = entries.filter((e) => e.tier >= 1).length;

  return (
    <div className="card-stack">
      <div className="muted" style={{ fontSize: 12 }}>
        渐进式《生态图鉴》（已记录 {discoveredCount}/{entries.length} 种）：初次遭遇显示基础信息；击杀 3 次解锁弱点与 Slot A/B；击杀 8 次解锁 Slot C 稀有掉落与实时保底进度。
      </div>

      {entries.map((entry) => (
        <div key={entry.monsterId} className="codex-card">
          <div className="codex-card-header">
            <ArtSlot
              variant="codex"
              artworkKey={entry.tier >= 1 ? entry.monsterId : 'unknown'}
              alt={entry.displayName}
              assetPathHint={`/assets/monsters/${entry.monsterId}.webp`}
            />
            <div className="codex-card-header-body">
              <div className="item-card-head">
                <div>
                  <strong className="item-card-title" style={{ fontSize: 13 }}>
                    {entry.displayName}
                  </strong>{' '}
                  <span className="muted">（{entry.regionName}）</span>
                </div>
                <span className={`codex-tier t${entry.tier}`}>{TIER_LABELS[entry.tier]}</span>
              </div>

              <div className="muted" style={{ fontSize: 11 }}>
                遭遇 {entry.encounters} 次 · 击杀 {entry.kills} 次
                {entry.nextTierLabel ? ` ｜ ${entry.nextTierLabel}` : ' ｜ 已全部解剖完成'}
              </div>
            </div>
          </div>

          {entry.tier >= 1 && (
            <>
              <div>
                <span className="pill">{entry.nicheLabel}</span>{' '}
                <span className="muted">栖息：{entry.habitatNodeNames.join(' / ')}</span>
              </div>
              <div className="item-card-desc">{entry.description}</div>
            </>
          )}

          {entry.tier >= 2 && entry.stats && (
            <div className="codex-section">
              <div style={{ marginBottom: 4 }}>
                属性：HP {entry.stats.hp} · ATK {entry.stats.atk} · DEF {entry.stats.def} · SPD{' '}
                {entry.stats.spd} · 初始护甲 {entry.stats.initialArmorStacks} 层
              </div>
              <div className="text-gold" style={{ marginBottom: 4 }}>
                机制与弱点：{entry.mechanicSummary}
              </div>
              <div>
                <div className="muted" style={{ fontWeight: 700, marginBottom: 3 }}>
                  Slot A / B 掉落与反查用途：
                </div>
                {entry.slotABDrops.map((drop, idx) => (
                  <div key={`${entry.monsterId}-ab-${idx}`} style={{ marginBottom: 3 }}>
                    <span className={`slot-tag ${drop.slot}`}>Slot {drop.slot}</span>{' '}
                    <strong>{drop.materialName}</strong>（{drop.dropRateDetail}）
                    {drop.usagesSummary.length > 0 && (
                      <div className="muted" style={{ fontSize: 11, paddingLeft: 10 }}>
                        用途：{drop.usagesSummary.join('；')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {entry.tier >= 3 && (
            <div className="codex-section">
              <div className="muted" style={{ fontWeight: 700, marginBottom: 3 }}>
                Slot C 稀有掉落与保底进度（刷新周期：{entry.respawnCooldownDays} 日）：
              </div>
              {entry.slotCDrops.length === 0 ? (
                <div className="muted">该魔物无 Slot C 稀有掉落槽。</div>
              ) : (
                entry.slotCDrops.map((drop) => (
                  <div key={`${entry.monsterId}-c-${drop.materialId}`} style={{ marginBottom: 4 }}>
                    <span className="slot-tag C">Slot C</span>{' '}
                    <strong>{drop.materialName}</strong>（{drop.dropRateDetail}）
                    <div
                      className={drop.guaranteedNext ? 'text-safe' : 'text-rare'}
                      style={{ fontSize: 11 }}
                    >
                      当前保底计数：{drop.pityCount} / {drop.pityThreshold}
                      {drop.guaranteedNext ? '（下一次击杀必出！）' : ''}
                    </div>
                    {drop.usagesSummary.length > 0 && (
                      <div className="muted" style={{ fontSize: 11, paddingLeft: 10 }}>
                        用途：{drop.usagesSummary.join('；')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
