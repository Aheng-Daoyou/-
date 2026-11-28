import { useState } from 'react';
import {
  buildAllFactionStandings,
  computeEquipmentInstanceStats,
  computePlayerStats,
  findShortestPath,
  formatInstanceDisplayName,
  getAdjacentConnections,
  getClassById,
  getEquipmentById,
  getEquippedInstanceForSlot,
  getEquippedInstanceList,
  getNextLevelExpRequired,
  getNodeById,
  getRarityConfig,
  getRegionPrimaryTradeEdgeId,
  NODES_DATA,
  REGIONS_DATA,
  STARTING_NODE_ID,
  type EdgeStatus,
  type EquipmentSlot,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { ART_ASSET_OVERRIDES } from '../components/ArtSlot.tsx';
import { ClassEmblemIcon } from '../components/Icons.tsx';

const SLOT_NAMES: Record<EquipmentSlot, string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

const NODE_TYPE_SHORT = {
  TOWN: '枢纽',
  TRAIL: '林道',
  GATHER: '采集',
  LAIR: '巢穴',
} as const;

export default function LeftPioneerColumn({
  onNavigated,
}: {
  readonly onNavigated?: () => void;
}) {
  const gameState = useGameStore((s) => s.gameState);
  const travel = useGameStore((s) => s.travel);
  const returnToTown = useGameStore((s) => s.returnToTown);
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);
  const unequip = useGameStore((s) => s.unequip);

  const [subTab, setSubTab] = useState<'routes' | 'gear'>('routes');

  if (!gameState) return null;

  const { player, world, activeCombat } = gameState;
  const inCombat = Boolean(activeCombat);
  const cls = getClassById(player.classId);
  const equippedInstances = getEquippedInstanceList(player);
  const stats = computePlayerStats(player.classId, player.level, equippedInstances);
  const nextExp = getNextLevelExpRequired(player.classId, player.level);

  const liveHp = activeCombat ? activeCombat.player.hp : player.hp;
  const liveMaxHp = activeCombat ? activeCombat.player.maxHp : stats.maxHp;
  const liveEther = activeCombat ? activeCombat.player.ether : player.ether;
  const liveMaxEther = activeCombat ? activeCombat.player.maxEther : stats.maxEther;

  const hpPct = Math.min(100, Math.round((liveHp / Math.max(1, liveMaxHp)) * 100));
  const etherPct = Math.min(100, Math.round((liveEther / Math.max(1, liveMaxEther)) * 100));
  const expPct = nextExp ? Math.min(100, Math.round((player.exp / nextExp) * 100)) : 100;

  const isInTown = world.currentNodeId === STARTING_NODE_ID;
  const adjacent = getAdjacentConnections(world.currentNodeId);
  const adjByTarget = new Map(adjacent.map((c) => [c.targetNode.id, c]));
  const returnPlan = !isInTown
    ? findShortestPath(world.currentNodeId, STARTING_NODE_ID, world.edgeStatuses)
    : null;

  const anyBlocked = Object.values(world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazard = Object.values(world.edgeStatuses).some((s) => s === 'HAZARD');
  const standings = buildAllFactionStandings(gameState);

  const runNav = (fn: () => void) => {
    fn();
    onNavigated?.();
  };

  return (
    <aside className="workspace-col col-left" aria-label="角色状态与边境路册">
      {/* 一、角色核心状态与双资源细轨 */}
      <section className="folio-block">
        <div className="pioneer-card-head">
          <div className="pioneer-portrait-frame">
            <img src={ART_ASSET_OVERRIDES[player.classId]} alt={cls.name} />
          </div>
          <div className="pioneer-identity">
            <div className="pioneer-name-row">
              <strong title={player.name}>{player.name}</strong>
              <span className="pioneer-copper">{player.copper} 铜</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className={`status-tag ${cls.tier === 2 ? 'wine' : ''}`}>
                <ClassEmblemIcon classId={cls.id} size={12} />
                {cls.name} · Lv.{player.level}
              </span>
            </div>
            {stats.passives.length > 0 && (
              <div style={{ fontSize: '0.72rem', color: 'var(--wine)' }}>
                被动：{stats.passives.map((p) => p.name).join(' · ')}
              </div>
            )}
          </div>
        </div>

        <div className="vital-meters">
          <div className="vital-row">
            <div className="vital-label">
              <span>生命 HP</span>
              <b>
                {liveHp} / {liveMaxHp}
              </b>
            </div>
            <div className="vital-track">
              <div className="vital-fill hp" style={{ width: `${hpPct}%` }} />
            </div>
          </div>

          <div className="vital-row">
            <div className="vital-label">
              <span>星素 Ether</span>
              <b>
                {liveEther} / {liveMaxEther}
              </b>
            </div>
            <div className="vital-track">
              <div className="vital-fill ether" style={{ width: `${etherPct}%` }} />
            </div>
          </div>

          <div className="vital-row">
            <div className="vital-label">
              <span>阅历 EXP</span>
              <b>{nextExp ? `${player.exp} / ${nextExp}` : `${player.exp} (满级)`}</b>
            </div>
            <div className="vital-track">
              <div className="vital-fill exp" style={{ width: `${expPct}%` }} />
            </div>
          </div>
        </div>

        <div className="pioneer-stat-pairs">
          <div>
            <span>物攻</span>
            <b>{stats.atk}</b>
          </div>
          <div>
            <span>法攻</span>
            <b>{stats.matk}</b>
          </div>
          <div>
            <span>防御</span>
            <b>{stats.def}</b>
          </div>
          <div>
            <span>速度</span>
            <b>{stats.spd}</b>
          </div>
          <div>
            <span>回星</span>
            <b style={{ color: 'var(--ether)' }}>+{stats.etherRegenPerTurn}</b>
          </div>
          <div>
            <span>驻地</span>
            <b style={{ fontFamily: 'var(--font-serif)', fontSize: '0.74rem' }}>
              {getNodeById(world.currentNodeId).name}
            </b>
          </div>
        </div>
      </section>

      {/* 二、路册节点树 / 装备与公会声望 切换 */}
      <section className="folio-block subtle">
        <div className="editorial-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'routes'}
            className={`editorial-tab ${subTab === 'routes' ? 'active' : ''}`}
            onClick={() => setSubTab('routes')}
          >
            边境路册
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'gear'}
            className={`editorial-tab ${subTab === 'gear' ? 'active' : ''}`}
            onClick={() => setSubTab('gear')}
          >
            兵甲与声望
          </button>
        </div>

        {subTab === 'routes' ? (
          <>
            <div className="folio-block-head">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                点击相邻节点直接启程
              </span>
              <span
                className={`status-tag ${
                  anyBlocked ? 'wine' : anyHazard ? 'ether' : 'moss'
                }`}
              >
                {anyBlocked ? '商路封锁' : anyHazard ? '商路警戒' : '全境畅通'}
              </span>
            </div>

            {REGIONS_DATA.map((region) => {
              const regionNodes = NODES_DATA.filter((n) => n.regionId === region.id);
              const eco = gameState.ecology[region.id];
              const bountiful = eco?.bountifulDaysLeft ?? 0;
              const primaryEdgeId = region.isWilderness
                ? getRegionPrimaryTradeEdgeId(region.id)
                : null;
              const roadStatus: EdgeStatus = primaryEdgeId
                ? (world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
                : 'OPEN';

              return (
                <div key={region.id} className="region-group">
                  <div className="region-group-head">
                    <span>{region.name}</span>
                    {region.isWilderness ? (
                      roadStatus === 'BLOCKED' ? (
                        <span className="status-tag wine">封锁 BLOCKED</span>
                      ) : roadStatus === 'HAZARD' ? (
                        <span className="status-tag ether">警戒 HAZARD</span>
                      ) : bountiful > 0 ? (
                        <span className="status-tag moss">丰饶余 {bountiful} 日</span>
                      ) : (
                        <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                          生态平稳
                        </span>
                      )
                    ) : (
                      <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                        秩序石堡
                      </span>
                    )}
                  </div>

                  {regionNodes.map((node) => {
                    const isCurrent = world.currentNodeId === node.id;
                    const conn = adjByTarget.get(node.id);
                    const connStatus: EdgeStatus | null = conn
                      ? (world.edgeStatuses[conn.edge.id] ?? conn.edge.defaultStatus)
                      : null;
                    const canQuickReturn =
                      !isCurrent &&
                      !conn &&
                      node.id === STARTING_NODE_ID &&
                      returnPlan !== null &&
                      returnPlan.steps > 1;

                    return (
                      <div
                        key={node.id}
                        className={`node-tree-item ${isCurrent ? 'is-current' : ''} ${
                          connStatus === 'BLOCKED' ? 'is-blocked' : ''
                        }`}
                      >
                        <div className="node-tree-meta">
                          <strong>
                            {node.name}{' '}
                            <span style={{ fontWeight: 400, color: 'var(--ink-muted)', fontSize: '0.72rem' }}>
                              [{NODE_TYPE_SHORT[node.type]}]
                            </span>
                          </strong>
                          <small>
                            {node.dangerLevel > 0 ? `危 ${node.dangerLevel}` : '4 设施据点'}
                            {node.gatherSources.length > 0 ? ' · 可采集' : ''}
                          </small>
                        </div>

                        {isCurrent ? (
                          <span className="status-tag wine">当前</span>
                        ) : conn && connStatus === 'BLOCKED' ? (
                          <button
                            type="button"
                            className="btn-ink-line sm"
                            style={{ borderColor: 'var(--wine)', color: 'var(--wine)' }}
                            disabled={inCombat}
                            onClick={() => runNav(() => engageRoadBlockade(conn.edge.id))}
                          >
                            突入清剿
                          </button>
                        ) : conn ? (
                          <button
                            type="button"
                            className="btn-ink-line sm"
                            disabled={inCombat}
                            onClick={() => runNav(() => travel(node.id))}
                          >
                            {connStatus === 'HAZARD' ? '警戒·' : ''}前往 {conn.edge.travelHours}h
                          </button>
                        ) : canQuickReturn ? (
                          <button
                            type="button"
                            className="btn-ink-line sm moss"
                            disabled={inCombat}
                            onClick={() => runNav(returnToTown)}
                          >
                            返城 {returnPlan.totalHours}h
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                            {node.id === STARTING_NODE_ID && !isInTown ? '归途受阻' : '需经邻点'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 600, marginBottom: 6 }}>
                穿戴中兵甲
              </div>
              <div className="ledger-list">
                {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
                  const inst = getEquippedInstanceForSlot(player, slot);
                  const eq = inst ? getEquipmentById(inst.templateId) : null;
                  const rCfg = inst ? getRarityConfig(inst.rarity) : null;
                  const instStats = inst ? computeEquipmentInstanceStats(inst) : null;
                  const statParts = instStats
                    ? [
                        instStats.atk ? `物攻+${instStats.atk}` : '',
                        instStats.matk ? `魔攻+${instStats.matk}` : '',
                        instStats.def ? `防御+${instStats.def}` : '',
                        instStats.spd ? `先攻+${instStats.spd}` : '',
                        instStats.maxHp ? `生命+${instStats.maxHp}` : '',
                        instStats.maxEther ? `星素+${instStats.maxEther}` : '',
                      ].filter(Boolean)
                    : [];
                  return (
                    <div key={slot} className="ledger-row" style={{ paddingBlock: 8 }}>
                      <div className="ledger-row-head">
                        <span style={{ fontSize: '0.82rem' }}>
                          <span style={{ color: 'var(--ink-muted)' }}>[{SLOT_NAMES[slot]}] </span>
                          <strong style={rCfg ? { color: rCfg.colorHex } : undefined}>
                            {inst ? formatInstanceDisplayName(inst) : '未穿戴'}
                          </strong>
                        </span>
                        {inst && (
                          <button
                            type="button"
                            className="btn-ink-line sm"
                            disabled={inCombat}
                            onClick={() => unequip(slot)}
                          >
                            卸下
                          </button>
                        )}
                      </div>
                      {inst && eq && (
                        <>
                          {statParts.length > 0 && (
                            <p className="ledger-row-desc" style={{ fontSize: '0.73rem', color: 'var(--ink-light)' }}>
                              {statParts.join(' · ')}
                              {inst.rolledAffixes.length > 0
                                ? ` · ${inst.rolledAffixes.map((a) => `${a.isGreater ? '★' : ''}${a.description}`).join(' / ')}`
                                : ''}
                            </p>
                          )}
                          <p className="ledger-row-desc" style={{ fontSize: '0.74rem' }}>
                            {eq.affix.description}
                          </p>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 600, marginBottom: 6 }}>
                四大行会声望阶位
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {standings.map((st) => (
                  <div key={st.factionId} className="vital-row">
                    <div className="vital-label">
                      <span>{st.name}</span>
                      <b>
                        {st.currentRank.label} ({st.points}
                        {st.nextRank ? `/${st.nextRank.minPoints}` : ''})
                      </b>
                    </div>
                    <div className="vital-track">
                      <div
                        className="vital-fill hp"
                        style={{ width: `${st.progressPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
