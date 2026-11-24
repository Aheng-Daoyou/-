import {
  findShortestPath,
  getAdjacentConnections,
  getMaterialById,
  getMonsterById,
  getNodeById,
  getRegionById,
  STARTING_NODE_ID,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import ArtSlot from '../components/ArtSlot.tsx';
import { HomeReturnIcon } from '../components/Icons.tsx';

const NODE_TYPE_LABELS = {
  TOWN: '城镇枢纽',
  TRAIL: '荒野林道',
  GATHER: '资源采集点',
  LAIR: '魔物巢穴',
} as const;

export default function WildernessPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const explore = useGameStore((s) => s.explore);
  const gather = useGameStore((s) => s.gather);
  const travel = useGameStore((s) => s.travel);
  const returnToTown = useGameStore((s) => s.returnToTown);

  if (!gameState) return null;

  const node = getNodeById(gameState.world.currentNodeId);
  const region = getRegionById(node.regionId);
  const adjacent = getAdjacentConnections(node.id);
  const canGather = node.gatherSources.length > 0;
  const canExplore = node.encounterPool.length > 0;

  const isDirectlyConnectedToTown = adjacent.some((c) => c.targetNode.id === STARTING_NODE_ID);
  const returnPlan = !isDirectlyConnectedToTown
    ? findShortestPath(node.id, STARTING_NODE_ID, gameState.world.edgeStatuses)
    : null;
  const returnViaLabel =
    returnPlan && returnPlan.steps > 1
      ? returnPlan.nodeIds
          .slice(1, -1)
          .map((id) => getNodeById(id).name)
          .join(' → ')
      : '';

  return (
    <section className="panel">
      <div className="panel-title">
        <span>
          🌲 {region.name} · {node.name}
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className="pill accent">{NODE_TYPE_LABELS[node.type]}</span>
          <span className={`pill ${node.dangerLevel >= 3 ? 'danger' : 'warn'}`}>
            危险度 {node.dangerLevel}
          </span>
          <span className="pill">地脉浓度 {node.leyDensity}</span>
        </div>
      </div>

      {/* 野外区域横幅插画槽位 */}
      <ArtSlot
        variant="banner"
        artworkKey={node.id}
        alt={`${region.name} · ${node.name}`}
        assetPathHint={`/assets/regions/${node.id}.webp`}
        overlay={
          <>
            <div className="art-banner-title">
              {region.name} — {node.name}
            </div>
            <div className="art-banner-sub">{node.description}</div>
          </>
        }
      />

      <div className="card-stack">
        {canExplore && (
          <div className="item-card">
            <div className="item-card-head">
              <span className="item-card-title">🐾 区域出没魔物</span>
            </div>
            <div className="ingredient-list">
              {node.encounterPool.map((entry) => {
                const mon = getMonsterById(entry.monsterId);
                return (
                  <span key={mon.id} className="ing-chip">
                    {mon.name}（{mon.nicheLabel}）
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {canGather && (
          <div className="item-card">
            <div className="item-card-head">
              <span className="item-card-title">⛏️ 节点可采集资源</span>
            </div>
            <div className="ingredient-list">
              {node.gatherSources.map((src) => {
                const mat = getMaterialById(src.materialId);
                return (
                  <span key={src.materialId} className="ing-chip ok">
                    {mat.name}（{src.minQty}–{src.maxQty}，成功率 {Math.round(src.baseChance * 100)}%）
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 核心野外动作 */}
      <div className="wilderness-actions">
        {canExplore && (
          <button type="button" className="primary-btn" onClick={explore}>
            ⚔️ 探索遇敌（耗时 1h）
          </button>
        )}
        {canGather && (
          <button type="button" className="secondary-btn" onClick={gather}>
            ⛏️ 采集资源（耗时 1h）
          </button>
        )}
      </div>

      {/* 相邻节点移动 + 非直连节点一键沿路返回灰棘堡 */}
      <div style={{ marginTop: 14, borderTop: '1px dashed rgba(139, 109, 63, 0.45)', paddingTop: 10 }}>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
          🧭 前往相邻节点
        </div>
        <div className="wilderness-actions" style={{ marginTop: 0 }}>
          {adjacent.map(({ edge, targetNode }) => (
            <button
              key={targetNode.id}
              type="button"
              className="secondary-btn"
              onClick={() => travel(targetNode.id)}
            >
              {targetNode.type === 'TOWN' ? '🏰 返回 ' : '➡️ 前往 '}
              {targetNode.name}（耗时 {edge.travelHours}h）
            </button>
          ))}

          {returnPlan && returnPlan.steps > 1 && (
            <button
              type="button"
              className="secondary-btn return-town-btn"
              onClick={returnToTown}
              title={`沿最短畅通道路返回灰棘堡（经由：${returnViaLabel}）`}
            >
              <HomeReturnIcon size={14} />
              <span>沿路返回灰棘堡（共耗时 {returnPlan.totalHours}h）</span>
            </button>
          )}
        </div>
        {returnPlan && returnPlan.steps > 1 && (
          <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
            归途路线：{node.name} → {returnViaLabel} → 灰棘堡（共 {returnPlan.steps} 段路，累加{' '}
            {returnPlan.totalHours} 小时）
          </div>
        )}
      </div>
    </section>
  );
}
