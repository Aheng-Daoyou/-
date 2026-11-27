import { useState } from 'react';
import {
  buildAllMonsterCodexEntries,
  CONSUMABLES_DATA,
  getEquipmentById,
  getMaterialById,
  getMaterialMarketQuotes,
  getMaterialReverseInfo,
  isEquipmentAllowedForClass,
  type EquipmentData,
  type EquipmentSlot,
  type GameLogEntry,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import { ART_ASSET_OVERRIDES } from '../components/ArtSlot.tsx';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

const CODEX_TIER_NAMES: Record<0 | 1 | 2 | 3, string> = {
  0: '未遭遇 · 待辨识',
  1: 'Lv.1 形貌记录',
  2: 'Lv.2 弱点与常规解剖',
  3: 'Lv.3 完整解剖与保底',
};

function formatEqStats(eq: EquipmentData): string {
  const parts: string[] = [];
  if (eq.stats.atk) parts.push(`ATK+${eq.stats.atk}`);
  if (eq.stats.matk) parts.push(`MATK+${eq.stats.matk}`);
  if (eq.stats.def) parts.push(`DEF+${eq.stats.def}`);
  if (eq.stats.spd) parts.push(`SPD+${eq.stats.spd}`);
  if (eq.stats.maxHp) parts.push(`HP+${eq.stats.maxHp}`);
  if (eq.stats.etherRegenPerTurn) parts.push(`回星+${eq.stats.etherRegenPerTurn}`);
  return parts.join(' · ');
}

function classifyLog(entry: GameLogEntry): string {
  switch (entry.type) {
    case 'COMBAT_VICTORY':
    case 'LOOT_RESOLVED':
    case 'ECOLOGY_EVENT_RESOLVED':
      return 'victory';
    case 'BOSS_DEFEATED':
      return 'boss';
    case 'CLASS_PROMOTED':
    case 'FACTION_RANK_UP':
      return 'promotion';
    case 'COMBAT_DEFEAT_RESCUE':
    case 'ROAD_STATUS_CHANGED':
    case 'ECOLOGY_EVENT_TRIGGERED':
      return 'danger';
    case 'QUEST_ACCEPTED':
    case 'QUEST_READY':
    case 'QUEST_COMPLETED':
    case 'EMERGENCY_QUEST_UNLOCKED':
      return 'quest';
    default:
      return 'craft';
  }
}

export default function RightArchiveColumn() {
  const gameState = useGameStore((s) => s.gameState);
  const useConsumable = useGameStore((s) => s.useConsumable);
  const equip = useGameStore((s) => s.equip);
  const unequip = useGameStore((s) => s.unequip);

  const [tab, setTab] = useState<'bag' | 'codex' | 'market'>('bag');
  const [bagSub, setBagSub] = useState<'materials' | 'equipment'>('materials');
  const [expandedMatId, setExpandedMatId] = useState<string | null>(null);
  const [codexIdx, setCodexIdx] = useState(0);

  if (!gameState) return null;

  const { player, world, activeCombat, logs, dailyBriefings } = gameState;
  const inCombat = Boolean(activeCombat);

  const bagEquip = Object.entries(player.inventory.equipment).filter(([, qty]) => qty > 0);
  const bagMats = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);

  const codexEntries = buildAllMonsterCodexEntries(gameState.codex, gameState.pityTracker);
  const currentCodex = codexEntries[Math.min(codexIdx, codexEntries.length - 1)] ?? codexEntries[0];
  const knownCount = codexEntries.filter((e) => e.tier > 0).length;

  const marketQuotes = getMaterialMarketQuotes(gameState);

  return (
    <aside className="workspace-col col-right" aria-label="快捷补给、行囊、图鉴与行市摘要">
      {/* 一、快捷随身消耗品栏（非战斗一键回复，战斗中在战斗台使用） */}
      <section className="folio-block">
        <div className="folio-block-head">
          <h3 className="folio-block-title">随身药囊</h3>
          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            {inCombat ? '交锋中请在战斗面板取用' : '探索间隙可直接饮用'}
          </span>
        </div>

        <div className="supply-belt">
          {CONSUMABLES_DATA.map((cons) => {
            const qty = player.inventory.consumables[cons.id] ?? 0;
            return (
              <button
                key={cons.id}
                type="button"
                className="supply-pill-btn"
                disabled={inCombat || qty < 1}
                onClick={() => useConsumable(cons.id)}
                title={cons.description}
              >
                <div>
                  <strong>{cons.name}</strong>
                  <small>
                    {cons.effect.type === 'HEAL_HP'
                      ? `+${cons.effect.amount} 生命`
                      : `+${cons.effect.amount} 星素`}
                  </small>
                </div>
                <b>×{qty}</b>
              </button>
            );
          })}
        </div>
      </section>

      {/* 二、行囊 / 渐进图鉴 / 动态行市 三栏 */}
      <section className="folio-block subtle">
        <div className="editorial-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bag'}
            className={`editorial-tab ${tab === 'bag' ? 'active' : ''}`}
            onClick={() => setTab('bag')}
          >
            行囊 ({bagMats.length + bagEquip.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'codex'}
            className={`editorial-tab ${tab === 'codex' ? 'active' : ''}`}
            onClick={() => setTab('codex')}
          >
            图鉴 ({knownCount}/{codexEntries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'market'}
            className={`editorial-tab ${tab === 'market' ? 'active' : ''}`}
            onClick={() => setTab('market')}
          >
            行市看板
          </button>
        </div>

        {/* Tab 1: 行囊物资与反查索引 */}
        {tab === 'bag' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn-ink-line sm ${bagSub === 'materials' ? 'moss' : ''}`}
                onClick={() => setBagSub('materials')}
              >
                采集与战利材料 ({bagMats.length})
              </button>
              <button
                type="button"
                className={`btn-ink-line sm ${bagSub === 'equipment' ? 'moss' : ''}`}
                onClick={() => setBagSub('equipment')}
              >
                备用与已穿兵甲 ({bagEquip.length})
              </button>
            </div>

            {bagSub === 'materials' ? (
              bagMats.length === 0 ? (
                <p className="ledger-row-desc">
                  材料袋尚空。出城探索青苔林道或赤铁矿谷，狩猎与采集所得将自动归档于此。
                </p>
              ) : (
                <div className="ledger-list">
                  {bagMats.map(([matId, qty]) => {
                    const mat = getMaterialById(matId);
                    const rev = getMaterialReverseInfo(matId);
                    const isOpen = expandedMatId === matId;
                    return (
                      <div key={matId} className="ledger-row" style={{ paddingBlock: 8 }}>
                        <div className="ledger-row-head">
                          <span style={{ fontSize: '0.84rem' }}>
                            <strong>{mat.name}</strong> ×{qty}{' '}
                            <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                              ({mat.rarityLabel} · 基准 {mat.basePrice}铜)
                            </span>
                          </span>
                          <button
                            type="button"
                            className="btn-quiet"
                            onClick={() => setExpandedMatId(isOpen ? null : matId)}
                          >
                            {isOpen ? '收起用途' : '反查用途'}
                          </button>
                        </div>
                        {isOpen && rev && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--ink-mid)',
                              background: 'var(--paper-soft)',
                              padding: '6px 9px',
                              borderLeft: '2px solid var(--ether)',
                              display: 'grid',
                              gap: 3,
                            }}
                          >
                            <div>
                              产地：{rev.originRegionName}（{rev.cycle}）
                            </div>
                            {rev.usages.recipes.length > 0 && (
                              <div>
                                配方：
                                {rev.usages.recipes
                                  .map((r) => `${r.outputName}×${r.qtyRequired}`)
                                  .join('、')}
                              </div>
                            )}
                            {rev.usages.quests.length > 0 && (
                              <div>
                                委托：
                                {rev.usages.quests
                                  .map((q) => `${q.questName}×${q.qtyRequired}`)
                                  .join('、')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="ledger-list">
                {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
                  const eqId = player.equipped[slot];
                  if (!eqId) return null;
                  const eq = getEquipmentById(eqId);
                  return (
                    <div key={slot} className="ledger-row" style={{ paddingBlock: 8 }}>
                      <div className="ledger-row-head">
                        <span style={{ fontSize: '0.82rem' }}>
                          <span className="status-tag wine">穿戴中</span> <strong>{eq.name}</strong>
                        </span>
                        <button
                          type="button"
                          className="btn-ink-line sm"
                          disabled={inCombat}
                          onClick={() => unequip(slot)}
                        >
                          卸下
                        </button>
                      </div>
                      <p className="ledger-row-desc" style={{ fontSize: '0.74rem' }}>
                        {formatEqStats(eq)} · {eq.affix.description}
                      </p>
                    </div>
                  );
                })}

                {bagEquip.length === 0 ? (
                  <p className="ledger-row-desc" style={{ paddingTop: 6 }}>
                    暂无未穿戴备用兵甲，可在霍尔格铁匠铺锻造新器物。
                  </p>
                ) : (
                  bagEquip.map(([eqId, qty]) => {
                    const eq = getEquipmentById(eqId);
                    const allowed = isEquipmentAllowedForClass(eq, player.classId);
                    return (
                      <div key={eqId} className="ledger-row" style={{ paddingBlock: 8 }}>
                        <div className="ledger-row-head">
                          <span style={{ fontSize: '0.84rem' }}>
                            <strong>{eq.name}</strong> ×{qty}{' '}
                            <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                              [{SLOT_LABELS[eq.slot]}]
                            </span>
                          </span>
                          <button
                            type="button"
                            className="btn-ink-line sm moss"
                            disabled={inCombat || !allowed}
                            onClick={() => equip(eqId)}
                          >
                            {allowed ? '穿戴' : '职业不符'}
                          </button>
                        </div>
                        <p className="ledger-row-desc" style={{ fontSize: '0.74rem' }}>
                          {formatEqStats(eq)} · {eq.affix.description}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: 渐进生态图鉴（严守母图拆解规范：未知条目绝不提前展示原画！） */}
        {tab === 'codex' && currentCodex && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-ink-line sm"
                disabled={codexIdx <= 0}
                onClick={() => setCodexIdx((i) => Math.max(0, i - 1))}
              >
                ← 上一页
              </button>
              <span style={{ fontSize: '0.78rem', fontFamily: 'var(--font-serif)' }}>
                物种 <b>0{codexIdx + 1}</b> / 0{codexEntries.length}
              </span>
              <button
                type="button"
                className="btn-ink-line sm"
                disabled={codexIdx >= codexEntries.length - 1}
                onClick={() => setCodexIdx((i) => Math.min(codexEntries.length - 1, i + 1))}
              >
                下一页 →
              </button>
            </div>

            <div className="codex-plate-box">
              {currentCodex.tier >= 1 ? (
                <img
                  src={ART_ASSET_OVERRIDES[currentCodex.monsterId]}
                  alt={currentCodex.displayName}
                />
              ) : (
                <div className="codex-unknown-silhouette">
                  <span className="diamond-mark" style={{ width: 16, height: 16 }} />
                  <span>尚未在野外遭遇该物种</span>
                  <small style={{ fontSize: '0.72rem' }}>出没区域：{currentCodex.regionName}</small>
                </div>
              )}
            </div>

            <div className="ledger-row-head">
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.96rem' }}>
                {currentCodex.tier >= 1 ? currentCodex.displayName : '？？？ · 未辨识魔物'}
              </strong>
              <span className={`status-tag ${currentCodex.tier >= 2 ? 'wine' : ''}`}>
                {CODEX_TIER_NAMES[currentCodex.tier]}
              </span>
            </div>

            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
              遭遇 {currentCodex.encounters} 次 · 讨伐 {currentCodex.kills} 次
              {currentCodex.nextTierLabel ? ` ｜ ${currentCodex.nextTierLabel}` : ' ｜ 解剖完备'}
            </div>

            {currentCodex.tier >= 1 && (
              <p className="ledger-row-desc">
                <span className="status-tag" style={{ marginRight: 6 }}>
                  {currentCodex.nicheLabel}
                </span>
                栖息：{currentCodex.habitatNodeNames.join(' / ')}。{currentCodex.description}
              </p>
            )}

            {currentCodex.tier >= 2 && currentCodex.stats && (
              <div
                style={{
                  fontSize: '0.76rem',
                  borderTop: '1px solid var(--rule)',
                  paddingTop: 8,
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div>
                  HP {currentCodex.stats.hp} · ATK {currentCodex.stats.atk} · DEF{' '}
                  {currentCodex.stats.def} · SPD {currentCodex.stats.spd} · 岩甲{' '}
                  {currentCodex.stats.initialArmorStacks} 层
                </div>
                <div style={{ color: 'var(--wine)' }}>弱点对策：{currentCodex.mechanicSummary}</div>
                {currentCodex.slotABDrops.map((d, i) => (
                  <div key={i}>
                    [Slot {d.slot}] <strong>{d.materialName}</strong>（{d.dropRateDetail}）
                  </div>
                ))}
              </div>
            )}

            {currentCodex.tier >= 3 && (
              <div
                style={{
                  fontSize: '0.76rem',
                  borderTop: '1px dashed var(--rule-strong)',
                  paddingTop: 8,
                  display: 'grid',
                  gap: 4,
                }}
              >
                {currentCodex.slotCDrops.map((d) => (
                  <div key={d.materialId}>
                    <span className="status-tag ether">Slot C 稀有</span>{' '}
                    <strong>{d.materialName}</strong>（{d.dropRateDetail}）·{' '}
                    <span style={{ color: 'var(--moss)', fontWeight: 600 }}>
                      保底计数 {d.pityCount}/{d.pityThreshold}
                      {d.guaranteedNext ? ' [下次必掉]' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: 灰棘堡实时行市与生态简报摘要 */}
        {tab === 'market' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
              第 {world.day} 日挂牌 · 产地封路时停补断货并触发稀缺溢价
            </div>
            <div className="ledger-list">
              {marketQuotes.slice(0, 7).map((q) => (
                <div key={q.materialId} className="ledger-row" style={{ paddingBlock: 7 }}>
                  <div className="ledger-row-head">
                    <span style={{ fontSize: '0.82rem' }}>
                      <strong>{q.name}</strong>{' '}
                      {q.blockaded && <span className="status-tag wine">封路稀缺</span>}
                    </span>
                    <span style={{ fontSize: '0.8rem', fontFamily: 'var(--font-index)' }}>
                      买 <b style={{ color: 'var(--wine)' }}>{q.buyPrice}</b> / 卖{' '}
                      <b>{q.sellPrice}</b> 铜
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                    较基准 {q.changeFromBasePct >= 0 ? `+${q.changeFromBasePct}%` : `${q.changeFromBasePct}%`} ·{' '}
                    {q.stockStatusLabel} · 持有 {player.inventory.materials[q.materialId] ?? 0}
                  </div>
                </div>
              ))}
            </div>

            <details style={{ borderTop: '1px solid var(--rule)', paddingTop: 8 }}>
              <summary style={{ cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                展开今日《生态简报》（{dailyBriefings.length} 条）
              </summary>
              <div style={{ marginTop: 8 }}>
                <EcologyBriefingCard day={world.day} items={dailyBriefings} compact />
              </div>
            </details>
          </div>
        )}
      </section>

      {/* 三、实时编年史手记流 */}
      <section className="folio-block subtle">
        <div className="folio-block-head">
          <h3 className="folio-block-title">冒险手记</h3>
          <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
            共 {logs.length} 笔实录
          </span>
        </div>

        <div className="chronicle-log-stream" aria-live="polite">
          {[...logs].reverse().slice(0, 24).map((entry) => (
            <div key={entry.id} className={`chronicle-log-entry ${classifyLog(entry)}`}>
              <time>
                D{entry.day}·{String(entry.hour).padStart(2, '0')}:00
              </time>
              <span>{entry.message}</span>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
