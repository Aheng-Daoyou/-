import { useEffect, useState } from 'react';
import {
  buildAllFactionStandings,
  buildAllMonsterCodexEntries,
  buildNpcBondViews,
  buildStoryChapterViews,
  computePlayerStats,
  CONSUMABLES_DATA,
  getClassById,
  getEquipmentById,
  getEquippedIdList,
  getMaterialById,
  getMaterialMarketQuotes,
  getMaterialReverseInfo,
  getMonsterById,
  getNodeById,
  isEquipmentAllowedForClass,
  NPCS_DATA,
  type EquipmentData,
  type EquipmentSlot,
  type GameLogEntry,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import MarketBoard from '../codex/MarketBoard.tsx';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { EditorialDrawer } from '../components/ChronicleOrnament.tsx';
import AstralNodeMapCanvas from './AstralNodeMapCanvas.tsx';

const BATTLE_ART_MAP = import.meta.glob('../art/battles/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

export type DockModuleId = 'bag' | 'map' | 'codex' | 'market' | 'log';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '主手武器',
  ARMOR: '胸甲护具',
  ACCESSORY: '星素饰品',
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
    case 'STORY_CHAPTER_UNLOCKED':
    case 'STORY_CHOICE_MADE':
    case 'NPC_BOND_UP':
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
      return '';
  }
}

export default function DockModulesOverlay({
  moduleId,
  onClose,
}: {
  readonly moduleId: DockModuleId;
  readonly onClose: () => void;
}) {
  const gameState = useGameStore((s) => s.gameState);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const useConsumable = useGameStore((s) => s.useConsumable);
  const equip = useGameStore((s) => s.equip);
  const unequip = useGameStore((s) => s.unequip);
  const chooseStoryBranch = useGameStore((s) => s.chooseStoryBranch);

  const [bagSub, setBagSub] = useState<'all' | 'gear' | 'materials'>('all');
  const [selectedMatId, setSelectedMatId] = useState<string | null>(null);
  const [codexIdx, setCodexIdx] = useState(0);
  const [marketSub, setMarketSub] = useState<'board' | 'briefing'>('board');
  const [logSub, setLogSub] = useState<'story' | 'factions' | 'bonds' | 'events'>('story');

  useEffect(() => {
    if (moduleId !== 'map') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moduleId, onClose]);

  if (!gameState) return null;

  const { player, activeCombat, logs } = gameState;
  const inCombat = Boolean(activeCombat);

  // === 全屏展开的古典羊皮卷大地图画桌（彻底告别小黑弹窗！） ===
  if (moduleId === 'map') {
    return (
      <div
        className="v7-atlas-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="卡莱恩北境边疆舆图"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <AstralNodeMapCanvas onNavigated={onClose} onClose={onClose} />
      </div>
    );
  }

  if (moduleId === 'market') {
    return (
      <EditorialDrawer
        indexCode="金色天平分号"
        title="灰棘堡行市货架与每日生态简报"
        subtitle="每日清晨随四层生态密度演进实时波动，掌握低买高卖与采集决策先机。"
        wide
        onClose={onClose}
      >
        <div className="editorial-tabs">
          <button
            type="button"
            className={`editorial-tab ${marketSub === 'board' ? 'active' : ''}`}
            onClick={() => setMarketSub('board')}
          >
            行市动态货架
          </button>
          <button
            type="button"
            className={`editorial-tab ${marketSub === 'briefing' ? 'active' : ''}`}
            onClick={() => setMarketSub('briefing')}
          >
            每日生态简报（{gameState.dailyBriefings.length}）
          </button>
        </div>

        {marketSub === 'board' ? (
          <MarketBoard
            day={gameState.world.day}
            quotes={getMaterialMarketQuotes(gameState)}
            ownedMaterials={player.inventory.materials}
          />
        ) : (
          <EcologyBriefingCard
            day={gameState.world.day}
            items={gameState.dailyBriefings}
            aiDispatch={aiNarrative.ecologyEvent}
          />
        )}
      </EditorialDrawer>
    );
  }

  if (moduleId === 'log') {
    const storyViews = buildStoryChapterViews(gameState);
    const factionStandings = buildAllFactionStandings(gameState);
    const bondViews = buildNpcBondViews(gameState);
    const availableCount = storyViews.filter((v) => v.status === 'AVAILABLE').length;
    const completedCount = storyViews.filter((v) => v.status === 'COMPLETED').length;

    return (
      <EditorialDrawer
        indexCode={`卡莱恩编年史 · 主线 ${completedCount}/${storyViews.length} 幕`}
        title="卡莱恩编年史 · 宗教势力与人物志"
        subtitle="查阅五幕主线进程与宗教抉择、六大势力声望权益、灰棘堡人物羁绊与确定性事件日志。"
        wide
        onClose={onClose}
      >
        <div className="editorial-tabs" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`editorial-tab ${logSub === 'story' ? 'active' : ''}`}
            onClick={() => setLogSub('story')}
          >
            五幕主线编年史 {availableCount > 0 ? `(${availableCount} 待抉择)` : ''}
          </button>
          <button
            type="button"
            className={`editorial-tab ${logSub === 'factions' ? 'active' : ''}`}
            onClick={() => setLogSub('factions')}
          >
            宗教与六大势力 ({factionStandings.length})
          </button>
          <button
            type="button"
            className={`editorial-tab ${logSub === 'bonds' ? 'active' : ''}`}
            onClick={() => setLogSub('bonds')}
          >
            人物志与羁绊网 ({bondViews.length})
          </button>
          <button
            type="button"
            className={`editorial-tab ${logSub === 'events' ? 'active' : ''}`}
            onClick={() => setLogSub('events')}
          >
            事实日志 ({logs.length})
          </button>
        </div>

        {logSub === 'story' && (
          <div className="ledger-list" style={{ maxHeight: '62vh', overflowY: 'auto', paddingRight: 4 }}>
            {storyViews.map(({ chapter, status, chosenId, chosenOutcomeText }) => {
              const cond = chapter.unlockCondition;
              const reqParts: string[] = [`Lv.${cond.minLevel}`];
              if (cond.minDay > 1) reqParts.push(`第 ${cond.minDay} 日后`);
              if (cond.visitedNodeId) reqParts.push(`抵达「${getNodeById(cond.visitedNodeId).name}」`);
              if (cond.defeatedMonsterId) reqParts.push(`讨伐「${getMonsterById(cond.defeatedMonsterId).name}」`);

              return (
                <article
                  key={chapter.id}
                  className="ledger-row"
                  style={{
                    borderColor:
                      status === 'AVAILABLE'
                        ? 'rgba(229, 184, 102, 0.52)'
                        : status === 'COMPLETED'
                          ? 'rgba(72, 168, 120, 0.35)'
                          : 'rgba(130, 145, 175, 0.16)',
                    opacity: status === 'LOCKED' ? 0.68 : 1,
                  }}
                >
                  <div className="ledger-row-head">
                    <span className="ledger-row-title">
                      <span className="ink-stamp-badge">第 {chapter.actNumber} 幕</span>
                      {chapter.title}
                    </span>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color:
                          status === 'AVAILABLE'
                            ? 'var(--gold-accent)'
                            : status === 'COMPLETED'
                              ? 'var(--emerald)'
                              : 'var(--ink-dim)',
                      }}
                    >
                      {status === 'AVAILABLE'
                        ? '★ 待作出抉择'
                        : status === 'COMPLETED'
                          ? '✓ 已载入编年史'
                          : `未解锁 · 需 ${reqParts.join(' · ')}`}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-dim)', marginBottom: 6 }}>
                    {chapter.subtitle} —— {chapter.summary}
                  </div>

                  {status !== 'LOCKED' && (
                    <p className="ledger-row-desc" style={{ lineHeight: 1.7, marginBottom: 10 }}>
                      {chapter.prose}
                    </p>
                  )}

                  {status === 'AVAILABLE' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {chapter.choices.map((choice) => (
                        <button
                          key={choice.id}
                          type="button"
                          className="v8-mini-btn"
                          style={{
                            textAlign: 'left',
                            padding: '10px 14px',
                            borderColor: 'rgba(229, 184, 102, 0.42)',
                            background: 'rgba(25, 34, 54, 0.72)',
                          }}
                          onClick={() => chooseStoryBranch(chapter.id, choice.id)}
                        >
                          <div style={{ fontWeight: 600, color: 'var(--ink-strong)' }}>
                            ◆ {choice.label}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--gold-accent)', marginTop: 3 }}>
                            声望 +{choice.reputationDelta} · 好感 +{choice.affinityDelta}
                            {choice.copperDelta > 0 ? ` · 赏金 +${choice.copperDelta} 铜` : ''}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {status === 'COMPLETED' && chosenOutcomeText && (
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'rgba(30, 56, 48, 0.32)',
                        border: '1px solid rgba(82, 184, 134, 0.3)',
                        fontSize: '0.8rem',
                        color: 'var(--ink-strong)',
                      }}
                    >
                      <strong style={{ color: 'var(--emerald)' }}>
                        已定立场（
                        {chapter.choices.find((c) => c.id === chosenId)?.label ?? '已记录'}）：
                      </strong>
                      {chosenOutcomeText}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {logSub === 'factions' && (
          <div className="ledger-list" style={{ maxHeight: '62vh', overflowY: 'auto', paddingRight: 4 }}>
            {factionStandings.map((f) => (
              <article key={f.factionId} className="ledger-row">
                <div className="ledger-row-head">
                  <span className="ledger-row-title">
                    <span className="ink-stamp-badge">{f.currentRank.label}</span>
                    {f.name}
                    <small style={{ color: 'var(--ink-dim)', fontWeight: 400, marginLeft: 6 }}>
                      {f.englishName}
                    </small>
                  </span>
                  <span style={{ color: 'var(--gold-accent)', fontSize: '0.8rem', fontWeight: 600 }}>
                    {f.points} 声望
                    {f.nextRank ? ` / ${f.nextRank.minPoints} (${f.nextRank.label})` : ' (已达当前上限)'}
                  </span>
                </div>
                <p className="ledger-row-desc" style={{ marginBottom: 8 }}>
                  {f.description}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {f.perks.map((perk) => (
                    <div
                      key={perk.id}
                      style={{
                        fontSize: '0.78rem',
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: perk.unlocked
                          ? 'rgba(42, 74, 58, 0.35)'
                          : 'rgba(18, 24, 38, 0.55)',
                        border: perk.unlocked
                          ? '1px solid rgba(90, 196, 136, 0.36)'
                          : '1px solid rgba(130, 145, 175, 0.16)',
                        color: perk.unlocked ? 'var(--ink-strong)' : 'var(--ink-dim)',
                      }}
                    >
                      <strong>
                        [{perk.unlocked ? '已生效' : `需${perk.requiredRankLabel}`}] {perk.label}
                      </strong>
                      <span style={{ marginLeft: 8, opacity: 0.85 }}>{perk.description}</span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}

        {logSub === 'bonds' && (
          <div className="ledger-list" style={{ maxHeight: '62vh', overflowY: 'auto', paddingRight: 4 }}>
            {bondViews.map(({ npc, factionName, affinity, maxAffinity, currentTier, progressPct, unlockedSecretIndices }) => (
              <article key={npc.id} className="ledger-row">
                <div className="ledger-row-head">
                  <span className="ledger-row-title">
                    <span className="ink-stamp-badge">{npc.title}</span>
                    {npc.name}
                    <small style={{ color: 'var(--ink-dim)', fontWeight: 400, marginLeft: 6 }}>
                      {factionName} · {npc.location}
                    </small>
                  </span>
                  <span style={{ color: 'var(--gold-accent)', fontSize: '0.8rem', fontWeight: 600 }}>
                    {currentTier ? `「${currentTier.title}」` : '初识'} · 好感 {affinity}/{maxAffinity} ({progressPct}%)
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--emerald)', marginBottom: 4 }}>
                  性格特质：{npc.personality}
                </div>
                <p className="ledger-row-desc" style={{ marginBottom: 8 }}>
                  {npc.bio}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {npc.relations.map((rel) => {
                    const targetName =
                      NPCS_DATA.find((n) => n.id === rel.targetNpcId)?.name ?? rel.targetNpcId;
                    return (
                      <span
                        key={`${npc.id}-${rel.targetNpcId}`}
                        title={rel.detail}
                        style={{
                          fontSize: '0.73rem',
                          padding: '3px 8px',
                          borderRadius: 999,
                          background: 'rgba(26, 36, 58, 0.75)',
                          border: '1px solid rgba(196, 174, 128, 0.28)',
                          color: 'var(--ink-base)',
                        }}
                      >
                        与 {targetName}：<b>{rel.relationLabel}</b> — {rel.detail}
                      </span>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {npc.bondTiers.map((tier, idx) => {
                    const unlocked = unlockedSecretIndices.includes(idx) || affinity >= tier.minAffinity;
                    return (
                      <div
                        key={`${npc.id}-tier-${tier.minAffinity}`}
                        style={{
                          fontSize: '0.77rem',
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: unlocked
                            ? 'rgba(54, 42, 22, 0.42)'
                            : 'rgba(14, 20, 32, 0.5)',
                          border: unlocked
                            ? '1px solid rgba(229, 184, 102, 0.4)'
                            : '1px solid rgba(120, 136, 168, 0.14)',
                          color: unlocked ? 'var(--ink-strong)' : 'var(--ink-dim)',
                        }}
                      >
                        <strong>
                          [{unlocked ? `已解锁 · 好感 ${tier.minAffinity}` : `未解锁 · 需好感 ${tier.minAffinity}`}] {tier.title}：
                        </strong>
                        {unlocked ? tier.secretNote : '继续完成其所属势力委托、主线抉择或日常交互即可揭开这段往事。'}
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}

        {logSub === 'events' && (
          <div className="chronicle-log-stream" style={{ maxHeight: '60vh' }}>
            {logs.length === 0 ? (
              <div style={{ color: 'var(--ink-dim)', fontSize: '0.84rem' }}>尚无记录，启程探索北境荒野吧。</div>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className={`chronicle-log-entry ${classifyLog(entry)}`}>
                  <time>
                    第{entry.day}日 {String(entry.hour).padStart(2, '0')}:00
                  </time>
                  <span>{entry.message}</span>
                </div>
              ))
            )}
          </div>
        )}
      </EditorialDrawer>
    );
  }

  if (moduleId === 'codex') {
    const entries = buildAllMonsterCodexEntries(gameState.codex, gameState.pityTracker);
    const current = entries[Math.min(codexIdx, entries.length - 1)] ?? entries[0];
    const knownCount = entries.filter((e) => e.tier > 0).length;

    return (
      <EditorialDrawer
        indexCode={`北境生态图鉴 · 已识 ${knownCount}/${entries.length}`}
        title="北境魔物生态渐进图鉴"
        subtitle="随遭遇与讨伐次数逐步解锁魔物形貌、弱点解剖与稀有部位保底计数。"
        wide
        onClose={onClose}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {entries.map((entry, idx) => (
            <button
              key={entry.monsterId}
              type="button"
              className={`editorial-tab ${idx === codexIdx ? 'active' : ''}`}
              onClick={() => setCodexIdx(idx)}
            >
              {entry.displayName}
              <span style={{ marginLeft: 6, opacity: 0.72, fontSize: '0.7rem' }}>Lv.{entry.tier}</span>
            </button>
          ))}
        </div>

        {current && (
          <div className="codex-showcase-card">
            <div className="codex-portrait-stage v13-codex-plate">
              <img
                src={BATTLE_ART_MAP[`../art/battles/${current.monsterId}.webp`] ?? ART_ASSET_OVERRIDES[current.monsterId]}
                alt={current.displayName}
                className={`v13-codex-plate-img ${current.tier === 0 ? 'unknown' : ''}`}
              />
              {current.tier === 0 && (
                <div className="v13-codex-unknown-seal" aria-hidden="true">?</div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ledger-row-head">
                <strong style={{ fontSize: '1.3rem', fontFamily: 'var(--font-display)', color: 'var(--ink-light)' }}>
                  {current.displayName}
                </strong>
                <span className={`status-tag ${current.tier === 3 ? 'moss' : current.tier > 0 ? 'gold' : ''}`}>
                  {CODEX_TIER_NAMES[current.tier]}
                </span>
              </div>

              <div className="ledger-chips">
                <span className="status-tag ink">栖息区域：{current.regionName}</span>
                {current.nicheLabel && <span className="status-tag gold">生态位：{current.nicheLabel}</span>}
                <span className="status-tag">遭遇 {current.encounters} · 讨伐 {current.kills}</span>
                {current.stats && (
                  <span className="status-tag wine">
                    生命 {current.stats.hp} · 初始岩甲 {current.stats.initialArmorStacks} 层
                  </span>
                )}
              </div>

              {current.mechanicSummary ? (
                <p className="ledger-row-desc" style={{ color: 'var(--ink-light)', fontSize: '0.84rem' }}>
                  <strong>战术弱点：</strong>{current.mechanicSummary}
                </p>
              ) : (
                <p className="ledger-row-desc">继续讨伐该魔物以解锁 Lv.2 弱点解剖与 Lv.3 稀有保底详情。</p>
              )}

              <div className="codex-drops-row">
                {current.slotABDrops.map((d) => {
                  const ic = getItemIconUrl(d.materialId);
                  return (
                    <div key={`${d.slot}-${d.materialId}`} className="codex-drop-pill">
                      {ic && <img src={ic} alt={d.materialName} />}
                      <span>
                        <strong>{d.materialName}</strong>
                        <small>{d.dropRateDetail}</small>
                      </span>
                    </div>
                  );
                })}
                {current.slotCDrops.map((d) => {
                  const ic = getItemIconUrl(d.materialId);
                  return (
                    <div key={`C-${d.materialId}`} className="codex-drop-pill rare">
                      {ic && <img src={ic} alt={d.materialName} />}
                      <span>
                        <strong>{d.materialName}</strong>
                        <small>
                          稀有{d.pityThreshold !== undefined ? ` · 保底 ${d.pityCount ?? 0}/${d.pityThreshold}` : ''}
                        </small>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </EditorialDrawer>
    );
  }

  // === 行囊兵装（动态半身肖像 + 三大装具槽 + 图示化行囊） ===
  const cls = getClassById(player.classId);
  const stats = computePlayerStats(player.classId, player.level, getEquippedIdList(player.equipped));
  const bagEquip = Object.entries(player.inventory.equipment).filter(([, qty]) => qty > 0);
  const bagMats = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);
  const activeMatId =
    selectedMatId && (player.inventory.materials[selectedMatId] ?? 0) > 0
      ? selectedMatId
      : bagMats[0]?.[0] ?? null;
  const activeMat = activeMatId ? getMaterialById(activeMatId) : null;
  const activeMatRev = activeMatId ? getMaterialReverseInfo(activeMatId) : null;

  return (
    <EditorialDrawer
      indexCode="开拓者行囊"
      title={`${player.name} · ${cls.name}（Lv.${player.level}）`}
      subtitle="左侧检视穿戴兵甲与六维战力；右侧直接取用随身药剂、换装或点击材料溯源用途。"
      wide
      onClose={onClose}
    >
      <div className="paperdoll-layout">
        <div className="paperdoll-left">
          <div className="paperdoll-stage">
            <div className="paperdoll-bust-frame">
              <img
                src={ART_ASSET_OVERRIDES[player.classId]}
                alt={cls.name}
                className="paperdoll-hero-img"
              />
            </div>
            <div className="paperdoll-slots-col">
              {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
                const eqId = player.equipped[slot];
                const eq = eqId ? getEquipmentById(eqId) : null;
                const ic = eqId ? getItemIconUrl(eqId) : undefined;
                return (
                  <div key={slot} className={`equip-slot-medallion ${eq ? 'equipped' : ''}`}>
                    <div className="equip-slot-icon">
                      {ic ? (
                        <img src={ic} alt={eq?.name ?? SLOT_LABELS[slot]} />
                      ) : (
                        <span className="equip-slot-empty">{SLOT_LABELS[slot].slice(0, 2)}</span>
                      )}
                    </div>
                    <div className="equip-slot-text">
                      <span className="equip-slot-kicker">{SLOT_LABELS[slot]}</span>
                      <strong>{eq ? eq.name : '未穿戴'}</strong>
                      <small>{eq ? formatEqStats(eq) : '可于铁匠铺锻造'}</small>
                    </div>
                    {eq && !inCombat && (
                      <button
                        type="button"
                        className="btn-quiet"
                        style={{ fontSize: '0.7rem', padding: '3px 7px' }}
                        onClick={() => unequip(slot)}
                      >
                        卸下
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="paperdoll-stats-strip">
            {[
              { k: '生命', v: `${player.hp}/${stats.maxHp}`, c: '#f28b99' },
              { k: '星素', v: `${player.ether}/${stats.maxEther}`, c: '#c5b8f8' },
              { k: '物攻', v: stats.atk, c: '#fcf6e8' },
              { k: '魔攻', v: stats.matk, c: '#fcf6e8' },
              { k: '护防', v: stats.def, c: '#fcf6e8' },
              { k: '先攻', v: stats.spd, c: '#74e0a8' },
            ].map((s) => (
              <div key={s.k} className="paperdoll-stat-cell">
                <span>{s.k}</span>
                <b style={{ color: s.c }}>{s.v}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="paperdoll-right">
          <div className="pouch-row">
            {CONSUMABLES_DATA.map((cons) => {
              const qty = player.inventory.consumables[cons.id] ?? 0;
              const ic = getItemIconUrl(cons.id);
              return (
                <div key={cons.id} className="pouch-item-card">
                  <div className="stall-icon-frame item-rarity-uncommon">
                    {ic && <img src={ic} alt={cons.name} />}
                    <span className="stall-owned-badge">×{qty}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ color: 'var(--ink-light)', fontSize: '0.88rem' }}>{cons.name}</strong>
                      <button
                        type="button"
                        className="btn-ink-line moss sm"
                        disabled={inCombat || qty < 1}
                        onClick={() => useConsumable(cons.id)}
                      >
                        使用
                      </button>
                    </div>
                    <p className="ledger-row-desc" style={{ marginTop: 3, fontSize: '0.73rem' }}>
                      {cons.effect.type === 'HEAL_HP'
                        ? `恢复 ${cons.effect.amount} 点生命`
                        : `回复 ${cons.effect.amount} 点星素`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="editorial-tabs" style={{ paddingBottom: 8 }}>
            <button type="button" className={`editorial-tab ${bagSub === 'all' ? 'active' : ''}`} onClick={() => setBagSub('all')}>
              全部物品（{bagEquip.length + bagMats.length}）
            </button>
            <button type="button" className={`editorial-tab ${bagSub === 'gear' ? 'active' : ''}`} onClick={() => setBagSub('gear')}>
              兵甲装备（{bagEquip.length}）
            </button>
            <button type="button" className={`editorial-tab ${bagSub === 'materials' ? 'active' : ''}`} onClick={() => setBagSub('materials')}>
              材料物产（{bagMats.length}）
            </button>
          </div>

          {(bagSub === 'all' || bagSub === 'gear') && bagEquip.length > 0 && (
            <div className="bag-equip-list">
              {bagEquip.map(([eqId, qty]) => {
                const eq = getEquipmentById(eqId);
                const allowed = isEquipmentAllowedForClass(eq, player.classId);
                const ic = getItemIconUrl(eqId);
                return (
                  <div key={eqId} className="bag-equip-row">
                    <div className="stall-icon-frame item-rarity-rare">
                      {ic && <img src={ic} alt={eq.name} />}
                      {qty > 1 && <span className="stall-owned-badge">×{qty}</span>}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ color: 'var(--ink-light)', fontSize: '0.88rem' }}>{eq.name}</strong>
                        <span className="status-tag gold">{SLOT_LABELS[eq.slot]}</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--emerald)', marginTop: 2 }}>{formatEqStats(eq)}</div>
                      {eq.affix && <div style={{ fontSize: '0.71rem', color: 'var(--ink-dim)', marginTop: 2 }}>{eq.affix.description}</div>}
                    </div>
                    <button type="button" className="btn-ink-line gold sm" disabled={inCombat || !allowed} onClick={() => equip(eqId)}>
                      {allowed ? '穿戴' : '不适用'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {(bagSub === 'all' || bagSub === 'materials') && (
            <>
              {bagMats.length === 0 && bagEquip.length === 0 ? (
                <div className="bag-empty-hint">
                  行囊目前空空如也——展开北境舆图前往「青苔林道」或「赤铁矿谷」采集与讨伐，战利品将在此陈列。
                </div>
              ) : bagMats.length > 0 ? (
                <>
                  <div className="item-icon-grid">
                    {bagMats.map(([matId, qty]) => {
                      const mat = getMaterialById(matId);
                      const ic = getItemIconUrl(matId);
                      const rarity = mat.rarity === 'RARE' ? 'rare' : mat.rarity === 'UNCOMMON' ? 'uncommon' : 'common';
                      return (
                        <button
                          key={matId}
                          type="button"
                          className={`item-tile item-rarity-${rarity} ${activeMatId === matId ? 'selected' : ''}`}
                          title={`${mat.name} ×${qty}`}
                          onClick={() => setSelectedMatId(matId)}
                        >
                          {ic && <img src={ic} alt={mat.name} />}
                          <span className="item-tile-qty">×{qty}</span>
                          <span className="item-tile-name">{mat.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeMat && (
                    <div className="item-inspector-box">
                      <div className="ledger-row-head">
                        <strong style={{ color: 'var(--ink-light)', fontSize: '0.92rem' }}>
                          {activeMat.name}{' '}
                          <span style={{ color: 'var(--gold-accent)', fontSize: '0.74rem' }}>
                            （{activeMat.rarityLabel} · 基准 {activeMat.basePrice} 铜）
                          </span>
                        </strong>
                      </div>
                      <p className="ledger-row-desc" style={{ marginTop: 4 }}>{activeMat.description}</p>
                      {activeMatRev && (
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-dim)', marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <div>
                            <b style={{ color: 'var(--emerald)' }}>产地：</b>
                            {[
                              ...activeMatRev.sources.gatherNodes.map((g) => g.nodeName),
                              ...activeMatRev.sources.monsters.map((m) => m.monsterName),
                              ...(activeMatRev.sources.shop.available ? ['金色天平商行'] : []),
                              ...activeMatRev.sources.recipes.map((r) => r.recipeName),
                            ].join(' · ') || '北境探索'}
                          </div>
                          <div>
                            <b style={{ color: 'var(--gold-accent)' }}>用途：</b>
                            {[
                              ...activeMatRev.usages.recipes.map((r) => `锻造「${r.outputName}」`),
                              ...activeMatRev.usages.quests.map((q) => `委托「${q.questName}」`),
                              ...activeMatRev.usages.promotions.map((p) => `二转「${p.className}」`),
                            ].join(' · ') || '商行出售变现'}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </EditorialDrawer>
  );
}
