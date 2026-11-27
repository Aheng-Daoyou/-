import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  buildAllFactionStandings,
  buildStoryChapterViews,
  computePlayerStats,
  CONSUMABLES_DATA,
  formatWorldClock,
  getClassById,
  getEquipmentById,
  getEquippedIdList,
  getMonsterById,
  getNextLevelExpRequired,
  getNodeById,
  getRegionById,
  getRegionPrimaryTradeEdgeId,
  NODES_DATA,
  type EdgeStatus,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import bossLairUrl from '../art/scenes/boss_lair.webp';
import ironGorgeUrl from '../art/scenes/iron_gorge.webp';
import mossTrailUrl from '../art/scenes/moss_trail.webp';
import townSceneUrl from '../art/scenes/town.webp';
import compassBadgeUrl from '../art/ui/ui_compass_badge.webp';
import portraitMedallionUrl from '../art/ui/ui_portrait_medallion.webp';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { CloseIcon } from '../components/Icons.tsx';
import ProducerDebugDrawer from '../debug/ProducerDebugDrawer.tsx';
import { SaveArchiveDrawer, SystemOptionsDrawer } from '../modals/SystemDrawers.tsx';
import AmbientCanvasFX from '../motion/AmbientCanvasFX.tsx';
import CombatModule from '../workspace/CombatModule.tsx';
import DockModulesOverlay, { type DockModuleId } from '../workspace/DockModulesOverlay.tsx';
import TownModule from '../workspace/TownModule.tsx';
import WildernessModule from '../workspace/WildernessModule.tsx';

const SCENE_URL_MAP = import.meta.glob('../art/scenes/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const ARENA_URL_MAP = import.meta.glob('../art/arenas/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function resolveNodeSceneUrl(nodeId: string, regionId: string): string {
  const byFile = (name: string) => SCENE_URL_MAP[`../art/scenes/${name}.webp`];
  if (nodeId === 'town_greythorn') return townSceneUrl;
  if (nodeId === 'moss_camp') return byFile('moss_camp') ?? mossTrailUrl;
  if (nodeId === 'moss_ford') return mossTrailUrl;
  if (nodeId === 'moss_hollow') return byFile('moss_hollow') ?? mossTrailUrl;
  if (nodeId === 'gorge_entrance') return ironGorgeUrl;
  if (nodeId === 'gorge_vent') return byFile('gorge_vent') ?? ironGorgeUrl;
  if (nodeId === 'gorge_shaft') return bossLairUrl;
  if (nodeId === 'frost_ridge') return byFile('frost_ridge') ?? bossLairUrl;
  if (nodeId === 'frost_glacier') return byFile('frost_glacier') ?? bossLairUrl;
  if (nodeId === 'frost_sanctum') return byFile('frost_sanctum') ?? bossLairUrl;
  if (regionId === 'region_froststar_rift') return byFile('frost_ridge') ?? bossLairUrl;
  return regionId === 'region_moss_trail' ? mossTrailUrl : ironGorgeUrl;
}

function getTimeOfDayBand(hour: number): 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night' {
  if (hour >= 5 && hour < 11) return 'dawn';
  if (hour >= 11 && hour < 14) return 'noon';
  if (hour >= 14 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 22) return 'dusk';
  return 'night';
}

interface TravelTransitionState {
  readonly key: number;
  readonly fromName: string;
  readonly toName: string;
  readonly regionName: string;
  readonly clockText: string;
  readonly dangerLevel: number;
  readonly leyDensity: number;
  readonly description: string;
}

export interface GameWorkspaceProps {
  readonly centerStageSlot?: ReactNode;
  readonly onReturnToTitle: () => void;
  readonly onRequestNewCharacter: () => void;
}

export default function GameWorkspace({
  centerStageSlot,
  onReturnToTitle,
  onRequestNewCharacter,
}: GameWorkspaceProps) {
  const gameState = useGameStore((s) => s.gameState);
  const notice = useGameStore((s) => s.notice);
  const saveMeta = useGameStore((s) => s.saveMeta);
  const clearNotice = useGameStore((s) => s.clearNotice);
  const advanceDay = useGameStore((s) => s.advanceDay);
  const useConsumable = useGameStore((s) => s.useConsumable);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const setShowDebugDrawer = useGameStore((s) => s.setShowDebugDrawer);

  const [activeDock, setActiveDock] = useState<DockModuleId | null>(null);
  const [sysDrawer, setSysDrawer] = useState<'save' | 'options' | null>(null);
  const [facilityOverlayOpen, setFacilityOverlayOpen] = useState(false);
  const [travelFx, setTravelFx] = useState<TravelTransitionState | null>(null);
  const [arrivalBanner, setArrivalBanner] = useState<TravelTransitionState | null>(null);

  const prevNodeIdRef = useRef<string | null>(gameState?.world.currentNodeId ?? null);

  const hasAnyModal = Boolean(activeDock || sysDrawer || facilityOverlayOpen);

  useEffect(() => {
    if (!gameState) return;
    const curId = gameState.world.currentNodeId;
    const prevId = prevNodeIdRef.current;
    prevNodeIdRef.current = curId;
    if (!prevId || prevId === curId) return;

    const fromNode = getNodeById(prevId);
    const toNode = getNodeById(curId);
    const toRegion = getRegionById(toNode.regionId);
    const payload: TravelTransitionState = {
      key: Date.now(),
      fromName: fromNode.name,
      toName: toNode.name,
      regionName: toRegion.name,
      clockText: formatWorldClock(gameState.world.day, gameState.world.hour),
      dangerLevel: toNode.dangerLevel,
      leyDensity: toNode.leyDensity,
      description: toNode.description,
    };
    setTravelFx(payload);
    setArrivalBanner(payload);

    const t1 = window.setTimeout(() => setTravelFx(null), 880);
    const t2 = window.setTimeout(() => setArrivalBanner(null), 3200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [gameState?.world.currentNodeId]);

  useEffect(() => {
    if (!notice || notice.type === 'error') return;
    const timer = window.setTimeout(() => {
      clearNotice();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!gameState || gameState.activeCombat) return;
      if (sysDrawer || facilityOverlayOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'escape' && activeDock) {
        setActiveDock(null);
        return;
      }
      if (activeDock) return;

      if (key === 'b') setActiveDock('bag');
      else if (key === 'g') setActiveDock('map');
      else if (key === 'c') setActiveDock('codex');
      else if (key === 'm') setActiveDock('market');
      else if (key === 'l') setActiveDock('log');
      else if (key === 'n' && getNodeById(gameState.world.currentNodeId).type === 'TOWN') {
        advanceDay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, activeDock, sysDrawer, facilityOverlayOpen, advanceDay]);

  if (!gameState) return null;

  const { player, world, activeCombat } = gameState;
  const currentNode = getNodeById(world.currentNodeId);
  const currentRegion = getRegionById(currentNode.regionId);
  const isInTown = currentNode.type === 'TOWN';
  const inCombat = Boolean(activeCombat);

  const cls = getClassById(player.classId);
  const equippedIds = getEquippedIdList(player.equipped);
  const stats = computePlayerStats(player.classId, player.level, equippedIds);
  const nextExp = getNextLevelExpRequired(player.classId, player.level);
  const standings = buildAllFactionStandings(gameState);

  const liveHp = activeCombat ? activeCombat.player.hp : player.hp;
  const liveMaxHp = activeCombat ? activeCombat.player.maxHp : stats.maxHp;
  const liveEther = activeCombat ? activeCombat.player.ether : player.ether;
  const liveMaxEther = activeCombat ? activeCombat.player.maxEther : stats.maxEther;

  const hpPct = Math.min(100, Math.round((liveHp / Math.max(1, liveMaxHp)) * 100));
  const etherPct = Math.min(100, Math.round((liveEther / Math.max(1, liveMaxEther)) * 100));
  const expPct = nextExp ? Math.min(100, Math.round((player.exp / nextExp) * 100)) : 100;

  const primaryEdgeId = getRegionPrimaryTradeEdgeId(currentNode.regionId);
  const roadStatus: EdgeStatus = primaryEdgeId
    ? (world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';

  const anyBlocked = Object.values(world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazard = Object.values(world.edgeStatuses).some((s) => s === 'HAZARD');

  const stageBgUrl = inCombat && activeCombat
    ? currentNode.regionId === 'region_froststar_rift'
      ? (ARENA_URL_MAP['../art/arenas/arena_frost.webp'] ?? resolveNodeSceneUrl(currentNode.id, currentNode.regionId))
      : getMonsterById(activeCombat.enemy.monsterId).niche === 'LORD'
        ? (ARENA_URL_MAP['../art/arenas/arena_boss.webp'] ?? bossLairUrl)
        : currentNode.regionId === 'region_red_iron_gorge'
          ? (ARENA_URL_MAP['../art/arenas/arena_gorge.webp'] ?? resolveNodeSceneUrl(currentNode.id, currentNode.regionId))
          : (ARENA_URL_MAP['../art/arenas/arena_moss.webp'] ?? resolveNodeSceneUrl(currentNode.id, currentNode.regionId))
    : resolveNodeSceneUrl(currentNode.id, currentNode.regionId);

  const todBand = getTimeOfDayBand(world.hour);
  const regionNodes = !isInTown
    ? NODES_DATA.filter((n) => n.regionId === currentNode.regionId)
    : [];

  const ambientPreset = inCombat
    ? 'combat'
    : isInTown
      ? 'town'
      : currentNode.regionId === 'region_moss_trail'
        ? 'moss'
        : 'gorge';

  return (
    <div className="v7-stage-root">
      <div className={`v7-world-layer ${hasAnyModal ? 'receded' : ''}`}>
        {/* Layer 0: 7 节点专属 3K+ 真超清原画 + 《八方旅人》开阔景深战场氛围层 */}
        <div className="v7-bg-stage">
          <img
            key={stageBgUrl}
            src={stageBgUrl}
            alt={currentNode.name}
            className={`v7-bg-img ${inCombat ? 'v14-octopath-bg' : ''}`}
          />
          <div className={`v10-tod-overlay ${todBand}`} aria-hidden="true" />
          <div className={`v8-stage-scrim ${inCombat ? 'v14-octopath-scrim' : ''}`} />
          <AmbientCanvasFX preset={ambientPreset} />
        </div>

        {/* 野外区域古道三节点路线进度条（清晰标示当前在区域内的位置与纵深） */}
        {!inCombat && !isInTown && regionNodes.length > 1 && (
          <div className="v10-region-stepper" aria-label={`${currentRegion.name}路线纵深`}>
            <span style={{ fontSize: '0.7rem', color: 'var(--gold-hi)', fontWeight: 700, marginRight: 2 }}>
              {currentRegion.name}
            </span>
            {regionNodes.map((rn, idx) => (
              <span key={rn.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                {idx > 0 && <span className="v10-stepper-sep" />}
                <span className={`v10-stepper-node ${rn.id === currentNode.id ? 'active' : ''}`}>
                  <span className="v10-stepper-dot" />
                  <span>{rn.name}</span>
                </span>
              </span>
            ))}
          </div>
        )}

        {/* RPG 抵达新地标揭幕铭牌（每次切换地点自动浮现，清晰呈现地名、危级与风物） */}
        {arrivalBanner && !inCombat && (
          <div key={`arr-${arrivalBanner.key}`} className="v10-arrival-banner" aria-live="polite">
            <div className="v10-arrival-kicker">
              {arrivalBanner.regionName}
              {arrivalBanner.dangerLevel > 0
                ? ` · 危险度 ${arrivalBanner.dangerLevel} · 地脉 ${arrivalBanner.leyDensity}%`
                : ' · 北境安全枢纽'}
            </div>
            <h2>{arrivalBanner.toName}</h2>
            <p>{arrivalBanner.description}</p>
          </div>
        )}

        {/* V8 顶部：零通栏黑条！左雕刻黄铜星盘日晷徽章 + 右圆形雕花勋章群 */}
        <header className="v8-floating-top">
          {/* 左上：手绘黄铜星盘日晷 + 尖尾飘带地标 */}
          <div className="v8-astrolabe-cluster">
            <div className="v8-compass-orb">
              <img src={compassBadgeUrl} alt="星盘时钟" />
            </div>
            <div className="v8-place-pennant">
              <div className="v8-place-line">
                <strong>{currentNode.name}</strong>
                <span className={`v8-eco-gem ${anyBlocked ? 'danger' : anyHazard ? 'warn' : 'calm'}`}>
                  {anyBlocked ? '商路封锁' : anyHazard ? '生态警戒' : '北境平稳'}
                </span>
              </div>
              <small>{formatWorldClock(world.day, world.hour)}</small>
            </div>
          </div>

          {/* 右上：圆形雕刻黄铜游戏勋章群（《博德之门3 / 原神 / 圣兽之王》式无条状顶栏） */}
          <div className="v8-medallion-bar">
            {!inCombat && (
              <nav className="v8-round-nav" aria-label="编年史卷册勋章">
                {(
                  [
                    ['bag', '行囊'],
                    ['map', '舆图'],
                    ['codex', '图鉴'],
                    ['market', '行市'],
                    ['log', '编年'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`v8-round-crest ${activeDock === id ? 'active' : ''}`}
                    title={label}
                    onClick={() => setActiveDock(id)}
                  >
                    <span className="v8-round-rim">
                      <MedievalGlyph kind={id} size={18} />
                    </span>
                    <em>
                      {label}
                      {id === 'log' &&
                      buildStoryChapterViews(gameState).some((v) => v.status === 'AVAILABLE')
                        ? ' •'
                        : ''}
                    </em>
                  </button>
                ))}

                {isInTown && (
                  <button
                    type="button"
                    className="v8-round-crest accent"
                    title="推进至次日清晨 08:00，刷新北境生态与行市"
                    onClick={advanceDay}
                  >
                    <span className="v8-round-rim">
                      <MedievalGlyph kind="sun" size={18} />
                    </span>
                    <em>次日</em>
                  </button>
                )}
              </nav>
            )}

            {/* 钱袋与极简系统链接 */}
            <div className="v8-purse-cluster">
              <div className="v8-coin-badge" title="持有铜币">
                <MedievalGlyph kind="coin" size={16} />
                <b>{player.copper}</b>
                <span>铜</span>
              </div>
              <div className="v8-mini-links">
                <button type="button" onClick={() => setSysDrawer('save')} title={saveMeta.message ?? '双槽存档'}>
                  {saveMeta.status === 'SAVING' ? '存中' : '存档'}
                </button>
                <button type="button" onClick={() => setSysDrawer('options')}>选项</button>
                <button type="button" onClick={() => setShowTrialArena(true)}>试炼</button>
                <button type="button" onClick={() => setShowDebugDrawer(true)}>调试</button>
                <button type="button" onClick={onReturnToTitle}>卷首</button>
              </div>
            </div>
          </div>
        </header>

        {/* 主交互舞台 */}
        {inCombat ? (
          <CombatModule />
        ) : (
          <>
            {centerStageSlot}

            {/* V8 左下：零方块！手绘雕金圆环肖像勋章 + 尖锐金属刃形血条/星素条 + 悬垂药瓶挂饰 */}
            <section className="v8-hero-hud" aria-label="开拓者雕花状态徽章">
              <div className="v8-medallion-portrait" tabIndex={0}>
                <div className="v8-medallion-inner-mask">
                  <img
                    src={ART_ASSET_OVERRIDES[player.classId]}
                    alt={cls.name}
                    className="v8-medallion-bust"
                  />
                </div>
                <img
                  src={portraitMedallionUrl}
                  alt=""
                  aria-hidden="true"
                  className="v8-medallion-gold-ring"
                />
                <span className="v8-level-wax">{player.level}</span>

                {/* 悬停雕花圆章展开六维与装备详情 */}
                <div className="v7-bust-popover">
                  <div className="v7-popover-head">
                    <strong>{player.name} · {cls.name}</strong>
                    <span>经验 {nextExp ? `${player.exp}/${nextExp}` : '已满阶'}</span>
                  </div>
                  <div className="v7-stat-mini-grid">
                    <div><span>物攻</span><b>{stats.atk}</b></div>
                    <div><span>魔攻</span><b>{stats.matk}</b></div>
                    <div><span>护防</span><b>{stats.def}</b></div>
                    <div><span>先攻</span><b style={{ color: 'var(--emerald)' }}>{stats.spd}</b></div>
                  </div>
                  <div className="v7-popover-gear">
                    <div>武器：{player.equipped.WEAPON ? getEquipmentById(player.equipped.WEAPON).name : '未穿戴'}</div>
                    <div>防具：{player.equipped.ARMOR ? getEquipmentById(player.equipped.ARMOR).name : '未穿戴'}</div>
                    {standings[0] && (
                      <div style={{ color: 'var(--gold-accent)' }}>
                        {standings[0].name}：{standings[0].currentRank.label}（{standings[0].points}）
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 从金环右侧自然延伸出的异形刃槽（无任何暗黑方块外框！） */}
              <div className="v8-blade-gauges">
                <div className="v8-hero-title-line">
                  <strong>{player.name}</strong>
                  <span>{cls.name}</span>
                  {!isInTown && (
                    <em className={`v8-road-note ${roadStatus === 'BLOCKED' ? 'danger' : ''}`}>
                      · {currentRegion.name} 危{currentNode.dangerLevel}
                    </em>
                  )}
                </div>

                <div className="v8-blade-bar hp">
                  <div className="v8-blade-track">
                    <div className="v8-blade-fill hp" style={{ width: `${hpPct}%` }} />
                  </div>
                  <span className="v8-blade-val">{liveHp}/{liveMaxHp}</span>
                </div>

                <div className="v8-blade-bar eth">
                  <div className="v8-blade-track">
                    <div className="v8-blade-fill eth" style={{ width: `${etherPct}%` }} />
                  </div>
                  <span className="v8-blade-val">{liveEther}/{liveMaxEther}</span>
                </div>

                <div className="v8-exp-hairline" title={`经验 ${player.exp}/${nextExp ?? 'MAX'}`}>
                  <div style={{ width: `${expPct}%` }} />
                </div>

                {/* 圆形浮雕药瓶挂饰 + 柔边地标旁白 */}
                <div className="v8-charm-belt">
                  {CONSUMABLES_DATA.map((cons) => {
                    const qty = player.inventory.consumables[cons.id] ?? 0;
                    const ic = getItemIconUrl(cons.id);
                    return (
                      <button
                        key={cons.id}
                        type="button"
                        className="v8-potion-orb"
                        disabled={qty < 1}
                        title={`${cons.name}：${cons.description}`}
                        onClick={() => useConsumable(cons.id)}
                      >
                        {ic && <img src={ic} alt={cons.name} />}
                        <b>{qty}</b>
                      </button>
                    );
                  })}
                  <p className="v8-feathered-prose">{currentNode.description}</p>
                </div>
              </div>
            </section>

            {/* V8 右侧：零大黑框容器！悬空垂挂的燕尾中世纪纹章战旗列表 */}
            <aside className="v8-pennant-rail" aria-label={isInTown ? '灰棘堡城务旗标' : '荒野开拓旗标'}>
              {isInTown ? (
                <TownModule
                  onOverlayStateChange={setFacilityOverlayOpen}
                  onOpenMap={() => setActiveDock('map')}
                />
              ) : (
                <WildernessModule onOpenMap={() => setActiveDock('map')} />
              )}
            </aside>
          </>
        )}
      </div>

      {notice && (!inCombat || notice.type === 'error') && (
        <div role="status" className={`v4-toast tac-frame ${notice.type}`}>
          <span>{notice.text}</span>
          <button type="button" className="btn-quiet" aria-label="关闭通知" onClick={clearNotice}>
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {activeDock && (
        <DockModulesOverlay moduleId={activeDock} onClose={() => setActiveDock(null)} />
      )}

      {sysDrawer === 'save' && (
        <SaveArchiveDrawer
          onClose={() => setSysDrawer(null)}
          onStartNewFlow={() => {
            setSysDrawer(null);
            onRequestNewCharacter();
          }}
        />
      )}
      {sysDrawer === 'options' && (
        <SystemOptionsDrawer initialTab="settings" onClose={() => setSysDrawer(null)} />
      )}

      {travelFx && (
        <div key={`trn-${travelFx.key}`} className="v10-travel-curtain" aria-hidden="true">
          <div className="v10-travel-plaque">
            <div className="v10-travel-route">
              <span>{travelFx.fromName}</span>
              <span className="arrow">────▶</span>
              <span style={{ color: '#f5dfaa' }}>{travelFx.toName}</span>
            </div>
            <small>{travelFx.regionName} · {travelFx.clockText}</small>
          </div>
        </div>
      )}

      <ProducerDebugDrawer />
    </div>
  );
}
