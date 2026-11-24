import { useState } from 'react';
import {
  buildAllFactionStandings,
  buildQuestViews,
  canCraftRecipe,
  CONSUMABLES_DATA,
  evaluatePromotionEligibility,
  getAdjacentConnections,
  getAllTierTwoClasses,
  getClassById,
  getConsumableById,
  getConsumableMarketQuotes,
  getEquipmentById,
  getEquipmentSellPrice,
  getMaterialById,
  getMaterialMarketQuotes,
  getRegionById,
  getSkillById,
  MARKET_RULES_DATA,
  RECIPES_DATA,
  renderFacilityNpcGreeting,
  renderTemplateBySeed,
  type EquipmentData,
  type FacilityId,
  type RecipeCategory,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import MarketBoard from '../codex/MarketBoard.tsx';
import ArtSlot from '../components/ArtSlot.tsx';
import { ClassEmblemIcon } from '../components/Icons.tsx';

const FACILITY_TABS: readonly { readonly id: FacilityId; readonly label: string }[] = [
  { id: 'guild', label: '🏛️ 星环公会' },
  { id: 'blacksmith', label: '⚒️ 霍尔格铁匠铺' },
  { id: 'market', label: '⚖️ 金色天平商行' },
  { id: 'tavern', label: '🍺 断剑与麦酒酒馆' },
];

const FACILITY_BANNERS: Record<FacilityId, { readonly title: string; readonly subtitle: string }> = {
  guild: {
    title: '星环冒险者公会 · 灰棘分部',
    subtitle: '悬赏告示板与开拓委托账簿，野外击杀与采集自动登记进度，凭印记领赏。',
  },
  blacksmith: {
    title: '霍尔格铁匠铺 · 锻炉工坊',
    subtitle: '赤铁炉火日夜不熄，承接边境装备锻造、3:1 矿石熔炼与野外补给调配。',
  },
  market: {
    title: '金色天平商行 · 边境货栈',
    subtitle: '灰棘堡唯一官许商行，每日清晨依荒野生态与商路状况动态挂牌，固定五成收购。',
  },
  tavern: {
    title: '「断剑与麦酒」酒馆 · 炉火厅堂',
    subtitle: '暖烛与麦芽香交织的避风港，投宿休整可恢复状态并听取北境传闻。',
  },
};

const QUEST_STATUS_LABELS: Record<string, { readonly label: string; readonly cls: string }> = {
  LOCKED: { label: '未解锁', cls: '' },
  AVAILABLE: { label: '可接取', cls: 'accent' },
  ACTIVE: { label: '进行中', cls: 'warn' },
  READY: { label: '可提交', cls: 'safe' },
  COMPLETED: { label: '已完成', cls: 'gold' },
  EXPIRED: { label: '已过期', cls: 'danger' },
};

function formatEquipStats(eq: EquipmentData): string {
  const parts: string[] = [];
  if (eq.stats.atk) parts.push(`ATK +${eq.stats.atk}`);
  if (eq.stats.matk) parts.push(`MATK +${eq.stats.matk}`);
  if (eq.stats.def) parts.push(`DEF +${eq.stats.def}`);
  if (eq.stats.spd) parts.push(`SPD +${eq.stats.spd}`);
  if (eq.stats.maxHp) parts.push(`HP +${eq.stats.maxHp}`);
  if (eq.stats.etherRegenPerTurn) parts.push(`星素/回合 +${eq.stats.etherRegenPerTurn}`);
  return parts.join(' · ');
}

export default function TownPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const activeFacility = useGameStore((s) => s.activeFacility);
  const setActiveFacility = useGameStore((s) => s.setActiveFacility);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const craft = useGameStore((s) => s.craft);
  const buyMaterial = useGameStore((s) => s.buyMaterial);
  const buyConsumable = useGameStore((s) => s.buyConsumable);
  const sellMaterial = useGameStore((s) => s.sellMaterial);
  const sellConsumable = useGameStore((s) => s.sellConsumable);
  const sellEquipment = useGameStore((s) => s.sellEquipment);
  const restAtTavern = useGameStore((s) => s.restAtTavern);
  const listenGossip = useGameStore((s) => s.listenGossip);
  const promoteClass = useGameStore((s) => s.promoteClass);
  const engageRoadBlockade = useGameStore((s) => s.engageRoadBlockade);

  const [guildTab, setGuildTab] = useState<'QUESTS' | 'REPUTATION'>('QUESTS');
  const [craftTab, setCraftTab] = useState<RecipeCategory>('EQUIPMENT');
  const [marketTab, setMarketTab] = useState<'BUY' | 'SELL' | 'BOARD'>('BOARD');

  if (!gameState) return null;

  const { player, world, dailyBriefings } = gameState;
  const rawQuestViews = buildQuestViews(gameState);
  // 已解锁的紧急疏通委托自动置顶，方便制作人与玩家第一时间响应
  const questViews = [...rawQuestViews].sort((a, b) => {
    const aUrgent = a.category === 'ROAD_CLEARANCE' && a.status !== 'LOCKED' ? 1 : 0;
    const bUrgent = b.category === 'ROAD_CLEARANCE' && b.status !== 'LOCKED' ? 1 : 0;
    return bUrgent - aUrgent;
  });

  const factionStandings = buildAllFactionStandings(gameState);
  const tierTwoClasses = getAllTierTwoClasses();
  const promotionEvaluations = tierTwoClasses.map((cls) =>
    evaluatePromotionEligibility(gameState, cls.id),
  );
  const hasReadyPromotion = promotionEvaluations.some((ev) => ev.ok);
  const facilityGreeting = renderFacilityNpcGreeting(activeFacility, player.name, world.day);

  const materialQuotes = getMaterialMarketQuotes(gameState);
  const consumableQuotes = getConsumableMarketQuotes(gameState);

  const disruptedTownConnections = getAdjacentConnections(world.currentNodeId).filter(({ edge }) => {
    const status = world.edgeStatuses[edge.id] ?? edge.defaultStatus;
    return status === 'HAZARD' || status === 'BLOCKED';
  });
  const anyBlockedRoad = Object.values(world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazardRoad = Object.values(world.edgeStatuses).some((s) => s === 'HAZARD');

  const ownedMaterialEntries = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);
  const ownedConsumableEntries = Object.entries(player.inventory.consumables).filter(
    ([, qty]) => qty > 0,
  );
  const ownedEquipmentEntries = Object.entries(player.inventory.equipment).filter(([, qty]) => qty > 0);

  const hotQuote =
    [...materialQuotes].sort((a, b) => b.changeFromBasePct - a.changeFromBasePct)[0] ??
    materialQuotes[0];
  const hottestRegionName =
    disruptedTownConnections[0]
      ? getRegionById(disruptedTownConnections[0].edge.regionId).name
      : hotQuote?.originRegionName ?? '青苔林道';

  const renderedGossip =
    gameState.narrative.latestTavernGossip ??
    renderTemplateBySeed(
      'tavern_gossip',
      {
        regionName: hottestRegionName,
        hotMaterialName: hotQuote?.name ?? '精炼铁锭',
        hotMaterialPrice: hotQuote?.buyPrice ?? 75,
        playerName: player.name,
      },
      `tavern-preview-d${world.day}-${player.name}`,
    );

  return (
    <section className="panel">
      <div className="panel-title">
        <span>🏰 灰棘堡（安全枢纽）</span>
        <span
          className={`pill ${anyBlockedRoad ? 'danger' : anyHazardRoad ? 'warn' : 'safe'}`}
          style={{ fontSize: 11.5 }}
        >
          {anyBlockedRoad
            ? '⛔ 商路封锁 · 稀缺溢价生效'
            : anyHazardRoad
              ? '⚠️ 商路警戒 · 掠食者外溢'
              : '🌿 活体生态平稳 · 动态行市'}
        </span>
      </div>

      <div className="tab-strip">
        {FACILITY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${activeFacility === tab.id ? 'active' : ''}`}
            onClick={() => setActiveFacility(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 城镇设施抬头插画槽位 */}
      <ArtSlot
        variant="facility"
        artworkKey={activeFacility}
        alt={FACILITY_BANNERS[activeFacility].title}
        assetPathHint={`/assets/facilities/${activeFacility}.webp`}
        overlay={
          <>
            <div className="art-banner-title">{FACILITY_BANNERS[activeFacility].title}</div>
            <div className="art-banner-sub">{FACILITY_BANNERS[activeFacility].subtitle}</div>
          </>
        }
      />

      <div className="npc-greeting-strip">{facilityGreeting}</div>

      {/* === 1. 星环公会 === */}
      {activeFacility === 'guild' && (
        <div className="card-stack">
          <div className="tab-strip" style={{ marginBottom: 4 }}>
            <button
              type="button"
              className={`chip-btn ${guildTab === 'QUESTS' ? 'active' : ''}`}
              onClick={() => setGuildTab('QUESTS')}
            >
              📋 委托悬赏与简报（{questViews.length}）
            </button>
            <button
              type="button"
              className={`chip-btn ${guildTab === 'REPUTATION' ? 'active' : ''}`}
              onClick={() => setGuildTab('REPUTATION')}
            >
              🏅 声望阶梯与二转考核{hasReadyPromotion ? ' · ✨可晋升' : ''}
            </button>
          </div>

          {guildTab === 'QUESTS' && (
            <>
              <EcologyBriefingCard day={world.day} items={dailyBriefings} />

              {disruptedTownConnections.length > 0 && (
                <div className="item-card blockade-alert-card">
                  <div className="item-card-head">
                    <span className="item-card-title">⚔️ 城门商路受阻：可直接突入路障清剿</span>
                  </div>
                  <div className="item-card-desc">
                    当主干商路处于警戒（HAZARD）或封锁（BLOCKED）时，普通商队通行受阻，但冒险者可直接出城迎击盘踞道口的掠食者以完成疏通。
                  </div>
                  <div className="wilderness-actions" style={{ marginTop: 2 }}>
                    {disruptedTownConnections.map(({ edge, targetNode }) => {
                      const status = world.edgeStatuses[edge.id] ?? edge.defaultStatus;
                      const regName = getRegionById(edge.regionId).name;
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          className={`mini-btn ${status === 'BLOCKED' ? 'danger' : 'primary'}`}
                          onClick={() => engageRoadBlockade(edge.id)}
                        >
                          ⚔️ 突入清剿「{regName} · {targetNode.name}」道口（{status}）
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {questViews.map((q) => {
                const statusMeta = QUEST_STATUS_LABELS[q.status] ?? { label: q.status, cls: '' };
                const isUrgentEmergency = q.category === 'ROAD_CLEARANCE' && q.status !== 'LOCKED';
                return (
                  <div
                    key={q.questId}
                    className={`item-card quest-card ${isUrgentEmergency ? 'urgent-quest-card' : ''}`}
                  >
                    <div className="item-card-head">
                      <div>
                        {isUrgentEmergency && <span className="pill danger">🚨 紧急疏通</span>}{' '}
                        <span className="item-card-title">{q.name}</span>{' '}
                        <span className={`pill ${statusMeta.cls}`}>{statusMeta.label}</span>{' '}
                        {q.repeatable && <span className="pill">可重复</span>}
                        {q.completedCount > 0 && (
                          <span className="muted" style={{ fontSize: 11, marginLeft: 6 }}>
                            已完成 {q.completedCount} 次
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {q.canAccept && (
                          <button
                            type="button"
                            className="mini-btn primary"
                            onClick={() => acceptQuest(q.questId)}
                          >
                            {q.status === 'COMPLETED' ? '再次接取' : '接取委托'}
                          </button>
                        )}
                        {q.canComplete && (
                          <button
                            type="button"
                            className="mini-btn success"
                            onClick={() => completeQuest(q.questId)}
                          >
                            提交领奖
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="item-card-desc">
                      发布方：{q.factionName} · 目标区域：{q.regionName} — {q.description}
                    </div>

                    <div className="ingredient-list">
                      {q.objectives.map((obj, idx) => (
                        <span
                          key={`${q.questId}-obj-${idx}`}
                          className={`ing-chip ${obj.satisfied ? 'ok' : ''}`}
                        >
                          {obj.satisfied ? '✓ ' : ''}
                          {obj.label}：{obj.current}/{obj.required}
                        </span>
                      ))}
                    </div>

                    <div className="quest-bounty-row">
                      报酬：{q.rewards.copper} 铜币 · {q.rewards.exp} EXP · +{q.rewards.reputation}{' '}
                      {q.factionName}声望
                    </div>
                    {q.status === 'LOCKED' && (
                      <div className="muted" style={{ fontSize: 11 }}>
                        触发条件：关联商路因生态失衡进入警戒（HAZARD）或封锁（BLOCKED）时，星环公会次日清晨自动挂牌解锁。
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {guildTab === 'REPUTATION' && (
            <>
              {/* 二转考核大厅 */}
              {promotionEvaluations.map((ev) => {
                const target = ev.targetClass;
                const parentName = target.parentClassId
                  ? getClassById(target.parentClassId).name
                  : '基础职业';
                const newSkillIds = target.skillIds.filter(
                  (id) =>
                    !target.parentClassId ||
                    !getClassById(target.parentClassId).skillIds.includes(id),
                );
                const bonus = target.promotionBonus;
                return (
                  <div key={target.id} className="item-card promotion-card">
                    <div className="stat-card-top">
                      <ArtSlot
                        variant="portrait"
                        className="combat-avatar"
                        artworkKey={target.id}
                        alt={target.name}
                        assetPathHint={`/assets/portraits/${target.id}.webp`}
                      />
                      <div className="stat-card-top-body">
                        <div className="item-card-head">
                          <span className="item-card-title class-title-inline">
                            <span className="class-emblem-wrap">
                              <ClassEmblemIcon classId={target.id} size={15} />
                            </span>
                            <span>
                              二转考核：{parentName} → {target.name}
                            </span>
                          </span>
                          {ev.alreadyPromoted ? (
                            <span className="pill safe">
                              ✓ 已完成晋升
                              {player.promotedOnDay ? `（第 ${player.promotedOnDay} 日）` : ''}
                            </span>
                          ) : ev.ok ? (
                            <button
                              type="button"
                              className="mini-btn success"
                              onClick={() => promoteClass(target.id)}
                            >
                              ⚔️ 通过考核，立即二转晋升！
                            </button>
                          ) : (
                            <span className="pill warn">考核未达标</span>
                          )}
                        </div>
                        <div className="class-card-role">{target.role}</div>
                      </div>
                    </div>

                    <div className="item-card-desc">{target.description}</div>

                    {bonus && (
                      <div className="ingredient-list">
                        <span className="ing-chip ok">
                          晋升属性跃迁：HP +{bonus.maxHp} · 星素 +{bonus.maxEther} · ATK +
                          {bonus.atk} · DEF +{bonus.def} · SPD +{bonus.spd}
                        </span>
                      </div>
                    )}

                    <div className="perk-list">
                      {target.passives.map((p) => (
                        <div key={p.id} className="perk-row unlocked">
                          <strong>🛡️ 二转被动「{p.name}」</strong>：{p.description}
                        </div>
                      ))}
                      {newSkillIds.map((skId) => {
                        const sk = getSkillById(skId);
                        return (
                          <div key={sk.id} className="perk-row unlocked">
                            <strong>⚔️ 二转专属技「{sk.name}」</strong>（耗 {sk.etherCost} 星素）：
                            {sk.description}
                          </div>
                        );
                      })}
                    </div>

                    <div className="promotion-check-list">
                      {ev.checks.map((chk) => (
                        <div
                          key={chk.key}
                          className={`promotion-check-row ${chk.satisfied ? 'ok' : ''}`}
                        >
                          <span>
                            {chk.satisfied ? '✓ ' : '○ '}
                            {chk.label}
                          </span>
                          <strong>{chk.currentLabel}</strong>
                        </div>
                      ))}
                    </div>

                    {!ev.ok && !ev.alreadyPromoted && ev.reason && (
                      <div className="muted" style={{ fontSize: 11 }}>
                        {ev.reason}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 四大势力声望阶梯与权益 */}
              {factionStandings.map((standing) => (
                <div key={standing.factionId} className="item-card faction-card">
                  <div className="item-card-head">
                    <div>
                      <span className="item-card-title">{standing.name}</span>{' '}
                      <span className="pill gold">{standing.currentRank.label}</span>{' '}
                      {standing.currentRank.title && (
                        <span className="pill accent">称号：{standing.currentRank.title}</span>
                      )}
                    </div>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {standing.nextRank
                        ? `${standing.points} / ${standing.nextRank.minPoints}（距「${standing.nextRank.label}」差 ${standing.pointsToNextRank}）`
                        : `${standing.points} 点（已达最高阶位）`}
                    </span>
                  </div>

                  <div className="item-card-desc">{standing.description}</div>

                  <div className="faction-progress-track" style={{ height: 7 }}>
                    <div
                      className={`faction-progress-fill ${standing.isMaxRank ? 'max' : ''}`}
                      style={{ width: `${standing.progressPct}%` }}
                    />
                  </div>

                  <div className="perk-list">
                    {standing.perks.map((perk) => (
                      <div
                        key={perk.id}
                        className={`perk-row ${perk.unlocked ? 'unlocked' : ''}`}
                      >
                        <strong>
                          {perk.unlocked ? '✓ [已解锁] ' : `🔒 [${perk.requiredRankLabel}解锁] `}
                          {perk.label}
                        </strong>
                        ：<span>{perk.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* === 2. 霍尔格铁匠铺 === */}
      {activeFacility === 'blacksmith' && (
        <div className="card-stack">
          <div className="tab-strip" style={{ marginBottom: 4 }}>
            <button
              type="button"
              className={`chip-btn ${craftTab === 'EQUIPMENT' ? 'active' : ''}`}
              onClick={() => setCraftTab('EQUIPMENT')}
            >
              ⚔️ 装备锻造（6 件）
            </button>
            <button
              type="button"
              className={`chip-btn ${craftTab === 'SMELTING' ? 'active' : ''}`}
              onClick={() => setCraftTab('SMELTING')}
            >
              🔥 矿石熔炼（3:1）
            </button>
            <button
              type="button"
              className={`chip-btn ${craftTab === 'CONSUMABLE' ? 'active' : ''}`}
              onClick={() => setCraftTab('CONSUMABLE')}
            >
              🧪 消耗品合成
            </button>
          </div>

          {RECIPES_DATA.filter((r) => r.category === craftTab).map((recipe) => {
            const check = canCraftRecipe(gameState, recipe.id);
            const hasEnoughCopper = player.copper >= recipe.craftFee;
            return (
              <div key={recipe.id} className="item-card">
                <div className="item-card-head">
                  <div>
                    <span className="item-card-title">{recipe.name}</span>{' '}
                    <span className="pill gold">手工费 {recipe.craftFee} 铜</span>
                  </div>
                  <button
                    type="button"
                    className={`mini-btn ${check.ok ? 'primary' : ''}`}
                    disabled={!check.ok}
                    title={check.ok ? '点击立即打造' : check.reason}
                    onClick={() => craft(recipe.id)}
                  >
                    {recipe.category === 'SMELTING'
                      ? '立即熔炼'
                      : recipe.category === 'CONSUMABLE'
                        ? '立即合成'
                        : '立即锻造'}
                  </button>
                </div>

                {recipe.output.kind === 'EQUIPMENT' && (
                  <div className="item-card-desc">
                    <strong>{formatEquipStats(recipe.output)}</strong> · {recipe.output.affix.description}
                  </div>
                )}
                {recipe.output.kind === 'MATERIAL' && (
                  <div className="item-card-desc">
                    产出：{getMaterialById(recipe.output.materialId).name} ×{recipe.output.qty}
                  </div>
                )}
                {recipe.output.kind === 'CONSUMABLE' && (
                  <div className="item-card-desc">
                    产出：{getConsumableById(recipe.output.consumableId).description}
                  </div>
                )}

                <div className="ingredient-list">
                  {recipe.ingredients.map((ing) => {
                    const mat = getMaterialById(ing.materialId);
                    const owned = player.inventory.materials[ing.materialId] ?? 0;
                    const ok = owned >= ing.qty;
                    return (
                      <span key={ing.materialId} className={`ing-chip ${ok ? 'ok' : 'lack'}`}>
                        {mat.name} {owned}/{ing.qty}
                      </span>
                    );
                  })}
                  <span className={`ing-chip ${hasEnoughCopper ? 'ok' : 'lack'}`}>
                    铜币 {player.copper}/{recipe.craftFee}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* === 3. 金色天平商行 === */}
      {activeFacility === 'market' && (
        <div className="card-stack">
          <div className="tab-strip" style={{ marginBottom: 4 }}>
            <button
              type="button"
              className={`chip-btn ${marketTab === 'BOARD' ? 'active' : ''}`}
              onClick={() => setMarketTab('BOARD')}
            >
              📊 行市看板（14 种动态材料）
            </button>
            <button
              type="button"
              className={`chip-btn ${marketTab === 'BUY' ? 'active' : ''}`}
              onClick={() => setMarketTab('BUY')}
            >
              🛒 购买补给与限量材
            </button>
            <button
              type="button"
              className={`chip-btn ${marketTab === 'SELL' ? 'active' : ''}`}
              onClick={() => setMarketTab('SELL')}
            >
              💰 出售背包物资（50% 收购）
            </button>
          </div>

          {marketTab === 'BUY' && (
            <>
              <div className="muted" style={{ fontSize: 12 }}>
                每日清晨按动态市价挂牌并刷新限量库存；若产地商路封锁（BLOCKED），对应特产停补库存并触发稀缺修正。
              </div>
              {materialQuotes
                .filter((q) => q.shopBuyable)
                .map((q) => {
                  const canAfford = player.copper >= q.buyPrice && (q.remainingStock ?? 0) >= 1;
                  return (
                    <div key={q.materialId} className="item-card">
                      <div className="item-card-head">
                        <div>
                          <span className="item-card-title">{q.name}</span>{' '}
                          <span className="pill">{q.rarityLabel}</span>{' '}
                          <span className="pill gold">{q.buyPrice} 铜/件</span>{' '}
                          {q.changeFromBasePct !== 0 && (
                            <span
                              className={`pill ${q.changeFromBasePct > 0 ? 'warn' : 'safe'}`}
                            >
                              较基准 {q.changeFromBasePct > 0 ? `+${q.changeFromBasePct}%` : `${q.changeFromBasePct}%`}
                            </span>
                          )}
                          {q.stockHaltedByBlockade && (
                            <span className="pill danger">⛔ 封路停补断货</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="muted" style={{ fontSize: 12 }}>
                            {q.stockHaltedByBlockade
                              ? '今日停补 (0)'
                              : `今日余货 ${q.remainingStock}/${q.dailyLimit}`}
                          </span>
                          <button
                            type="button"
                            className="mini-btn primary"
                            disabled={!canAfford}
                            onClick={() => buyMaterial(q.materialId, 1)}
                          >
                            买 1 件
                          </button>
                        </div>
                      </div>
                      <div className="item-card-desc">{getMaterialById(q.materialId).description}</div>
                    </div>
                  );
                })}

              {consumableQuotes
                .filter((q) => q.shopBuyable)
                .map((q) => {
                  const cons = CONSUMABLES_DATA.find((c) => c.id === q.consumableId)!;
                  const canAfford = player.copper >= q.buyPrice && (q.remainingStock ?? 0) >= 1;
                  return (
                    <div key={q.consumableId} className="item-card">
                      <div className="item-card-head">
                        <div>
                          <span className="item-card-title">🧪 {q.name}</span>{' '}
                          <span className="pill gold">{q.buyPrice} 铜/份</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="muted" style={{ fontSize: 12 }}>
                            今日余货 {q.remainingStock}/{q.dailyLimit}
                          </span>
                          <button
                            type="button"
                            className="mini-btn primary"
                            disabled={!canAfford}
                            onClick={() => buyConsumable(q.consumableId, 1)}
                          >
                            买 1 份
                          </button>
                        </div>
                      </div>
                      <div className="item-card-desc">{cons.description}</div>
                    </div>
                  );
                })}
            </>
          )}

          {marketTab === 'SELL' && (
            <>
              <div className="muted" style={{ fontSize: 12 }}>
                商行按市价 {Math.round(MARKET_RULES_DATA.shopSellRatio * 100)}% 收购材料、消耗品与未穿戴装备。
              </div>

              {ownedMaterialEntries.length === 0 &&
              ownedConsumableEntries.length === 0 &&
              ownedEquipmentEntries.length === 0 ? (
                <div className="item-card">
                  <span className="muted">背包中暂无可出售物资，先出城狩猎或采集吧！</span>
                </div>
              ) : (
                <>
                  {ownedMaterialEntries.map(([matId, qty]) => {
                    const quote = materialQuotes.find((q) => q.materialId === matId);
                    if (!quote) return null;
                    return (
                      <div key={matId} className="item-card">
                        <div className="item-card-head">
                          <span>
                            <strong>{quote.name}</strong> ×{qty}{' '}
                            <span className="muted">（收购价 {quote.sellPrice} 铜/件）</span>
                          </span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => sellMaterial(matId, 1)}
                            >
                              卖 1 (+{quote.sellPrice}铜)
                            </button>
                            {qty > 1 && (
                              <button
                                type="button"
                                className="mini-btn primary"
                                onClick={() => sellMaterial(matId, qty)}
                              >
                                全卖 (+{quote.sellPrice * qty}铜)
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {ownedConsumableEntries.map(([consId, qty]) => {
                    const quote = consumableQuotes.find((q) => q.consumableId === consId);
                    if (!quote) return null;
                    return (
                      <div key={consId} className="item-card">
                        <div className="item-card-head">
                          <span>
                            🧪 <strong>{quote.name}</strong> ×{qty}{' '}
                            <span className="muted">（收购价 {quote.sellPrice} 铜/份）</span>
                          </span>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => sellConsumable(consId, 1)}
                          >
                            卖 1 (+{quote.sellPrice}铜)
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {ownedEquipmentEntries.map(([eqId, qty]) => {
                    const eq = getEquipmentById(eqId);
                    const sellPrice = getEquipmentSellPrice(eqId);
                    return (
                      <div key={eqId} className="item-card">
                        <div className="item-card-head">
                          <span>
                            ⚔️ <strong>{eq.name}</strong> ×{qty}{' '}
                            <span className="muted">（回收价 {sellPrice} 铜/件）</span>
                          </span>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => sellEquipment(eqId, 1)}
                          >
                            卖 1 (+{sellPrice}铜)
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}

          {marketTab === 'BOARD' && (
            <MarketBoard
              day={world.day}
              quotes={materialQuotes}
              ownedMaterials={player.inventory.materials}
            />
          )}
        </div>
      )}

      {/* === 4. 「断剑与麦酒」酒馆 === */}
      {activeFacility === 'tavern' && (
        <div className="card-stack">
          <div className="item-card">
            <div className="item-card-head">
              <div>
                <span className="item-card-title">🛏️ 客房休整至次日清晨</span>{' '}
                <span className="pill gold">费用 {MARKET_RULES_DATA.tavernRestCopperCost} 铜</span>
              </div>
              <button
                type="button"
                className="mini-btn success"
                disabled={player.copper < MARKET_RULES_DATA.tavernRestCopperCost}
                onClick={restAtTavern}
              >
                休整过夜（进入第 {world.day + 1} 日 08:00）
              </button>
            </div>
            <div className="item-card-desc">
              回满全部生命值与星素，触发跨日推进（生态演进 → 道路更新 → 动态物价与补货 → 生态简报与紧急委托）。
            </div>
          </div>

          <EcologyBriefingCard day={world.day} items={dailyBriefings} compact />

          <div className="item-card">
            <div className="item-card-head">
              <span className="item-card-title">🍺 吧台闲聊与北境传闻（M5 本地模板引擎）</span>
              <button
                type="button"
                className="mini-btn primary"
                onClick={listenGossip}
              >
                向老板巴恩打听传闻
              </button>
            </div>
            <div className="tavern-quote">{renderedGossip}</div>
          </div>
        </div>
      )}
    </section>
  );
}
