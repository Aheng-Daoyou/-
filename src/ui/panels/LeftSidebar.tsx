import {
  buildAllFactionStandings,
  computePlayerStats,
  findShortestPath,
  getAdjacentConnections,
  getClassById,
  getEquipmentById,
  getEquippedIdList,
  getNextLevelExpRequired,
  getNodeById,
  getRegionPrimaryTradeEdgeId,
  NODES_DATA,
  REGIONS_DATA,
  STARTING_NODE_ID,
  type EdgeStatus,
  type EquipmentSlot,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import ArtSlot from '../components/ArtSlot.tsx';
import { ClassEmblemIcon } from '../components/Icons.tsx';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

const NODE_TYPE_LABELS = {
  TOWN: '城镇',
  TRAIL: '林道',
  GATHER: '采集',
  LAIR: '巢穴',
} as const;

export default function LeftSidebar() {
  const gameState = useGameStore((s) => s.gameState);
  const travel = useGameStore((s) => s.travel);
  const returnToTown = useGameStore((s) => s.returnToTown);
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);
  const unequip = useGameStore((s) => s.unequip);

  if (!gameState) return null;

  const { player, world, activeCombat } = gameState;
  const cls = getClassById(player.classId);
  const equippedIds = getEquippedIdList(player.equipped);
  const stats = computePlayerStats(player.classId, player.level, equippedIds);
  const nextLevelExp = getNextLevelExpRequired(player.classId, player.level);

  const hpPct = Math.round((player.hp / Math.max(1, stats.maxHp)) * 100);
  const etherPct = Math.round((player.ether / Math.max(1, stats.maxEther)) * 100);
  const expPct = nextLevelExp ? Math.min(100, Math.round((player.exp / nextLevelExp) * 100)) : 100;

  const isInTown = world.currentNodeId === STARTING_NODE_ID;
  const adjacentConnections = getAdjacentConnections(world.currentNodeId);
  const adjacentByTargetId = new Map(adjacentConnections.map((c) => [c.targetNode.id, c]));
  const returnToTownPlan = !isInTown
    ? findShortestPath(world.currentNodeId, STARTING_NODE_ID, world.edgeStatuses)
    : null;

  const anyBlockedRoad = Object.values(world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazardRoad = Object.values(world.edgeStatuses).some((s) => s === 'HAZARD');
  const factionStandings = buildAllFactionStandings(gameState);
  const visibleStandings = factionStandings.filter(
    (f) => f.factionId === 'faction_astral_ring' || f.factionId === 'faction_anvil_hearth' || f.points > 0,
  );

  return (
    <aside className="left-column">
      {/* 角色状态摘要 */}
      <section className="panel sidebar-panel">
        <div className="hero-header">
          <ArtSlot
            variant="portrait"
            artworkKey={player.classId}
            alt={cls.name}
            assetPathHint={`/assets/portraits/${player.classId}.webp`}
          />
          <div className="hero-header-info">
            <div className="hero-header-row">
              <span className="hero-name" title={player.name}>
                {player.name}
              </span>
              <span className={`pill ${cls.tier === 2 ? 'gold' : 'accent'}`}>
                <ClassEmblemIcon classId={cls.id} size={12} />
                {cls.name} Lv.{player.level}
              </span>
            </div>
            <div className="hero-header-row" style={{ fontSize: 11.5 }}>
              <span className="muted">
                {stats.passives.length > 0
                  ? `被动：${stats.passives.map((p) => p.name).join(' / ')}`
                  : '行囊铜币'}
              </span>
              <strong className="text-gold">{player.copper} 铜</strong>
            </div>
          </div>
        </div>

        <div className="sidebar-bars">
          <div className="bar-row">
            <div className="bar-label">
              <span>生命 HP</span>
              <span>
                {player.hp} / {stats.maxHp}
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill hp" style={{ width: `${hpPct}%` }} />
            </div>
          </div>

          <div className="bar-row">
            <div className="bar-label">
              <span>星素 Ether</span>
              <span>
                {player.ether} / {stats.maxEther}
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill ether" style={{ width: `${etherPct}%` }} />
            </div>
          </div>

          <div className="bar-row">
            <div className="bar-label">
              <span>经验 EXP</span>
              <span>{nextLevelExp ? `${player.exp} / ${nextLevelExp}` : `${player.exp} (满级)`}</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill exp" style={{ width: `${expPct}%` }} />
            </div>
          </div>
        </div>

        <div className="stat-grid-compact">
          <div className="stat-box">
            <span className="muted">ATK / MATK</span>
            <strong>
              {stats.atk} / {stats.matk}
            </strong>
          </div>
          <div className="stat-box">
            <span className="muted">DEF / SPD</span>
            <strong>
              {stats.def} / {stats.spd}
            </strong>
          </div>
          <div className="stat-box">
            <span className="muted">星素/回合</span>
            <strong className="text-ether">+{stats.etherRegenPerTurn}</strong>
          </div>
          <div className="stat-box">
            <span className="muted">当前所在</span>
            <strong>{getNodeById(world.currentNodeId).name}</strong>
          </div>
        </div>

        {/* 当前装备摘要 */}
        <div className="equip-slot-list">
          {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
            const equipId = player.equipped[slot];
            const eq = equipId ? getEquipmentById(equipId) : null;
            return (
              <div key={slot} className="equip-slot-row">
                <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span className="muted">{SLOT_LABELS[slot]}：</span>
                  {eq ? (
                    <strong title={eq.affix.description}>{eq.name}</strong>
                  ) : (
                    <span className="muted">空</span>
                  )}
                </div>
                {eq && (
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={Boolean(activeCombat)}
                    onClick={() => unequip(slot)}
                  >
                    卸下
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* 声望阶梯速览 */}
        <div className="reputation-compact">
          {visibleStandings.map((standing) => (
            <div
              key={standing.factionId}
              className="reputation-item-compact"
              title={
                standing.nextRank
                  ? `距「${standing.nextRank.label}」还需 ${standing.pointsToNextRank} 点声望`
                  : '已达当前版本最高声望阶位'
              }
            >
              <div className="reputation-row">
                <span>
                  {standing.name}
                  {standing.currentRank.title ? ` · ${standing.currentRank.title}` : ''}
                </span>
                <strong>
                  {standing.currentRank.label}（{standing.points}
                  {standing.nextRank ? `/${standing.nextRank.minPoints}` : ''}）
                </strong>
              </div>
              <div className="faction-progress-track">
                <div
                  className={`faction-progress-fill ${standing.isMaxRank ? 'max' : ''}`}
                  style={{ width: `${standing.progressPct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 节点导航树（实时展示 HAZARD 余烬橙警告 / BLOCKED 暗绯红封锁状态徽章） */}
      <section className="panel sidebar-panel">
        <div className="panel-title">
          <span>🗺️ 区域与节点导航</span>
          <span className={`pill ${anyBlockedRoad ? 'danger' : anyHazardRoad ? 'warn' : 'safe'}`}>
            {anyBlockedRoad ? '⛔ 商路封锁' : anyHazardRoad ? '⚠️ 商路警戒' : '道路畅通'}
          </span>
        </div>

        {REGIONS_DATA.map((region) => {
          const regionNodes = NODES_DATA.filter((n) => n.regionId === region.id);
          const regionEco = gameState.ecology[region.id];
          const bountifulDays = regionEco?.bountifulDaysLeft ?? 0;
          const primaryEdgeId = region.isWilderness ? getRegionPrimaryTradeEdgeId(region.id) : null;
          const regionRoadStatus: EdgeStatus = primaryEdgeId
            ? (world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
            : 'OPEN';

          return (
            <div key={region.id} className="nav-region">
              <div className="nav-region-title">
                <span>{region.name}</span>
                {region.isWilderness ? (
                  regionRoadStatus === 'BLOCKED' ? (
                    <span className="road-badge blocked">⛔ 封锁 BLOCKED</span>
                  ) : regionRoadStatus === 'HAZARD' ? (
                    <span className="road-badge hazard">⚠️ 警戒 HAZARD</span>
                  ) : bountifulDays > 0 ? (
                    <span className="pill safe" style={{ fontSize: 10, padding: '1px 6px' }}>
                      🌿 丰饶余 {bountifulDays} 日
                    </span>
                  ) : (
                    <span className="nav-region-sub">野外生态区 · 畅通</span>
                  )
                ) : (
                  <span className="nav-region-sub">安全枢纽</span>
                )}
              </div>
              <div className="nav-node-list">
                {regionNodes.map((node) => {
                  const isCurrent = world.currentNodeId === node.id;
                  const conn = adjacentByTargetId.get(node.id);
                  const connStatus: EdgeStatus | null = conn
                    ? (world.edgeStatuses[conn.edge.id] ?? conn.edge.defaultStatus)
                    : null;
                  const canQuickReturn =
                    !isCurrent &&
                    !conn &&
                    node.id === STARTING_NODE_ID &&
                    returnToTownPlan !== null &&
                    returnToTownPlan.steps > 1;
                  const returnViaNames = canQuickReturn
                    ? returnToTownPlan.nodeIds.slice(1, -1).map((id) => getNodeById(id).name).join(' → ')
                    : '';

                  return (
                    <div
                      key={node.id}
                      className={`nav-node-row ${isCurrent ? 'current' : ''} ${
                        connStatus === 'BLOCKED'
                          ? 'road-blocked'
                          : connStatus === 'HAZARD'
                            ? 'road-hazard'
                            : ''
                      }`}
                    >
                      <div className="nav-node-meta">
                        <span>
                          <strong>{node.name}</strong>{' '}
                          <span className="muted" style={{ fontSize: 11 }}>
                            [{NODE_TYPE_LABELS[node.type]}]
                          </span>
                        </span>
                        <span className="nav-node-sub">
                          {node.dangerLevel > 0 ? `危险度 ${node.dangerLevel}` : '4 设施 · 安全区'}
                          {node.gatherSources.length > 0 ? ' · 可采集' : ''}
                        </span>
                      </div>
                      {isCurrent ? (
                        <span className="pill accent">当前</span>
                      ) : conn && connStatus === 'BLOCKED' ? (
                        <button
                          type="button"
                          className="mini-btn danger"
                          disabled={Boolean(activeCombat)}
                          title="该商路已被封锁（BLOCKED），点击发起突入清剿"
                          onClick={() => engageRoadBlockade(conn.edge.id)}
                        >
                          ⛔ 突入清剿
                        </button>
                      ) : conn ? (
                        <button
                          type="button"
                          className={`mini-btn ${connStatus === 'HAZARD' ? 'warn-btn' : 'primary'}`}
                          disabled={Boolean(activeCombat)}
                          title={
                            connStatus === 'HAZARD'
                              ? '警戒路段（HAZARD）：遇敌率翻倍，通行途中可能遭掠食者伏击'
                              : undefined
                          }
                          onClick={() => travel(node.id)}
                        >
                          {connStatus === 'HAZARD' ? '⚠️ ' : ''}前往 ({conn.edge.travelHours}h)
                        </button>
                      ) : canQuickReturn ? (
                        <button
                          type="button"
                          className="mini-btn primary"
                          disabled={Boolean(activeCombat)}
                          onClick={returnToTown}
                          title={`沿路返回灰棘堡（经由：${returnViaNames}）`}
                        >
                          返城 ({returnToTownPlan.totalHours}h)
                        </button>
                      ) : (
                        <span className="muted" style={{ fontSize: 11 }}>
                          {node.id === STARTING_NODE_ID && !isInTown ? '归途封锁' : '未直连'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    </aside>
  );
}
