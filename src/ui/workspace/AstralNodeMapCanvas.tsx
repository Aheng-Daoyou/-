import { useState } from 'react';
import {
  EDGES_DATA,
  findShortestPath,
  getAdjacentConnections,
  getMaterialById,
  getMonsterById,
  getRegionById,
  getRoadStatusLabel,
  NODES_DATA,
  STARTING_NODE_ID,
  type EdgeStatus,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import worldMapUrl from '../art/scenes/world_map.webp';
import tokenBossUrl from '../art/ui/ui_token_boss.webp';
import tokenCastleUrl from '../art/ui/ui_token_castle.webp';
import tokenForestUrl from '../art/ui/ui_token_forest.webp';
import tokenGorgeUrl from '../art/ui/ui_token_gorge.webp';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { CloseIcon } from '../components/Icons.tsx';

/**
 * 精准对齐 3K 古典手绘羊皮卷舆图 (world_map.webp 2688×1512) 真实地形与古道坐标
 */
const PARCHMENT_COORDS: Readonly<Record<string, { x: number; y: number }>> = {
  town_greythorn: { x: 34.5, y: 27.5 },
  moss_camp: { x: 46.5, y: 44.5 },
  moss_ford: { x: 54.5, y: 43.0 },
  moss_hollow: { x: 62.5, y: 41.5 },
  gorge_entrance: { x: 52.0, y: 63.0 },
  gorge_vent: { x: 67.5, y: 68.5 },
  gorge_shaft: { x: 83.0, y: 74.5 },
  frost_ridge: { x: 68.5, y: 22.0 },
  frost_glacier: { x: 76.5, y: 17.0 },
  frost_sanctum: { x: 84.5, y: 15.5 },
};

const CURVED_ROUTES: Readonly<Record<string, { cx: number; cy: number }>> = {
  'town_greythorn->moss_camp': { cx: 40.5, cy: 38.0 },
  'moss_camp->moss_ford': { cx: 50.5, cy: 45.2 },
  'moss_ford->moss_hollow': { cx: 58.5, cy: 43.8 },
  'town_greythorn->gorge_entrance': { cx: 41.5, cy: 52.0 },
  'gorge_entrance->gorge_vent': { cx: 59.5, cy: 65.5 },
  'gorge_vent->gorge_shaft': { cx: 75.5, cy: 73.5 },
  'gorge_vent->frost_ridge': { cx: 69.2, cy: 45.0 },
  'frost_ridge->frost_glacier': { cx: 72.5, cy: 19.5 },
  'frost_glacier->frost_sanctum': { cx: 80.5, cy: 16.2 },
};

const NODE_KIND_SHORT: Readonly<Record<string, string>> = {
  TOWN: '北境石堡枢纽',
  TRAIL: '荒野前哨',
  GATHER: '地脉采集地',
  LAIR: '深层领地巢穴',
};

function getTokenSprite(nodeId: string): string {
  if (nodeId === 'town_greythorn') return tokenCastleUrl;
  if (nodeId === 'gorge_shaft' || nodeId === 'frost_sanctum') return tokenBossUrl;
  if (nodeId.startsWith('gorge')) return tokenGorgeUrl;
  return tokenForestUrl;
}

export default function AstralNodeMapCanvas({
  onNavigated,
  onClose,
}: {
  readonly onNavigated?: () => void;
  readonly onClose?: () => void;
}) {
  const gameState = useGameStore((s) => s.gameState);
  const travel = useGameStore((s) => s.travel);
  const returnToTown = useGameStore((s) => s.returnToTown);
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);

  const currentId = gameState?.world.currentNodeId ?? STARTING_NODE_ID;
  const [selectedId, setSelectedId] = useState<string>(currentId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!gameState) return null;

  const { world, player, activeCombat } = gameState;
  const inCombat = Boolean(activeCombat);
  const adjacent = getAdjacentConnections(currentId);
  const adjMap = new Map(adjacent.map((c) => [c.targetNode.id, c]));
  const returnPlan =
    currentId !== STARTING_NODE_ID
      ? findShortestPath(currentId, STARTING_NODE_ID, world.edgeStatuses)
      : null;

  // 选中优先锁定，方便仔细阅读地点情报并点击「启程前往」
  const focusedNodeId = hoveredId ?? selectedId;
  const focusedNode = NODES_DATA.find((n) => n.id === focusedNodeId) ?? NODES_DATA[0];
  const focusedRegion = getRegionById(focusedNode.regionId);
  const focusedConn = adjMap.get(focusedNode.id);
  const focusedEdgeStatus: EdgeStatus | null = focusedConn
    ? (world.edgeStatuses[focusedConn.edge.id] ?? focusedConn.edge.defaultStatus)
    : null;
  const focusedIsCurrent = focusedNode.id === currentId;
  const focusedPathPlan =
    !focusedIsCurrent && !focusedConn
      ? findShortestPath(currentId, focusedNode.id, world.edgeStatuses)
      : null;

  const handleDepart = (nodeId: string) => {
    if (inCombat) return;
    const conn = adjMap.get(nodeId);
    if (!conn) return;
    const st: EdgeStatus = world.edgeStatuses[conn.edge.id] ?? conn.edge.defaultStatus;
    if (st === 'BLOCKED') {
      engageRoadBlockade(conn.edge.id);
    } else {
      travel(nodeId);
    }
    onNavigated?.();
  };

  return (
    <div className="v8-wartable-shell" role="region" aria-label="卡莱恩北境羊皮战盘舆图">
      <div className="v8-wartable-canvas">
        <img
          src={worldMapUrl}
          alt="卡莱恩北境 3K 手绘羊皮舆图"
          className="v7-atlas-img"
        />

        {/* 左上角古籍卷题牌匾 */}
        <div className="v8-map-cartouche-title">
          <strong>卡莱恩北境舆图</strong>
          <small>单击任意地标查阅详情 · 双击或点左下角火漆按钮启程</small>
        </div>

        {/* 右上角圆形黄铜火漆合卷钮 */}
        {onClose && (
          <button
            type="button"
            className="v8-map-close-orb"
            onClick={onClose}
            aria-label="收起舆图"
            title="收起舆图 [ESC]"
          >
            <CloseIcon size={18} />
          </button>
        )}

        {/* 手绘墨迹贝塞尔行军线 */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="v7-atlas-routes">
          {EDGES_DATA.map((edge) => {
            const from = PARCHMENT_COORDS[edge.fromNodeId];
            const to = PARCHMENT_COORDS[edge.toNodeId];
            if (!from || !to) return null;
            const ctrl =
              CURVED_ROUTES[`${edge.fromNodeId}->${edge.toNodeId}`] ??
              CURVED_ROUTES[`${edge.toNodeId}->${edge.fromNodeId}`] ?? {
                cx: (from.x + to.x) / 2,
                cy: (from.y + to.y) / 2,
              };
            const status: EdgeStatus = world.edgeStatuses[edge.id] ?? edge.defaultStatus;
            const isFromCurrent =
              edge.fromNodeId === currentId || edge.toNodeId === currentId;
            const isFocusedLeg =
              isFromCurrent &&
              (edge.fromNodeId === focusedNode.id || edge.toNodeId === focusedNode.id);

            const stroke =
              status === 'BLOCKED'
                ? '#9e1c2e'
                : isFocusedLeg
                  ? '#a8293a'
                  : isFromCurrent
                    ? 'rgba(136, 46, 36, 0.65)'
                    : 'rgba(92, 66, 38, 0.34)';

            return (
              <path
                key={edge.id}
                d={`M ${from.x} ${from.y} Q ${ctrl.cx} ${ctrl.cy} ${to.x} ${to.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={isFocusedLeg ? 0.48 : status === 'BLOCKED' ? 0.38 : isFromCurrent ? 0.30 : 0.18}
                strokeDasharray={status === 'BLOCKED' ? '0.8 0.6' : '1.1 0.85'}
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* 手写墨迹地域浮字 */}
        <div className="v7-atlas-region-script" style={{ left: '53%', top: '24%' }}>
          青苔林道
        </div>
        <div className="v7-atlas-region-script gorge" style={{ left: '80%', top: '50%' }}>
          赤铁矿谷
        </div>
        <div className="v7-atlas-region-script frost" style={{ left: '78%', top: '8.5%' }}>
          霜星裂谷
        </div>

        {/* 全部 10 个立体战旗棋子（均可单击选中查阅完整情报，相邻节点双击可立即启程） */}
        {NODES_DATA.map((node) => {
          const pt = PARCHMENT_COORDS[node.id];
          if (!pt) return null;
          const isCurrent = node.id === currentId;
          const isSelected = node.id === selectedId;
          const conn = adjMap.get(node.id);
          const edgeStatus: EdgeStatus | null = conn
            ? (world.edgeStatuses[conn.edge.id] ?? conn.edge.defaultStatus)
            : null;
          const reachable = !inCombat && Boolean(conn);
          const isBlocked = edgeStatus === 'BLOCKED';
          const isBossNode = node.id === 'gorge_shaft';
          const tokenUrl = getTokenSprite(node.id);

          return (
            <button
              key={node.id}
              type="button"
              className={`v8-token-marker ${isCurrent ? 'current' : ''} ${
                reachable ? 'reachable' : ''
              } ${isSelected ? 'selected' : ''} ${isBlocked ? 'blocked' : ''} ${isBossNode ? 'boss' : ''}`}
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setSelectedId(node.id)}
              onClick={() => setSelectedId(node.id)}
              onDoubleClick={() => {
                if (reachable) handleDepart(node.id);
              }}
            >
              <span className="v8-token-ground-ring" aria-hidden="true" />
              <img src={tokenUrl} alt={node.name} className="v8-token-figure" />

              {isCurrent && (
                <span className="v8-token-hero-crest" title="当前驻足于此">
                  <img src={ART_ASSET_OVERRIDES[player.classId]} alt={player.name} />
                </span>
              )}

              <span className="v8-token-caption">
                <strong>{node.name}</strong>
                {isCurrent ? (
                  <em className="current">当前驻足</em>
                ) : reachable ? (
                  <em className={isBlocked ? 'blocked' : 'go'}>
                    {isBlocked ? '道路封锁' : `${conn?.edge.travelHours}小时可达`}
                  </em>
                ) : (
                  <em style={{ color: '#6c5a44' }}>危 {node.dangerLevel}</em>
                )}
              </span>
            </button>
          );
        })}

        {/* V10 右下角温润羊皮卷行军情报手札（彻底消灭冷黑方块，完整展示地点背景、魔物、资源与启程按钮） */}
        <aside className="v10-map-dossier" aria-label="所选地点详细情报">
          <div className="v10-map-dossier-head">
            <div className="v10-map-dossier-title">
              <strong>{focusedNode.name}</strong>
              <span className="v7-parchment-chip">{NODE_KIND_SHORT[focusedNode.type]}</span>
              {focusedNode.dangerLevel > 0 ? (
                <span className="v7-parchment-chip danger">危 {focusedNode.dangerLevel}</span>
              ) : (
                <span className="v7-parchment-chip go">安全枢纽</span>
              )}
            </div>
            <span className="v10-map-dossier-region">{focusedRegion.name}</span>
          </div>

          <p className="v10-map-dossier-desc">{focusedNode.description}</p>

          <div className="v10-map-intel-grid">
            <div className="v10-map-intel-row">
              <span className="v10-map-intel-label">地脉浓度</span>
              <span className="v10-map-intel-val">
                星素 {focusedNode.leyDensity}%
                {focusedConn && focusedEdgeStatus && (
                  <span
                    className={`v7-parchment-chip ${
                      focusedEdgeStatus === 'BLOCKED'
                        ? 'danger'
                        : focusedEdgeStatus === 'HAZARD'
                          ? ''
                          : 'go'
                    }`}
                  >
                    商路：{getRoadStatusLabel(focusedEdgeStatus)} · {focusedConn.edge.travelHours}h
                  </span>
                )}
              </span>
            </div>

            {focusedNode.type === 'TOWN' ? (
              <div className="v10-map-intel-row">
                <span className="v10-map-intel-label">城内设施</span>
                <span className="v10-map-intel-val">
                  星环公会 · 霍尔格铁匠铺 · 金色天平商行 · 断剑与麦酒酒馆
                </span>
              </div>
            ) : (
              <>
                <div className="v10-map-intel-row">
                  <span className="v10-map-intel-label">出没魔物</span>
                  <span className="v10-map-intel-val">
                    {focusedNode.encounterPool.length > 0
                      ? focusedNode.encounterPool.map((e) => {
                          const mon = getMonsterById(e.monsterId);
                          return (
                            <span
                              key={mon.id}
                              className={`v7-parchment-chip ${mon.niche === 'LORD' ? 'danger' : ''}`}
                            >
                              {mon.name}
                              {mon.niche === 'LORD' ? '（领主）' : ''}
                            </span>
                          );
                        })
                      : '无野外魔物'}
                  </span>
                </div>

                <div className="v10-map-intel-row">
                  <span className="v10-map-intel-label">地脉物产</span>
                  <span className="v10-map-intel-val">
                    {focusedNode.gatherSources.length > 0
                      ? focusedNode.gatherSources.map((src) => {
                          const mat = getMaterialById(src.materialId);
                          const ic = getItemIconUrl(src.materialId);
                          return (
                            <span key={src.materialId} className="v10-map-inline-mat">
                              {ic && <img src={ic} alt="" />}
                              {mat.name}
                            </span>
                          );
                        })
                      : '此地无矿脉与草药采集点'}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="v10-map-dossier-actions">
            {focusedIsCurrent ? (
              <span className="v7-parchment-chip" style={{ flex: 1, textAlign: 'center', padding: '7px 10px' }}>
                当前正驻足于「{focusedNode.name}」
              </span>
            ) : focusedConn && !inCombat ? (
              <button
                type="button"
                className="btn-wine"
                style={{ flex: 1, padding: '8px 14px', fontSize: '0.84rem' }}
                onClick={() => handleDepart(focusedNode.id)}
              >
                {focusedEdgeStatus === 'BLOCKED'
                  ? `强行突入清剿封锁 · ${focusedNode.name}`
                  : `启程前往「${focusedNode.name}」（耗时 ${focusedConn.edge.travelHours} 小时）`}
              </button>
            ) : focusedNode.id === STARTING_NODE_ID && returnPlan && !inCombat ? (
              <button
                type="button"
                className="btn-wine"
                style={{ flex: 1, padding: '8px 14px', fontSize: '0.84rem' }}
                onClick={() => {
                  returnToTown();
                  onNavigated?.();
                }}
              >
                沿畅通路速返灰棘堡（共 {returnPlan.totalHours} 小时）
              </button>
            ) : (
              <span className="v7-parchment-chip" style={{ flex: 1, textAlign: 'center', padding: '7px 10px' }}>
                {focusedPathPlan
                  ? `需先经由「${NODES_DATA.find((n) => n.id === focusedPathPlan.nodeIds[1])?.name ?? '相邻据点'}」逐步推进（全程 ${focusedPathPlan.totalHours}h）`
                  : '与当前位置无直连畅通古道'}
              </span>
            )}

            {returnPlan && !inCombat && focusedNode.id !== STARTING_NODE_ID && (
              <button
                type="button"
                className="btn-ink-line sm"
                style={{
                  background: '#fbf6ea',
                  color: '#241b13',
                  borderColor: 'rgba(148, 110, 54, 0.52)',
                }}
                onClick={() => {
                  returnToTown();
                  onNavigated?.();
                }}
              >
                速返灰棘堡 ({returnPlan.totalHours}h)
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
