import { useState } from 'react';
import { createPortal } from 'react-dom';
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
  getWildEventById,
  isPredatorSpilloverActive,
  STARTING_NODE_ID,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { getItemIconUrl } from '../components/ArtSlot.tsx';
import { EditorialDrawer, MedievalGlyph } from '../components/ChronicleOrnament.tsx';

export interface WildernessModuleProps {
  readonly onOpenMap?: () => void;
}

export default function WildernessModule({ onOpenMap }: WildernessModuleProps) {
  const gameState = useGameStore((s) => s.gameState);
  const explore = useGameStore((s) => s.explore);
  const gather = useGameStore((s) => s.gather);
  const travel = useGameStore((s) => s.travel);
  const returnToTown = useGameStore((s) => s.returnToTown);
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);
  const resolveWildEvent = useGameStore((s) => s.resolveWildEvent);

  const [showSurvey, setShowSurvey] = useState(false);

  if (!gameState) return null;

  const pendingWildEventData = gameState.pendingWildEvent
    ? getWildEventById(gameState.pendingWildEvent.eventId)
    : null;

  const node = getNodeById(gameState.world.currentNodeId);
  const region = getRegionById(node.regionId);
  const regionEco = gameState.ecology[node.regionId];
  const adjacent = getAdjacentConnections(node.id);

  const canExplore = node.encounterPool.length > 0;
  const canGather = node.gatherSources.length > 0;

  const spillover = isPredatorSpilloverActive(gameState, node.regionId);
  const spilloverMonId = spillover ? getRegionPrimaryPredatorId(node.regionId) : null;

  const lordMonster = node.encounterPool
    .map((e) => getMonsterById(e.monsterId))
    .find((m) => m.niche === 'LORD');
  const lordCooldown = lordMonster ? getMonsterRespawnCooldownDays(gameState, lordMonster.id) : 0;
  const bountifulDays = regionEco?.bountifulDaysLeft ?? 0;

  const directToTown = adjacent.some((c) => c.targetNode.id === STARTING_NODE_ID);
  const returnPlan = !directToTown
    ? findShortestPath(node.id, STARTING_NODE_ID, gameState.world.edgeStatuses)
    : null;

  const exploreBlocked = Boolean(lordMonster && lordCooldown > 0 && node.encounterPool.length === 1);

  return (
    <>
      <div className="v8-pennant-stack">
        {regionEco?.activeEvent && (
          <div className="v8-eco-ribbon">
            <strong>{regionEco.activeEvent.title}</strong>
            <em className={`v8-wax-chip ${regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST' ? 'moss' : 'wine'}`}>
              {regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
                ? `丰饶余 ${bountifulDays}/${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日`
                : '生态异动'}
            </em>
          </div>
        )}

        {canExplore && (
          <button
            type="button"
            className="v8-heraldic-pennant expedition"
            disabled={exploreBlocked}
            onClick={explore}
          >
            <span className="v8-pennant-crest">
              <MedievalGlyph kind="sword" size={20} />
            </span>
            <span className="v8-pennant-body">
              <span className="v8-pennant-head">
                <strong>
                  {lordMonster
                    ? lordCooldown > 0
                      ? `${lordMonster.name} 冷却中（余 ${lordCooldown} 日）`
                      : `讨伐领主 · ${lordMonster.name}`
                    : '深入巡查遇敌'}
                </strong>
                <em className="v8-wax-chip gold">1时</em>
              </span>
              <small>
                {lordMonster
                  ? `岩甲 ${lordMonster.initialArmorStacks} 层 · 生命 ${lordMonster.stats.hp}`
                  : `出没：${node.encounterPool.map((e) => getMonsterById(e.monsterId).name).join(' / ')}`}
              </small>
            </span>
          </button>
        )}

        <button
          type="button"
          className="v8-heraldic-pennant"
          disabled={!canGather}
          onClick={gather}
        >
          <span className="v8-pennant-crest">
            <MedievalGlyph kind="bag" size={18} />
          </span>
          <span className="v8-pennant-body">
            <span className="v8-pennant-head">
              <strong>{canGather ? '采集地脉资源' : '本处无脉矿'}</strong>
              {bountifulDays > 0 && <em className="v8-wax-chip moss">丰饶+25%</em>}
            </span>
            <small style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {canGather
                ? node.gatherSources.map((s) => {
                    const mat = getMaterialById(s.materialId);
                    const ic = getItemIconUrl(s.materialId);
                    return (
                      <span key={s.materialId} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        {ic && <img src={ic} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
                        {mat.name}
                      </span>
                    );
                  })
                : '前往浅滩或矿谷采集'}
            </small>
          </span>
        </button>

        <button type="button" className="v8-heraldic-pennant" onClick={() => setShowSurvey(true)}>
          <span className="v8-pennant-crest">
            <MedievalGlyph kind="codex" size={18} />
          </span>
          <span className="v8-pennant-body">
            <span className="v8-pennant-head">
              <strong>生态勘测情报</strong>
              <em className="v8-wax-chip gold">地脉 {node.leyDensity}%</em>
            </span>
            <small>三层种群密度与稀有保底</small>
          </span>
        </button>

        {adjacent.map(({ edge, targetNode }) => {
          const st = gameState.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
          const isBlocked = st === 'BLOCKED';
          return (
            <button
              key={edge.id}
              type="button"
              className={`v8-heraldic-pennant compact ${isBlocked ? 'expedition' : ''}`}
              onClick={() => (isBlocked ? engageRoadBlockade(edge.id) : travel(targetNode.id))}
            >
              <span className="v8-pennant-crest">
                <MedievalGlyph kind="map" size={16} />
              </span>
              <span className="v8-pennant-body">
                <span className="v8-pennant-head">
                  <strong>
                    {isBlocked
                      ? `清剿 → ${targetNode.name}`
                      : `${targetNode.type === 'TOWN' ? '← 返回' : '前往'} ${targetNode.name}`}
                  </strong>
                  <em className={`v8-wax-chip ${isBlocked ? 'wine' : 'gold'}`}>
                    {isBlocked ? '封锁' : `${edge.travelHours}h`}
                  </em>
                </span>
              </span>
            </button>
          );
        })}

        {returnPlan && returnPlan.steps > 1 && (
          <button type="button" className="v8-heraldic-pennant compact" onClick={returnToTown}>
            <span className="v8-pennant-crest">
              <MedievalGlyph kind="map" size={16} />
            </span>
            <span className="v8-pennant-body">
              <span className="v8-pennant-head">
                <strong>← 速返灰棘堡</strong>
                <em className="v8-wax-chip gold">{returnPlan.totalHours}h</em>
              </span>
            </span>
          </button>
        )}

        {onOpenMap && (
          <button type="button" className="v8-heraldic-pennant compact" onClick={onOpenMap}>
            <span className="v8-pennant-crest">
              <MedievalGlyph kind="map" size={16} />
            </span>
            <span className="v8-pennant-body">
              <span className="v8-pennant-head">
                <strong>展开北境行军舆图</strong>
                <em className="v8-wax-chip gold">舆图</em>
              </span>
            </span>
          </button>
        )}
      </div>

      {pendingWildEventData &&
        createPortal(
          <EditorialDrawer
            indexCode={`荒野奇遇 · ${region.name}`}
            title={pendingWildEventData.title}
            subtitle="探索途中突发分支事件，你的抉择将影响补给、势力声望与人物羁绊。"
            onClose={() => {}}
          >
            <p className="ledger-row-desc" style={{ lineHeight: 1.75, fontSize: '0.92rem', marginBottom: 14 }}>
              {pendingWildEventData.description}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {pendingWildEventData.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="v8-mini-btn"
                  style={{
                    textAlign: 'left',
                    padding: '12px 16px',
                    borderColor: ch.triggerCombatMonsterId
                      ? 'rgba(208, 86, 102, 0.55)'
                      : 'rgba(229, 184, 102, 0.42)',
                    background: 'rgba(22, 30, 48, 0.85)',
                  }}
                  onClick={() => resolveWildEvent(ch.id)}
                >
                  <div style={{ fontWeight: 600, color: 'var(--ink-strong)', fontSize: '0.9rem' }}>
                    ◆ {ch.label}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--gold-accent)', marginTop: 4 }}>
                    {ch.copperDelta !== 0 ? `铜币 ${ch.copperDelta > 0 ? `+${ch.copperDelta}` : ch.copperDelta} · ` : ''}
                    {ch.hpDelta !== 0 ? `生命 ${ch.hpDelta > 0 ? `+${ch.hpDelta}` : ch.hpDelta} · ` : ''}
                    {ch.etherDelta !== 0 ? `星素 ${ch.etherDelta > 0 ? `+${ch.etherDelta}` : ch.etherDelta} · ` : ''}
                    {ch.reputationDelta > 0 ? `声望 +${ch.reputationDelta} · ` : ''}
                    {ch.grantMaterialId ? `获得素材×${ch.grantMaterialQty} · ` : ''}
                    {ch.triggerCombatMonsterId ? '⚔️ 可能触发战斗' : '安全结算'}
                  </div>
                </button>
              ))}
            </div>
          </EditorialDrawer>,
          document.body,
        )}

      {showSurvey &&
        createPortal(
          <EditorialDrawer
            indexCode={`生态勘测 · ${region.name}`}
            title={`${node.name} · 生态与产出报告`}
            subtitle={`地脉星素浓度 ${node.leyDensity}% · 危险度 ${node.dangerLevel}`}
            onClose={() => setShowSurvey(false)}
          >
            {regionEco && (
              <div className="v4-card-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div className="v4-module-card tone-emerald">
                  <span className="kicker-tag">底层猎物</span>
                  <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-light)' }}>
                    {regionEco.density.prey}
                  </strong>
                </div>
                <div className="v4-module-card tone-gold">
                  <span className="kicker-tag">中层掠食者</span>
                  <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-light)' }}>
                    {regionEco.density.predator}
                  </strong>
                </div>
                <div className="v4-module-card tone-crimson">
                  <span className="kicker-tag">顶层精英</span>
                  <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-light)' }}>
                    {regionEco.density.apex}
                  </strong>
                </div>
              </div>
            )}

            {lordMonster && (
              <div className="v4-module-card tone-crimson">
                <div className="ledger-row-head">
                  <strong style={{ color: 'var(--ink-light)', fontSize: '1rem' }}>区域领主：{lordMonster.name}</strong>
                  <span className={`status-tag ${lordCooldown > 0 ? 'moss' : 'wine'}`}>
                    {lordCooldown > 0 ? `重生冷却余 ${lordCooldown} 日` : `岩甲 ${lordMonster.initialArmorStacks} 层 · HP ${lordMonster.stats.hp}`}
                  </span>
                </div>
                <p className="ledger-row-desc">{lordMonster.mechanicSummary}</p>
                <div className="ledger-chips">
                  {lordMonster.loot.slotA.map((d) => (
                    <span key={d.materialId} className="status-tag moss">
                      必掉：{getMaterialById(d.materialId).name}×{d.minQty}
                    </span>
                  ))}
                  {lordMonster.loot.slotC.map((d) => {
                    const pity = getPityCount(gameState.pityTracker, lordMonster.id, d.materialId);
                    return (
                      <span key={d.materialId} className="status-tag ether">
                        稀有：{getMaterialById(d.materialId).name}（保底 {pity}/{d.pityThreshold}）
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="v4-card-grid">
              {canExplore && (
                <div className="v4-module-card">
                  <strong style={{ color: 'var(--ink-light)' }}>本节点出没物种</strong>
                  <div className="ledger-chips">
                    {node.encounterPool.map((entry) => {
                      const mon = getMonsterById(entry.monsterId);
                      return (
                        <span key={mon.id} className="status-tag ink">
                          {mon.name} · {mon.nicheLabel}
                        </span>
                      );
                    })}
                    {spilloverMonId && (
                      <span className="status-tag wine">
                        饥饿外溢：{getMonsterById(spilloverMonId).name}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {canGather && (
                <div className="v4-module-card tone-emerald">
                  <strong style={{ color: 'var(--ink-light)' }}>可采集地脉资源</strong>
                  <div className="ledger-chips">
                    {node.gatherSources.map((src) => (
                      <span key={src.materialId} className="status-tag moss">
                        {getMaterialById(src.materialId).name} ×{src.minQty}–{src.maxQty}（{Math.round(src.baseChance * 100)}%）
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </EditorialDrawer>,
          document.body,
        )}
    </>
  );
}
