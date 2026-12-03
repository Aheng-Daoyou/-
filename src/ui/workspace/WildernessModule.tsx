import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildEcologyMarketRipple,
  ECOLOGY_LORD_BOUNTIFUL_DAYS,
  findShortestPath,
  getAdjacentConnections,
  getMaterialById,
  getMonsterById,
  getMonsterRespawnCooldownDays,
  getNodeById,
  getNodeGatherQuotaStatus,
  getPityCount,
  getPlayerStamina,
  getRegionById,
  getRegionPrimaryPredatorId,
  getWildEventById,
  isNightHour,
  isPredatorSpilloverActive,
  STARTING_NODE_ID,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { EditorialDrawer, MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { FramelessActionItem } from '../components/HeraldicRibbon.tsx';

export interface WildernessModuleProps {
  readonly onOpenMap?: (focusNodeId?: string) => void;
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
  const gatherQuota = getNodeGatherQuotaStatus(gameState, node.id);
  const staminaInfo = getPlayerStamina(gameState.player);
  const isNight = isNightHour(gameState.world.hour);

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
  const ecoRipple = buildEcologyMarketRipple(gameState, node.regionId, { kind: 'GATHER' });

  return (
    <>
      <div className="zen-action-list">
        {regionEco?.activeEvent && (
          <div className="zen-eco-note">
            <strong>{regionEco.activeEvent.title}</strong>
            <span>
              {regionEco.activeEvent.type === 'BOUNTIFUL_HARVEST'
                ? `丰饶余 ${bountifulDays}/${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日`
                : '生态异动'}
            </span>
          </div>
        )}
        {ecoRipple && (
          <div className="zen-eco-note" title={ecoRipple.detail}>
            <strong>生态与行市涟漪</strong>
            <span>{ecoRipple.headline}</span>
          </div>
        )}

        {canExplore && (
          <FramelessActionItem
            primary
            icon={<MedievalGlyph kind="sword" size={19} />}
            title={
              lordMonster
                ? lordCooldown > 0
                  ? `${lordMonster.name} 冷却中（余 ${lordCooldown} 日）`
                  : `讨伐领主 · ${lordMonster.name}`
                : '深入巡查遇敌'
            }
            meta={
              lordMonster
                ? `岩甲 ${lordMonster.initialArmorStacks} 层 · 生命 ${lordMonster.stats.hp}`
                : `${node.encounterPool.map((e) => getMonsterById(e.monsterId).name).join(' / ')} · 1时${isNight ? ' · 深夜高危+10%掉率' : ''}${staminaInfo.fatigued ? ' · 疲惫' : ''}`
            }
            metaTone="crimson"
            disabled={exploreBlocked}
            onClick={explore}
          />
        )}

        <FramelessActionItem
          icon={<MedievalGlyph kind="bag" size={18} />}
          title={
            !canGather
              ? '本处无脉矿'
              : gatherQuota.exhausted
                ? '今日脉矿已采尽'
                : '采集地脉资源'
          }
          meta={
            canGather
              ? gatherQuota.exhausted
                ? `今日 ${gatherQuota.used}/${gatherQuota.hardCap} · 次日再生`
                : `${node.gatherSources.map((s) => getMaterialById(s.materialId).name).join(' / ')} · 余 ${gatherQuota.remaining}/${gatherQuota.hardCap}${gatherQuota.depleted ? ' · 枯竭×0.5' : ''}${bountifulDays > 0 ? ' · 丰饶+25%' : ''}`
              : '前往浅滩或矿谷采集'
          }
          metaTone={gatherQuota.exhausted || gatherQuota.depleted ? 'crimson' : bountifulDays > 0 ? 'forest' : 'gold'}
          disabled={!canGather || gatherQuota.exhausted}
          onClick={gather}
        />

        <FramelessActionItem
          icon={<MedievalGlyph kind="codex" size={18} />}
          title="生态勘测情报"
          meta={`地脉 ${node.leyDensity}% · 种群与保底`}
          onClick={() => setShowSurvey(true)}
        />

        <div className="zen-action-sep" aria-hidden="true" />

        {adjacent.map(({ edge, targetNode }) => {
          const st = gameState.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
          const isBlocked = st === 'BLOCKED';
          return (
            <FramelessActionItem
              key={edge.id}
              primary={isBlocked}
              icon={<MedievalGlyph kind="map" size={17} />}
              title={
                isBlocked
                  ? `清剿封锁 · ${targetNode.name}`
                  : `${targetNode.type === 'TOWN' ? '返回' : '前往'} ${targetNode.name}`
              }
              meta={isBlocked ? '商路封锁' : `${edge.travelHours} 小时`}
              metaTone={isBlocked ? 'crimson' : 'gold'}
              onClick={() => (isBlocked ? engageRoadBlockade(edge.id) : travel(targetNode.id))}
            />
          );
        })}

        {returnPlan && returnPlan.steps > 1 && (
          <FramelessActionItem
            icon={<MedievalGlyph kind="map" size={17} />}
            title="速返灰棘堡"
            meta={`${returnPlan.totalHours} 小时`}
            onClick={returnToTown}
          />
        )}

        {onOpenMap && (
          <FramelessActionItem
            icon={<MedievalGlyph kind="map" size={17} />}
            title="展开北境舆图"
            onClick={() => onOpenMap()}
          />
        )}
      </div>

      {pendingWildEventData &&
        createPortal(
          <EditorialDrawer
            indexCode={`荒野奇遇 · ${region.name}`}
            title={pendingWildEventData.title}
            subtitle="探索途中突发分支事件，你的抉择将影响补给、势力声望与人物羁绊。"
            dismissible={false}
            onClose={() => {}}
          >
            <p className="ledger-row-desc" style={{ lineHeight: 1.75, fontSize: '0.92rem', marginBottom: 14 }}>
              {pendingWildEventData.description}
            </p>
            <div className="tome-choice-stack">
              {pendingWildEventData.choices.map((ch) => {
                const insufficientCopper =
                  ch.copperDelta < 0 && gameState.player.copper < Math.abs(ch.copperDelta);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`tome-choice-btn ${ch.triggerCombatMonsterId ? 'danger' : ''}`}
                    disabled={insufficientCopper}
                    onClick={() => resolveWildEvent(ch.id)}
                  >
                    <div className="tome-choice-label">
                      ◆ {ch.label}
                    </div>
                    <div className="tome-choice-meta">
                      {ch.copperDelta !== 0 ? `铜币 ${ch.copperDelta > 0 ? `+${ch.copperDelta}` : ch.copperDelta} · ` : ''}
                      {insufficientCopper ? '铜币不足 · ' : ''}
                      {ch.hpDelta !== 0 ? `生命 ${ch.hpDelta > 0 ? `+${ch.hpDelta}` : ch.hpDelta} · ` : ''}
                      {ch.etherDelta !== 0 ? `星素 ${ch.etherDelta > 0 ? `+${ch.etherDelta}` : ch.etherDelta} · ` : ''}
                      {ch.reputationDelta > 0 ? `声望 +${ch.reputationDelta} · ` : ''}
                      {ch.grantMaterialId ? `获得素材×${ch.grantMaterialQty} · ` : ''}
                      {ch.triggerCombatMonsterId ? '✦ 可能触发战斗' : '安全结算'}
                    </div>
                  </button>
                );
              })}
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
