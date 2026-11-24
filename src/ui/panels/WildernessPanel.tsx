import {
  ECOLOGY_LORD_BOUNTIFUL_DAYS,
  findShortestPath,
  getAdjacentConnections,
  getMaterialById,
  getMonsterById,
  getMonsterRespawnCooldownDays,
  getNodeById,
  getPityCount,
  getRegionById,
  getRegionPrimaryPredatorId,
  getRegionPrimaryTradeEdgeId,
  isPredatorSpilloverActive,
  STARTING_NODE_ID,
  type EdgeStatus,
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
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);

  if (!gameState) return null;

  const node = getNodeById(gameState.world.currentNodeId);
  const region = getRegionById(node.regionId);
  const regionEco = gameState.ecology[node.regionId];
  const primaryEdgeId = getRegionPrimaryTradeEdgeId(node.regionId);
  const regionRoadStatus: EdgeStatus = primaryEdgeId
    ? (gameState.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';

  const adjacent = getAdjacentConnections(node.id);
  const canGather = node.gatherSources.length > 0;
  const canExplore = node.encounterPool.length > 0;
  const spilloverActive = isPredatorSpilloverActive(gameState, node.regionId);
  const spilloverPredatorId = spilloverActive ? getRegionPrimaryPredatorId(node.regionId) : null;
  const lordEntry = node.encounterPool
    .map((e) => getMonsterById(e.monsterId))
    .find((m) => m.niche === 'LORD');
  const lordCooldownDays = lordEntry ? getMonsterRespawnCooldownDays(gameState, lordEntry.id) : 0;
  const bountifulDaysLeft = regionEco?.bountifulDaysLeft ?? 0;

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
          {regionRoadStatus === 'BLOCKED' && (
            <span className="pill danger">⛔ 商路封锁 BLOCKED</span>
          )}
          {regionRoadStatus === 'HAZARD' && (
            <span className="pill warn">⚠️ 商路警戒 HAZARD</span>
          )}
          {regionRoadStatus === 'OPEN' && <span className="pill safe">✓ 商路畅通</span>}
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

      {regionEco?.activeEvent && (
        <div
          className={`item-card ${
            regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
              ? 'bountiful-alert-card'
              : regionEco.activeEvent.roadStatus === 'BLOCKED'
                ? 'blockade-alert-card'
                : 'hazard-alert-card'
          }`}
          style={{ marginBottom: 8 }}
        >
          <div className="item-card-head">
            <span className="item-card-title">
              {regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
                ? '🌿 '
                : regionEco.activeEvent.roadStatus === 'BLOCKED'
                  ? '🚨 '
                  : '⚠️ '}
              当前区域事件：{regionEco.activeEvent.title}
            </span>
            <span
              className={`pill ${
                regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
                  ? 'safe'
                  : regionEco.activeEvent.roadStatus === 'BLOCKED'
                    ? 'danger'
                    : 'warn'
              }`}
            >
              {regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
                ? `余 ${bountifulDaysLeft}/${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日 · 采集产出 +25%`
                : `底层 ${regionEco.density.prey} · 掠食者 ${regionEco.density.predator}`}
            </span>
          </div>
          <div className="item-card-desc">{regionEco.activeEvent.description}</div>
        </div>
      )}

      {bountifulDaysLeft > 0 && regionEco?.activeEvent?.type !== 'BOUNTIFUL_HARVEST' && (
        <div className="item-card bountiful-alert-card" style={{ marginBottom: 8 }}>
          <div className="item-card-head">
            <span className="item-card-title">🌿 区域丰饶期生效中（{region.name}）</span>
            <span className="pill safe">
              余 {bountifulDaysLeft}/{ECOLOGY_LORD_BOUNTIFUL_DAYS} 日 · 采集产出 +25%
            </span>
          </div>
          <div className="item-card-desc">
            区域领主压制已解除，本区采集成功率与丰饶附加产出提升 +25%。
          </div>
        </div>
      )}

      {lordEntry && (
        <div className="item-card boss-lair-card" style={{ marginBottom: 8 }}>
          <div className="item-card-head">
            <span className="item-card-title">👑 区域领主巢穴：{lordEntry.name}</span>
            {lordCooldownDays > 0 ? (
              <span className="pill safe">已讨伐 · 重生冷却余 {lordCooldownDays} 日</span>
            ) : (
              <span className="pill danger">
                初始 {lordEntry.initialArmorStacks} 层岩甲 · HP {lordEntry.stats.hp}
              </span>
            )}
          </div>
          <div className="item-card-desc">
            {lordEntry.mechanicSummary}
          </div>
          <div className="ingredient-list">
            {lordEntry.loot.slotA.map((drop) => (
              <span key={drop.materialId} className="ing-chip ok">
                必掉：{getMaterialById(drop.materialId).name}×{drop.minQty}
              </span>
            ))}
            {lordEntry.loot.slotC.map((drop) => {
              const mat = getMaterialById(drop.materialId);
              const pity = getPityCount(gameState.pityTracker, lordEntry.id, drop.materialId);
              return (
                <span key={drop.materialId} className="ing-chip">
                  稀有：{mat.name}（{Math.round(drop.baseChance * 100)}%，保底 {pity}/{drop.pityThreshold}）
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="card-stack">
        {canExplore && (
          <div className="item-card">
            <div className="item-card-head">
              <span className="item-card-title">🐾 区域出没魔物</span>
              {regionEco && (
                <span className="muted" style={{ fontSize: 11 }}>
                  生态密度：底层 {regionEco.density.prey} / 中层 {regionEco.density.predator} / 精英{' '}
                  {regionEco.density.apex}
                </span>
              )}
            </div>
            <div className="ingredient-list">
              {node.encounterPool.map((entry) => {
                const mon = getMonsterById(entry.monsterId);
                const cooldownDays = getMonsterRespawnCooldownDays(gameState, mon.id);
                return (
                  <span key={mon.id} className={`ing-chip ${cooldownDays > 0 ? 'lack' : ''}`}>
                    {mon.name}（{mon.nicheLabel}
                    {cooldownDays > 0 ? ` · 重生冷却余 ${cooldownDays} 日` : ''}）
                  </span>
                );
              })}
              {spilloverPredatorId &&
                !node.encounterPool.some((e) => e.monsterId === spilloverPredatorId) && (
                  <span className="ing-chip lack">
                    ⚠️ 外溢：{getMonsterById(spilloverPredatorId).name}（饥饿外溢侵入）
                  </span>
                )}
            </div>
          </div>
        )}

        {canGather && (
          <div className="item-card">
            <div className="item-card-head">
              <span className="item-card-title">⛏️ 节点可采集资源</span>
              {(regionEco?.bountifulDaysLeft ?? 0) > 0 && (
                <span className="pill safe">🌿 丰饶期产出 +25%</span>
              )}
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
          <button
            type="button"
            className="primary-btn"
            disabled={Boolean(lordEntry && lordCooldownDays > 0 && node.encounterPool.length === 1)}
            onClick={explore}
          >
            {lordEntry
              ? lordCooldownDays > 0
                ? `👑 ${lordEntry.name}重生冷却中（余 ${lordCooldownDays} 日）`
                : `🔥 挑战区域领主：${lordEntry.name}（耗时 1h）`
              : `⚔️ 探索遇敌（耗时 1h${regionRoadStatus === 'HAZARD' ? ' · 掠食者遇敌翻倍' : ''}）`}
          </button>
        )}
        {canGather && (
          <button type="button" className="secondary-btn" onClick={gather}>
            ⛏️ 采集资源（耗时 1h{bountifulDaysLeft > 0 ? ' · 丰饶 +25%' : ''}）
          </button>
        )}
      </div>

      {/* 相邻节点移动 + 封锁路段突入清剿 + 非直连节点一键沿路返回灰棘堡 */}
      <div style={{ marginTop: 14, borderTop: '1px dashed rgba(139, 109, 63, 0.45)', paddingTop: 10 }}>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
          🧭 前往相邻节点
        </div>
        <div className="wilderness-actions" style={{ marginTop: 0 }}>
          {adjacent.map(({ edge, targetNode }) => {
            const status = gameState.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
            if (status === 'BLOCKED') {
              return (
                <div key={targetNode.id} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled
                    title="该路段已被魔物封锁（BLOCKED），普通通行阻断"
                  >
                    ⛔ {targetNode.name}（封锁 BLOCKED）
                  </button>
                  <button
                    type="button"
                    className="mini-btn danger"
                    onClick={() => engageRoadBlockade(edge.id)}
                  >
                    ⚔️ 强行突入清剿封路魔物
                  </button>
                </div>
              );
            }
            return (
              <button
                key={targetNode.id}
                type="button"
                className={`secondary-btn ${status === 'HAZARD' ? 'hazard-travel-btn' : ''}`}
                onClick={() => travel(targetNode.id)}
              >
                {status === 'HAZARD' ? '⚠️ ' : targetNode.type === 'TOWN' ? '🏰 返回 ' : '➡️ 前往 '}
                {targetNode.name}（耗时 {edge.travelHours}h
                {status === 'HAZARD' ? ' · 警戒 HAZARD' : ''}）
              </button>
            );
          })}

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
        {!isDirectlyConnectedToTown && !returnPlan && (
          <div className="muted" style={{ fontSize: 11.5, marginTop: 6, color: '#ffb8b2' }}>
            ⛔ 通往灰棘堡的主干商路当前已被封锁（BLOCKED），请退至封锁道口发起清剿以恢复归途。
          </div>
        )}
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
