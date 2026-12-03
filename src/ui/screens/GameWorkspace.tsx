import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  buildAllFactionStandings,
  buildQuestViews,
  buildStoryChapterViews,
  canCraftRecipe,
  computePlayerStats,
  CONSUMABLES_DATA,
  evaluatePromotionEligibility,
  formatWorldClock,
  getAllTierTwoClasses,
  getClassById,
  getEquipmentById,
  getEquippedInstanceList,
  getMaterialById,
  getMaterialReverseInfo,
  getMonsterById,
  getNextLevelExpRequired,
  getNodeById,
  getPlayerStamina,
  getRegionById,
  getRegionPrimaryTradeEdgeId,
  isNightHour,
  NODES_DATA,
  RECIPES_DATA,
  type EdgeStatus,
  type FacilityId,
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
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';
import CharacterBagModal, { type CharacterBagTab } from '../workspace/CharacterBagModal.tsx';
import ClassAscensionModal from '../workspace/ClassAscensionModal.tsx';
import CombatModule from '../workspace/CombatModule.tsx';
import DockModulesOverlay, { type DockModuleId } from '../workspace/DockModulesOverlay.tsx';
import TownModule, { type TownExternalOpenRequest } from '../workspace/TownModule.tsx';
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
  const [mapFocusNodeId, setMapFocusNodeId] = useState<string | null>(null);
  const [townOpenReq, setTownOpenReq] = useState<TownExternalOpenRequest | null>(null);
  const [characterBagTab, setCharacterBagTab] = useState<CharacterBagTab | null>(null);
  const [ascensionOpen, setAscensionOpen] = useState(false);
  const [sysDrawer, setSysDrawer] = useState<'save' | 'options' | null>(null);
  const [trackerExpanded, setTrackerExpanded] = useState(false);
  const [sysMenuOpen, setSysMenuOpen] = useState(false);
  const [facilityOverlayOpen, setFacilityOverlayOpen] = useState(false);
  const [travelFx, setTravelFx] = useState<TravelTransitionState | null>(null);
  const [arrivalBanner, setArrivalBanner] = useState<TravelTransitionState | null>(null);

  const pinnedRecipeId = useUiSettingsStore((s) => s.pinnedRecipeId);
  const setPinnedRecipeId = useUiSettingsStore((s) => s.setPinnedRecipeId);

  const prevNodeIdRef = useRef<string | null>(gameState?.world.currentNodeId ?? null);
  const sysMenuRef = useRef<HTMLDivElement>(null);

  const openDock = (id: DockModuleId, focusNodeId?: string) => {
    setCharacterBagTab(null);
    setAscensionOpen(false);
    setSysDrawer(null);
    setSysMenuOpen(false);
    setMapFocusNodeId(id === 'map' ? (focusNodeId ?? null) : null);
    setActiveDock(id);
  };

  const openFacilityAt = (facility: FacilityId, recipeId?: string) => {
    setActiveDock(null);
    setCharacterBagTab(null);
    setAscensionOpen(false);
    setSysDrawer(null);
    setSysMenuOpen(false);
    setTownOpenReq({ facility, recipeId, nonce: Date.now() });
  };

  const openCharacterBag = (tab: CharacterBagTab) => {
    setActiveDock(null);
    setAscensionOpen(false);
    setSysDrawer(null);
    setSysMenuOpen(false);
    setCharacterBagTab(tab);
  };

  const openAscension = () => {
    setActiveDock(null);
    setCharacterBagTab(null);
    setSysDrawer(null);
    setSysMenuOpen(false);
    setAscensionOpen(true);
  };

  const openSysDrawer = (d: 'save' | 'options') => {
    setActiveDock(null);
    setCharacterBagTab(null);
    setAscensionOpen(false);
    setSysMenuOpen(false);
    setSysDrawer(d);
  };

  const hasAnyModal = Boolean(
    activeDock || characterBagTab || ascensionOpen || sysDrawer || facilityOverlayOpen,
  );

  useEffect(() => {
    if (!sysMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (sysMenuRef.current && !sysMenuRef.current.contains(e.target as Node)) {
        setSysMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSysMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [sysMenuOpen]);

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
      if (key === 'escape') {
        if (activeDock) setActiveDock(null);
        else if (characterBagTab) setCharacterBagTab(null);
        else if (ascensionOpen) setAscensionOpen(false);
        return;
      }
      if (activeDock || characterBagTab || ascensionOpen) return;

      if (key === 'b' || key === 'i') openCharacterBag('bag');
      else if (key === 'h') openCharacterBag('status');
      else if (key === 'm' || key === 'g') openDock('map');
      else if (key === 'c') openDock('codex');
      else if (key === 'k') openDock('market');
      else if (key === 'l') openDock('log');
      else if (key === 'p') openAscension();
      else if (key === 'n' && getNodeById(gameState.world.currentNodeId).type === 'TOWN') {
        advanceDay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, activeDock, characterBagTab, ascensionOpen, sysDrawer, facilityOverlayOpen, advanceDay]);

  if (!gameState) return null;

  const { player, world, activeCombat } = gameState;
  const currentNode = getNodeById(world.currentNodeId);
  const currentRegion = getRegionById(currentNode.regionId);
  const isInTown = currentNode.type === 'TOWN';
  const inCombat = Boolean(activeCombat);

  const cls = getClassById(player.classId);
  const equippedInstances = getEquippedInstanceList(player);
  const stats = computePlayerStats(player.classId, player.level, equippedInstances);
  const nextExp = getNextLevelExpRequired(player.classId, player.level);
  const standings = buildAllFactionStandings(gameState);
  const canPromoteAny = getAllTierTwoClasses().some(
    (t2) => evaluatePromotionEligibility(gameState, t2.id).ok,
  );

  const liveHp = activeCombat ? activeCombat.player.hp : player.hp;
  const liveMaxHp = activeCombat ? activeCombat.player.maxHp : stats.maxHp;
  const liveEther = activeCombat ? activeCombat.player.ether : player.ether;
  const liveMaxEther = activeCombat ? activeCombat.player.maxEther : stats.maxEther;

  const hpPct = Math.min(100, Math.round((liveHp / Math.max(1, liveMaxHp)) * 100));
  const etherPct = Math.min(100, Math.round((liveEther / Math.max(1, liveMaxEther)) * 100));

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
  const staminaInfo = getPlayerStamina(player);
  const isNight = isNightHour(world.hour);
  const regionNodes = !isInTown
    ? NODES_DATA.filter((n) => n.regionId === currentNode.regionId)
    : [];

  const trackedQuests = buildQuestViews(gameState)
    .filter((q) => q.status === 'READY' || q.status === 'ACTIVE')
    .sort((a, b) => (a.status === 'READY' ? 0 : 1) - (b.status === 'READY' ? 0 : 1))
    .slice(0, 2);
  const pinnedRecipe = pinnedRecipeId
    ? RECIPES_DATA.find((r) => r.id === pinnedRecipeId) ?? null
    : null;
  const pinnedRecipeCraftable = pinnedRecipe
    ? canCraftRecipe(gameState, pinnedRecipe.id).ok
    : false;
  const pinnedRecipeMissingNodeId = (() => {
    if (!pinnedRecipe) return null;
    for (const ing of pinnedRecipe.ingredients) {
      if ((player.inventory.materials[ing.materialId] ?? 0) < ing.qty) {
        const rev = getMaterialReverseInfo(ing.materialId);
        if (rev?.sources.gatherNodes[0]?.nodeId) return rev.sources.gatherNodes[0].nodeId;
        const monId = rev?.sources.monsters[0]?.monsterId;
        if (monId) {
          const matchNode = NODES_DATA.find((n) =>
            n.encounterPool.some((ep) => ep.monsterId === monId),
          );
          if (matchNode) return matchNode.id;
        }
      }
    }
    return null;
  })();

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
          <div className={inCombat ? 'v8-stage-scrim v14-octopath-scrim' : 'zen-stage-feather'} />
          <AmbientCanvasFX preset={ambientPreset} />
        </div>

        {/* 左上常驻「开拓目标微缩追踪丝带」（超过 1 项默认折叠为紧凑金签，不遮挡左侧风景） */}
        {!inCombat && (trackedQuests.length > 0 || pinnedRecipe) && (() => {
          const trackedCount = trackedQuests.length + (pinnedRecipe ? 1 : 0);
          const showRows = trackedCount <= 1 || trackerExpanded;
          return (
            <div
              className={`v23-tracker-ribbon ${!isInTown && regionNodes.length > 1 ? 'has-stepper' : ''}`}
              aria-label="开拓目标实时追踪"
            >
              {trackedCount > 1 && (
                <button
                  type="button"
                  className="v24-tracker-toggle"
                  aria-expanded={trackerExpanded}
                  onClick={() => setTrackerExpanded((v) => !v)}
                >
                  <span>★ 拓荒追踪 ({trackedCount}) {trackerExpanded ? '▴' : '▾'}</span>
                </button>
              )}
              {showRows && trackedQuests.map((q) => {
              const progText = q.objectives
                .map((o) => `${o.label} ${o.current}/${o.required}`)
                .join(' · ');
              const regionTargetNode = NODES_DATA.find(
                (n) => n.regionId === q.regionId && n.type !== 'TOWN',
              );
              return (
                <button
                  key={q.questId}
                  type="button"
                  className={`v23-tracker-row ${q.status === 'READY' ? 'ready' : ''}`}
                  title={
                    isInTown
                      ? '点击打开星环公会交付或查看委托进度'
                      : `点击定位「${q.regionName}」舆图节点`
                  }
                  onClick={() => {
                    if (isInTown) {
                      openFacilityAt('guild');
                    } else {
                      openDock('map', regionTargetNode?.id);
                    }
                  }}
                >
                  <span className="v23-tracker-text">
                    {q.status === 'READY' ? '✓ 可交付' : '✦'} {q.name.replace(/^[^：]+：/, '')}：{progText}
                  </span>
                </button>
              );
            })}

            {showRows && pinnedRecipe && (
              <div
                className={`v23-tracker-row ${pinnedRecipeCraftable ? 'ready' : ''}`}
                role="button"
                tabIndex={0}
                title={
                  isInTown
                    ? '点击前往霍尔格铁匠铺查看或开炉锻造'
                    : '点击打开北境舆图定位缺失原料产地'
                }
                onClick={() => {
                  if (isInTown) {
                    openFacilityAt('blacksmith', pinnedRecipe.id);
                  } else {
                    openDock(
                      'map',
                      pinnedRecipeCraftable
                        ? 'town_greythorn'
                        : pinnedRecipeMissingNodeId ?? undefined,
                    );
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isInTown) {
                      openFacilityAt('blacksmith', pinnedRecipe.id);
                    } else {
                      openDock(
                        'map',
                        pinnedRecipeCraftable
                          ? 'town_greythorn'
                          : pinnedRecipeMissingNodeId ?? undefined,
                      );
                    }
                  }
                }}
              >
                <span className="v23-tracker-text">
                  ⚒ 追踪[{pinnedRecipe.name}]：
                  {pinnedRecipeCraftable
                    ? '原料齐备 · 可回城开炉!'
                    : pinnedRecipe.ingredients
                        .map((ing) => {
                          const mat = getMaterialById(ing.materialId);
                          const owned = player.inventory.materials[ing.materialId] ?? 0;
                          return `${mat.name} ${owned}/${ing.qty}`;
                        })
                        .join(' · ')}
                </span>
                <button
                  type="button"
                  className="v23-tracker-unpin"
                  aria-label="取消钉选蓝图"
                  title="取消钉选追踪"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinnedRecipeId(null);
                  }}
                >
                  ×
                </button>
              </div>
            )}
            </div>
          );
        })()}

        {/* 野外区域古道三节点路线进度条（无框纯文字标示） */}
        {!inCombat && !isInTown && regionNodes.length > 1 && (
          <div className="zen-region-stepper" aria-label={`${currentRegion.name}路线纵深`}>
            <span className="zen-stepper-region">{currentRegion.name}</span>
            {regionNodes.map((rn) => (
              <span key={rn.id} className="zen-stepper-item">
                <span className="zen-stepper-sep" aria-hidden="true">·</span>
                <span className={`zen-stepper-node ${rn.id === currentNode.id ? 'active' : ''}`}>
                  {rn.name}
                </span>
              </span>
            ))}
          </div>
        )}

        {/* RPG 抵达新地标揭幕铭牌 */}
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

        {/* 顶部全去框 HUD：零黑盒、零圆圈底色，仅纯净图标与衬线文字融入天空 */}
        <header className="zen-top-hud">
          <div className="zen-loc">
            <div className="zen-astrolabe">
              <img src={compassBadgeUrl} alt="星盘时钟" />
            </div>
            <div className="zen-loc-copy">
              <div className="zen-loc-head">
                <strong>{currentNode.name}</strong>
                <span className={`zen-loc-state ${anyBlocked ? 'danger' : anyHazard ? 'warn' : ''}`}>
                  {anyBlocked ? '商路封锁' : anyHazard ? '生态警戒' : '北境平稳'}
                </span>
              </div>
              <span className="zen-loc-clock">
                {formatWorldClock(world.day, world.hour)}
                {' · '}
                {staminaInfo.fatigued
                  ? '精力枯竭（建议酒馆休整）'
                  : `精力 ${staminaInfo.stamina}/${staminaInfo.maxStamina}`}
                {isNight && !isInTown ? ' · 深夜高危' : ''}
              </span>
            </div>
          </div>

          <div className="zen-top-right">
            {!inCombat && isInTown && (
              <button
                type="button"
                className="zen-nav-btn is-day v21-top-day-btn"
                title="推进至次日清晨 08:00，刷新北境生态与行市 [N]"
                onClick={advanceDay}
              >
                <MedievalGlyph kind="sun" size={16} />
                <span>次日</span>
              </button>
            )}

            <div className="zen-utility">
              <div className="zen-coin" title="当前持有铜币">
                <MedievalGlyph kind="coin" size={17} />
                <b>{player.copper}</b>
                <span>铜</span>
              </div>

              <div className="zen-sys-wrap" ref={sysMenuRef}>
                <button
                  type="button"
                  className="zen-sys-btn"
                  aria-label="系统与手账选项"
                  aria-expanded={sysMenuOpen}
                  title="系统菜单（存档 · 选项 · 卷首）"
                  onClick={() => setSysMenuOpen((v) => !v)}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>

                {sysMenuOpen && (
                  <div className="zen-sys-menu" role="menu">
                    <button
                      type="button"
                      className="zen-sys-item"
                      role="menuitem"
                      onClick={() => openSysDrawer('save')}
                    >
                      <span>{saveMeta.status === 'SAVING' ? '保存中…' : '双槽存档'}</span>
                    </button>
                    <button
                      type="button"
                      className="zen-sys-item"
                      role="menuitem"
                      onClick={() => openSysDrawer('options')}
                    >
                      <span>系统选项</span>
                    </button>
                    <button
                      type="button"
                      className="zen-sys-item"
                      role="menuitem"
                      onClick={() => {
                        setSysMenuOpen(false);
                        onReturnToTitle();
                      }}
                    >
                      <span>返回卷首</span>
                    </button>
                    <div className="zen-sys-divider" />
                    <button
                      type="button"
                      className="zen-sys-item subtle"
                      role="menuitem"
                      onClick={() => {
                        setSysMenuOpen(false);
                        setShowTrialArena(true);
                      }}
                    >
                      <span>战术试炼场</span>
                    </button>
                    {import.meta.env.DEV && (
                      <button
                        type="button"
                        className="zen-sys-item subtle"
                        role="menuitem"
                        onClick={() => {
                          setSysMenuOpen(false);
                          setShowDebugDrawer(true);
                        }}
                      >
                        <span>制作人调试</span>
                      </button>
                    )}
                  </div>
                )}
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

            {/* 右侧完全无背景框浮空行动列表（适配窄分屏与 16:9 永不裁切） */}
            <aside
              className="zen-action-rail"
              aria-label={isInTown ? '灰棘堡城务' : '荒野开拓'}
            >
              {isInTown ? (
                <TownModule
                  onOverlayStateChange={setFacilityOverlayOpen}
                  onOpenMap={(nodeId) => openDock('map', nodeId)}
                  externalOpenRequest={townOpenReq}
                />
              ) : (
                <WildernessModule onOpenMap={(nodeId) => openDock('map', nodeId)} />
              )}
            </aside>

            {/* 左下无框主角状态：保留手绘肖像圆章，点击直达完整角色状态档案 */}
            <section className="zen-hero" aria-label="开拓者状态">
              <div
                className="zen-hero-medallion is-clickable"
                role="button"
                tabIndex={0}
                title="点击查看完整角色属性、觉醒特性与兵甲行囊 [H]"
                onClick={() => openCharacterBag('status')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openCharacterBag('status');
                  }
                }}
              >
                <div className="zen-hero-mask">
                  <img src={ART_ASSET_OVERRIDES[player.classId]} alt={cls.name} />
                </div>
                <img
                  src={portraitMedallionUrl}
                  alt=""
                  aria-hidden="true"
                  className="zen-hero-ring"
                />
                <span className="zen-hero-lv" title={`等级 Lv.${player.level}`}>
                  {player.level}
                </span>

                {/* 悬停肖像展开六维与装备详情 */}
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

              <div className="zen-hero-vitals">
                <div className="zen-hero-name">
                  <strong>{player.name}</strong>
                  <span>{cls.name}</span>
                  {!isInTown && (
                    <em className={`zen-hero-region ${roadStatus === 'BLOCKED' ? 'danger' : ''}`}>
                      · {currentRegion.name} 危{currentNode.dangerLevel}
                    </em>
                  )}
                </div>

                <div className="zen-bar-row">
                  <div className="zen-hairline-track" title={`生命 ${liveHp}/${liveMaxHp}`}>
                    <div className="zen-hairline-fill hp" style={{ width: `${hpPct}%` }} />
                  </div>
                  <span className="zen-bar-val">{liveHp}/{liveMaxHp}</span>
                </div>

                <div className="zen-bar-row">
                  <div className="zen-hairline-track thin" title={`星素 ${liveEther}/${liveMaxEther}`}>
                    <div className="zen-hairline-fill eth" style={{ width: `${etherPct}%` }} />
                  </div>
                  <span className="zen-bar-val">{liveEther}/{liveMaxEther}</span>
                </div>

                <div className="zen-potions">
                  {CONSUMABLES_DATA.map((cons) => {
                    const qty = player.inventory.consumables[cons.id] ?? 0;
                    const ic = getItemIconUrl(cons.id);
                    return (
                      <button
                        key={cons.id}
                        type="button"
                        className="zen-potion-btn"
                        disabled={qty < 1}
                        title={`${cons.name}：${cons.description}`}
                        onClick={() => useConsumable(cons.id)}
                      >
                        {ic && <img src={ic} alt={cons.name} />}
                        <b>×{qty}</b>
                      </button>
                    );
                  })}
                  <span className="zen-exp-text">
                    EXP {nextExp ? `${player.exp}/${nextExp}` : 'MAX'}
                  </span>
                </div>
              </div>
            </section>

            {/* 底部居中黑铁切角边缘 Dock（V4 规范落地：战斗态自动收起让位技能栏） */}
            <nav className="v21-edge-dock" aria-label="开拓者卷册边缘坞">
              <button
                type="button"
                className={`v21-dock-btn ${characterBagTab === 'status' ? 'active' : ''}`}
                title="角色六维属性与战技谱系 [H]"
                onClick={() => openCharacterBag('status')}
              >
                <MedievalGlyph kind="sword" size={16} />
                <span>角色</span>
                <kbd className="v23-dock-kbd">H</kbd>
              </button>
              <button
                type="button"
                className={`v21-dock-btn ${characterBagTab === 'bag' ? 'active' : ''}`}
                title="兵甲与随身行囊 [B]"
                onClick={() => openCharacterBag('bag')}
              >
                <MedievalGlyph kind="bag" size={16} />
                <span>行囊</span>
                <kbd className="v23-dock-kbd">B</kbd>
              </button>
              {(
                [
                  ['map', '舆图', 'M'],
                  ['codex', '图鉴', 'C'],
                  ['market', '行市', 'K'],
                  ['log', '编年', 'L'],
                ] as const
              ).map(([id, label, shortcut]) => {
                const hasStoryAlert =
                  id === 'log' &&
                  buildStoryChapterViews(gameState).some((v) => v.status === 'AVAILABLE');
                return (
                  <button
                    key={id}
                    type="button"
                    className={`v21-dock-btn ${activeDock === id ? 'active' : ''}`}
                    title={`${label} [${shortcut}]`}
                    onClick={() => openDock(id)}
                  >
                    <MedievalGlyph kind={id} size={16} />
                    <span>{label}</span>
                    <kbd className="v23-dock-kbd">{shortcut}</kbd>
                    {hasStoryAlert && <span className="zen-nav-dot" aria-label="有新主线可抉择" />}
                  </button>
                );
              })}
              <button
                type="button"
                className={`v21-dock-btn ${ascensionOpen ? 'active' : ''}`}
                title="星阶转职殿 [P]"
                onClick={openAscension}
              >
                <MedievalGlyph kind="guild" size={16} />
                <span>转职</span>
                <kbd className="v23-dock-kbd">P</kbd>
                {canPromoteAny && <span className="zen-nav-dot" aria-label="可举行转职仪式" />}
              </button>
            </nav>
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
        <DockModulesOverlay
          moduleId={activeDock}
          initialFocusNodeId={mapFocusNodeId}
          onClose={() => {
            setActiveDock(null);
            setMapFocusNodeId(null);
          }}
        />
      )}

      {characterBagTab && (
        <CharacterBagModal
          initialTab={characterBagTab}
          onClose={() => setCharacterBagTab(null)}
          onOpenAscension={openAscension}
        />
      )}

      {ascensionOpen && (
        <ClassAscensionModal onClose={() => setAscensionOpen(false)} />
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

      {import.meta.env.DEV && <ProducerDebugDrawer />}
    </div>
  );
}
