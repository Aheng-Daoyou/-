import {
  computePlayerStats,
  FACTIONS_DATA,
  getAdjacentConnections,
  getClassById,
  getEquipmentById,
  getEquippedIdList,
  getFactionRank,
  getNextLevelExpRequired,
  NODES_DATA,
  REGIONS_DATA,
  type EquipmentSlot,
  type FacilityId,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';

const FACILITY_ITEMS: readonly { readonly id: FacilityId; readonly icon: string; readonly label: string }[] = [
  { id: 'guild', icon: '🏛️', label: '星环公会' },
  { id: 'blacksmith', icon: '⚒️', label: '霍尔格铁匠铺' },
  { id: 'market', icon: '⚖️', label: '金色天平商行' },
  { id: 'tavern', icon: '🍺', label: '断剑与麦酒' },
];

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

const NODE_TYPE_LABELS = {
  TOWN: '城镇',
  TRAIL: '林道',
  GATHER: '采集点',
  LAIR: '巢穴',
} as const;

export default function LeftSidebar() {
  const gameState = useGameStore((s) => s.gameState);
  const activeFacility = useGameStore((s) => s.activeFacility);
  const setActiveFacility = useGameStore((s) => s.setActiveFacility);
  const travel = useGameStore((s) => s.travel);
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

  const isInTown = world.currentNodeId === 'town_greythorn';
  const adjacentConnections = getAdjacentConnections(world.currentNodeId);
  const adjacentByTargetId = new Map(adjacentConnections.map((c) => [c.targetNode.id, c]));

  return (
    <aside className="left-column">
      {/* 角色状态摘要 */}
      <section className="panel">
        <div className="panel-title">
          <span>🛡️ {player.name}</span>
          <span className="pill accent">
            {cls.name} Lv.{player.level}
          </span>
        </div>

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

        <div className="bar-row" style={{ marginTop: 6 }}>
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

        <div className="bar-row" style={{ marginTop: 6 }}>
          <div className="bar-label">
            <span>经验 EXP</span>
            <span>{nextLevelExp ? `${player.exp} / ${nextLevelExp}` : `${player.exp} (已满级)`}</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill exp" style={{ width: `${expPct}%` }} />
          </div>
        </div>

        <div className="stat-grid-compact">
          <div className="stat-box">
            <span className="muted">持有铜币</span>
            <strong style={{ color: '#f6c96b' }}>{player.copper} 铜</strong>
          </div>
          <div className="stat-box">
            <span className="muted">星素/回合</span>
            <strong>+{stats.etherRegenPerTurn}</strong>
          </div>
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
        </div>

        {/* 当前装备摘要 */}
        <div className="equip-slot-list">
          {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
            const equipId = player.equipped[slot];
            const eq = equipId ? getEquipmentById(equipId) : null;
            return (
              <div key={slot} className="equip-slot-row">
                <div style={{ minWidth: 0 }}>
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

        {/* 声望速览 */}
        <div style={{ marginTop: 10, fontSize: 11 }} className="muted">
          <div style={{ fontWeight: 700, marginBottom: 4 }}>势力声望</div>
          {FACTIONS_DATA.slice(0, 2).map((faction) => {
            const pts = gameState.reputation[faction.id] ?? 0;
            const rank = getFactionRank(faction.id, pts);
            return (
              <div
                key={faction.id}
                style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}
              >
                <span>{faction.name}</span>
                <span>
                  {rank.label}（{pts}）
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 灰棘堡 4 设施入口 */}
      <section className="panel">
        <div className="panel-title">
          <span>🏰 灰棘堡设施</span>
          {!isInTown && <span className="muted" style={{ fontSize: 11 }}>需回城使用</span>}
        </div>
        <div className="facility-grid">
          {FACILITY_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!isInTown || Boolean(activeCombat)}
              className={`facility-shortcut ${isInTown && activeFacility === item.id ? 'active' : ''}`}
              onClick={() => setActiveFacility(item.id)}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* 节点导航树 */}
      <section className="panel">
        <div className="panel-title">
          <span>🗺️ 区域与节点导航</span>
          <span className="pill safe">道路畅通</span>
        </div>

        {REGIONS_DATA.map((region) => {
          const regionNodes = NODES_DATA.filter((n) => n.regionId === region.id);
          return (
            <div key={region.id} className="nav-region">
              <div className="nav-region-title">
                <span>{region.name}</span>
                <span>{region.isWilderness ? '野外生态区' : '安全枢纽'}</span>
              </div>
              <div className="nav-node-list">
                {regionNodes.map((node) => {
                  const isCurrent = world.currentNodeId === node.id;
                  const conn = adjacentByTargetId.get(node.id);
                  return (
                    <div
                      key={node.id}
                      className={`nav-node-row ${isCurrent ? 'current' : ''}`}
                    >
                      <div className="nav-node-meta">
                        <span>
                          <strong>{node.name}</strong>{' '}
                          <span className="muted">[{NODE_TYPE_LABELS[node.type]}]</span>
                        </span>
                        <span className="muted" style={{ fontSize: 11 }}>
                          {node.dangerLevel > 0 ? `危险度 ${node.dangerLevel}` : '安全区'}
                          {node.gatherSources.length > 0 ? ' · 可采集' : ''}
                        </span>
                      </div>
                      {isCurrent ? (
                        <span className="pill accent">当前</span>
                      ) : conn ? (
                        <button
                          type="button"
                          className="mini-btn primary"
                          disabled={Boolean(activeCombat)}
                          onClick={() => travel(node.id)}
                        >
                          前往 ({conn.edge.travelHours}h)
                        </button>
                      ) : (
                        <span className="muted" style={{ fontSize: 11 }}>
                          未直连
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
