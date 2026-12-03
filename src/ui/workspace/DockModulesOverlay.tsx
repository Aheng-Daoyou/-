import { useEffect, useState } from 'react';
import {
  buildAllFactionStandings,
  buildAllMonsterCodexEntries,
  buildNpcBondViews,
  buildStoryChapterViews,
  getMaterialMarketQuotes,
  getMonsterById,
  getNodeById,
  NPCS_DATA,
  WORLD_CODEX_DATA,
  type GameLogEntry,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import MarketBoard from '../codex/MarketBoard.tsx';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { EditorialDrawer } from '../components/ChronicleOrnament.tsx';
import AstralNodeMapCanvas from './AstralNodeMapCanvas.tsx';
import CharacterBagModal from './CharacterBagModal.tsx';
import codexStyles from './DockCodexStage.module.css';

/**
 * 图鉴生态微缩舞台：区域柔焦战斗背景 + 标准魔物立绘 + 贴地阴影。
 * 早期写实摄影风 battles/mon_*.webp 已移除（省去约 4.5 MB 打包冗余），
 * 图鉴与实战立绘 100% 同源（plates/mon_*.webp）。
 */
const ARENA_ART_MAP = import.meta.glob('../art/arenas/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const SCENE_ART_MAP = import.meta.glob('../art/scenes/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const STORY_THEATER_MAP: Readonly<Record<string, { readonly sceneKey: string; readonly npcs: readonly string[] }>> = {
  ch1_greythorn_arrival: { sceneKey: 'town', npcs: ['npc_erin', 'npc_holger'] },
  ch2_starmoss_omen: { sceneKey: 'moss_hollow', npcs: ['npc_aldor', 'npc_liana'] },
  ch3_iron_gorge_tremor: { sceneKey: 'iron_gorge', npcs: ['npc_holger', 'npc_liana'] },
  ch4_faith_crossroads: { sceneKey: 'tavern', npcs: ['npc_selina', 'npc_aldor'] },
  ch5_froststar_echo: { sceneKey: 'frost_sanctum', npcs: ['npc_erin', 'npc_mira'] },
};

const ARENA_BY_REGION: Readonly<Record<string, string>> = {
  region_greythorn: 'arena_moss',
  region_moss_trail: 'arena_moss',
  region_red_iron_gorge: 'arena_gorge',
  region_froststar_rift: 'arena_frost',
};

export type DockModuleId = 'bag' | 'map' | 'codex' | 'market' | 'log';

const CODEX_TIER_NAMES: Record<0 | 1 | 2 | 3, string> = {
  0: '未遭遇 · 待辨识',
  1: 'Lv.1 形貌记录',
  2: 'Lv.2 弱点与常规解剖',
  3: 'Lv.3 完整解剖与保底',
};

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
  initialFocusNodeId,
  onClose,
}: {
  readonly moduleId: DockModuleId;
  readonly initialFocusNodeId?: string | null;
  readonly onClose: () => void;
}) {
  const gameState = useGameStore((s) => s.gameState);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const chooseStoryBranch = useGameStore((s) => s.chooseStoryBranch);

  const [codexIdx, setCodexIdx] = useState(0);
  const [marketSub, setMarketSub] = useState<'board' | 'briefing'>('board');
  const [logSub, setLogSub] = useState<'world' | 'story' | 'factions' | 'bonds' | 'events'>('story');
  const [worldVolIdx, setWorldVolIdx] = useState(0);

  useEffect(() => {
    if (moduleId !== 'map') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moduleId, onClose]);

  if (!gameState) return null;

  const { player, logs } = gameState;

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
        <AstralNodeMapCanvas
          initialFocusNodeId={initialFocusNodeId}
          onNavigated={onClose}
          onClose={onClose}
        />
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
            className={`editorial-tab ${logSub === 'world' ? 'active' : ''}`}
            onClick={() => setLogSub('world')}
          >
            大陆起源与势力碰撞 ({WORLD_CODEX_DATA.length} 卷)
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

        {logSub === 'world' && (() => {
          const activeVol = WORLD_CODEX_DATA[Math.min(worldVolIdx, WORLD_CODEX_DATA.length - 1)] ?? WORLD_CODEX_DATA[0];
          return (
            <div className="tome-codex-layout">
              <nav className="tome-codex-toc" aria-label="卡莱恩世界典籍目录">
                {WORLD_CODEX_DATA.map((vol, idx) => (
                  <button
                    key={vol.id}
                    type="button"
                    className={`tome-toc-btn ${idx === worldVolIdx ? 'active' : ''}`}
                    onClick={() => setWorldVolIdx(idx)}
                  >
                    <span className="tome-toc-kicker">{vol.volume}</span>
                    <strong>{vol.title}</strong>
                  </button>
                ))}
              </nav>

              {activeVol && (
                <article className="tome-codex-page">
                  <header className="tome-page-head">
                    <span className="kicker-tag">{activeVol.volume}</span>
                    <h3>{activeVol.title}</h3>
                    <p className="tome-page-sub">{activeVol.subtitle}</p>
                  </header>
                  <blockquote className="tome-epigraph">{activeVol.epigraph}</blockquote>
                  <div className="tome-sections">
                    {activeVol.sections.map((sec) => (
                      <section key={sec.heading} className="tome-section-block">
                        <h4>{sec.heading}</h4>
                        <p>{sec.body}</p>
                      </section>
                    ))}
                  </div>
                </article>
              )}
            </div>
          );
        })()}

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
                  className={`ledger-row tome-story-card status-${status.toLowerCase()}`}
                >
                  <div className="ledger-row-head">
                    <span className="ledger-row-title">
                      <span className="ink-stamp-badge">第 {chapter.actNumber} 幕</span>
                      {chapter.title}
                    </span>
                    <span
                      className={`tome-story-state state-${status.toLowerCase()}`}
                    >
                      {status === 'AVAILABLE'
                        ? '★ 待作出抉择'
                        : status === 'COMPLETED'
                          ? '✓ 已载入编年史'
                          : `未解锁 · 需 ${reqParts.join(' · ')}`}
                    </span>
                  </div>
                  <div className="tome-story-subtitle">
                    {chapter.subtitle} —— {chapter.summary}
                  </div>

                  {status !== 'LOCKED' && (() => {
                    const theater = STORY_THEATER_MAP[chapter.id];
                    const sceneUrl = theater ? SCENE_ART_MAP[`../art/scenes/${theater.sceneKey}.webp`] : undefined;
                    return (
                      <>
                        {theater && sceneUrl && (
                          <div className="v24-story-theater-head">
                            <img src={sceneUrl} alt={chapter.title} className="v24-story-theater-bg" />
                            <div className="v24-story-theater-scrim" aria-hidden="true" />
                            <div className="v24-story-theater-copy">
                              <strong>{chapter.title}</strong>
                              <small>{chapter.summary}</small>
                            </div>
                            <div className="v24-story-theater-npcs" aria-hidden="true">
                              {theater.npcs.map((npcId) =>
                                ART_ASSET_OVERRIDES[npcId] ? (
                                  <img
                                    key={npcId}
                                    src={ART_ASSET_OVERRIDES[npcId]}
                                    alt={npcId}
                                    className="v24-story-theater-npc"
                                  />
                                ) : null,
                              )}
                            </div>
                          </div>
                        )}
                        <p className="ledger-row-desc tome-story-prose">
                          {chapter.prose}
                        </p>
                      </>
                    );
                  })()}

                  {status === 'AVAILABLE' && (
                    <div className="tome-choice-stack">
                      {chapter.choices.map((choice) => (
                        <button
                          key={choice.id}
                          type="button"
                          className="tome-choice-btn"
                          onClick={() => chooseStoryBranch(chapter.id, choice.id)}
                        >
                          <div className="tome-choice-label">
                            ◆ {choice.label}
                          </div>
                          <div className="tome-choice-meta">
                            声望 +{choice.reputationDelta} · 好感 +{choice.affinityDelta}
                            {choice.copperDelta > 0 ? ` · 赏金 +${choice.copperDelta} 铜` : ''}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {status === 'COMPLETED' && chosenOutcomeText && (
                    <div className="tome-outcome-box">
                      <strong>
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
                  <span style={{ color: 'var(--gold-accent)', fontSize: '0.8rem', fontWeight: 700 }}>
                    {f.points} 声望
                    {f.nextRank ? ` / ${f.nextRank.minPoints} (${f.nextRank.label})` : ' (已达当前上限)'}
                  </span>
                </div>
                <p className="ledger-row-desc" style={{ marginBottom: 8 }}>
                  {f.description}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {f.perks.map((perk) => (
                    <div
                      key={perk.id}
                      className={`tome-perk-row ${perk.unlocked ? 'unlocked' : 'locked'}`}
                    >
                      <strong>
                        [{perk.unlocked ? '已生效' : `需${perk.requiredRankLabel}`}] {perk.label}
                      </strong>
                      <span style={{ marginLeft: 8 }}>{perk.description}</span>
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
              <article key={npc.id} className="ledger-row v24-bond-card">
                <div className="v24-bond-portrait">
                  {ART_ASSET_OVERRIDES[npc.id] && (
                    <img src={ART_ASSET_OVERRIDES[npc.id]} alt={npc.name} />
                  )}
                  <div className="v24-bond-portrait-label">
                    {npc.name.split(' ')[0]} · 好感 {affinity}/{maxAffinity}
                  </div>
                </div>
                <div className="v24-bond-detail">
                  <div className="ledger-row-head">
                    <span className="ledger-row-title">
                      <span className="ink-stamp-badge">{npc.title}</span>
                      {npc.name}
                      <small style={{ color: 'var(--ink-dim)', fontWeight: 400, marginLeft: 6 }}>
                        {factionName} · {npc.location}
                      </small>
                    </span>
                    <span style={{ color: 'var(--gold-accent)', fontSize: '0.8rem', fontWeight: 700 }}>
                      {currentTier ? `「${currentTier.title}」` : '初识'} · ({progressPct}%)
                    </span>
                  </div>
                  <div className="v24-bond-progress-track" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(4, progressPct))}%` }} />
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--emerald)', fontWeight: 600, marginBottom: 4 }}>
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
                          className="tome-relation-pill"
                        >
                          与 {targetName}：<b>{rel.relationLabel}</b> — {rel.detail}
                        </span>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {npc.bondTiers.map((tier, idx) => {
                      const unlocked = unlockedSecretIndices.includes(idx) || affinity >= tier.minAffinity;
                      return (
                        <div
                          key={`${npc.id}-tier-${tier.minAffinity}`}
                          className={`tome-secret-row ${unlocked ? 'unlocked' : 'locked'}`}
                        >
                          <strong>
                            [{unlocked ? `已解锁 · 好感 ${tier.minAffinity}` : `未解锁 · 需好感 ${tier.minAffinity}`}] {tier.title}：
                          </strong>
                          {unlocked ? tier.secretNote : '继续完成其所属势力委托、主线抉择或日常交互即可揭开这段往事。'}
                        </div>
                      );
                    })}
                  </div>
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

        {current && (() => {
          const monster = getMonsterById(current.monsterId);
          const isLord = monster?.niche === 'LORD';
          const arenaKey = isLord ? 'arena_boss' : (ARENA_BY_REGION[monster?.regionId ?? ''] ?? 'arena_moss');
          const arenaUrl = ARENA_ART_MAP[`../art/arenas/${arenaKey}.webp`];
          const plateUrl = ART_ASSET_OVERRIDES[current.monsterId];
          const unknown = current.tier === 0;
          return (
          <div className="codex-showcase-card">
            <div className={`${codexStyles.codexStage} ${unknown ? codexStyles.stageUnknown : ''}`}>
              {arenaUrl && (
                <img src={arenaUrl} alt="" aria-hidden="true" className={codexStyles.arenaBackdrop} />
              )}
              <div className={codexStyles.arenaVignette} aria-hidden="true" />
              <div className={codexStyles.groundShadow} aria-hidden="true" />
              {plateUrl && (
                <img src={plateUrl} alt={current.displayName} className={codexStyles.monsterPlate} />
              )}
              {unknown && (
                <div className={codexStyles.unknownSeal} aria-hidden="true">?</div>
              )}
              <div className={codexStyles.stageCaption}>
                <span>{current.regionName}</span>
                <span className={codexStyles.captionSep} aria-hidden="true">◆</span>
                <span className={codexStyles.captionTier}>{CODEX_TIER_NAMES[current.tier]}</span>
              </div>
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
          );
        })()}
      </EditorialDrawer>
    );
  }

  // === 全屏无框角色与行囊（CharacterBagModal） ===
  return <CharacterBagModal initialTab="bag" onClose={onClose} />;
}
