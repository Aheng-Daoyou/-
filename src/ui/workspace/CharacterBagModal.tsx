import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildAllFactionStandings,
  buildAllMonsterCodexEntries,
  computeEquipmentInstanceStats,
  computePlayerStats,
  CONSUMABLES_DATA,
  formatInstanceDisplayName,
  getClassById,
  getEquipmentById,
  getEquippedInstanceForSlot,
  getEquippedInstanceList,
  getMaterialById,
  getMaterialMarketQuotes,
  getMaterialReverseInfo,
  getNextLevelExpRequired,
  getNodeById,
  getPlayerMaterialTradePrices,
  getRarityConfig,
  getRarityRank,
  getSkillById,
  isEquipmentAllowedForClass,
  scoreEquipmentInstance,
  type ConsumableData,
  type EquipmentInstance,
  type EquipmentSlot,
  type SkillTag,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { AstralOrbitRig, MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { CloseIcon } from '../components/Icons.tsx';

export type CharacterBagTab = 'status' | 'bag' | 'skills';

export interface CharacterBagModalProps {
  readonly initialTab?: CharacterBagTab;
  readonly onClose: () => void;
  readonly onOpenAscension?: () => void;
}

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  WEAPON: '主手武器',
  ARMOR: '胸甲护具',
  ACCESSORY: '星素饰品',
};

const TAG_NAMES: Record<SkillTag, string> = {
  ARMOR_BREAK: '破甲',
  CHANT: '咏唱',
  ENCHANT: '附魔',
  COUNTER: '反击',
  CONSTRUCT: '构装',
  DOMAIN: '领域',
};

const RARITY_CLASS: Record<string, string> = {
  COMMON: 'r-common',
  UNCOMMON: 'r-uncommon',
  RARE: 'r-rare',
  RELIC: 'r-relic',
};

const SOURCE_LABELS: Record<EquipmentInstance['source'], string> = {
  STARTER: '公会初始',
  CRAFT: '铁匠锻造',
  DROP: '魔物战利品',
  SHOP: '商行精选',
  MYSTERY_BOX: '尘封铁箱',
  CHEST: '荒野宝箱',
  FACTION: '势力军需',
  MIGRATED: '旧档继承',
};

type BagFilter = 'all' | 'gear' | 'materials' | 'consumables';

type SelectedItem =
  | { kind: 'equipment'; instanceId: string; equippedSlot?: EquipmentSlot }
  | { kind: 'material'; id: string }
  | { kind: 'consumable'; id: string };

function summarizeInstanceStats(inst: EquipmentInstance): string {
  const s = computeEquipmentInstanceStats(inst);
  const parts: string[] = [];
  if (s.maxHp) parts.push(`生命+${s.maxHp}`);
  if (s.maxEther) parts.push(`星素+${s.maxEther}`);
  if (s.atk) parts.push(`物攻+${s.atk}`);
  if (s.matk) parts.push(`魔攻+${s.matk}`);
  if (s.def) parts.push(`防御+${s.def}`);
  if (s.spd) parts.push(`先攻+${s.spd}`);
  if (s.etherRegenPerTurn) parts.push(`回蓝+${s.etherRegenPerTurn}`);
  return parts.join(' · ') || '基础属性';
}

/**
 * 全屏无框「角色与行囊」（Character Dossier & Detailed Inventory）
 * 与「星阶转职殿」保持一致的暗金星轨画廊美学，彻底取代简陋白框行囊。
 */
export default function CharacterBagModal({
  initialTab = 'status',
  onClose,
  onOpenAscension,
}: CharacterBagModalProps) {
  const gameState = useGameStore((s) => s.gameState);
  const useConsumable = useGameStore((s) => s.useConsumable);
  const equip = useGameStore((s) => s.equip);
  const unequip = useGameStore((s) => s.unequip);
  const toggleEquipmentLock = useGameStore((s) => s.toggleEquipmentLock);
  const salvageEquipment = useGameStore((s) => s.salvageEquipment);
  const batchSalvageEquipment = useGameStore((s) => s.batchSalvageEquipment);

  const [activeTab, setActiveTab] = useState<CharacterBagTab>(initialTab);
  const [bagFilter, setBagFilter] = useState<BagFilter>('all');
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const marketQuoteMap = useMemo(() => {
    if (!gameState) return new Map<string, ReturnType<typeof getMaterialMarketQuotes>[number]>();
    return new Map(getMaterialMarketQuotes(gameState).map((q) => [q.materialId, q]));
  }, [gameState]);

  if (!gameState) return null;

  const { player, world } = gameState;
  const cls = getClassById(player.classId);
  const parentCls = cls.parentClassId ? getClassById(cls.parentClassId) : null;
  const equippedInstList = getEquippedInstanceList(player);
  const totalStats = computePlayerStats(player.classId, player.level, equippedInstList);
  const baseStats = computePlayerStats(player.classId, player.level, []);
  const nextExp = getNextLevelExpRequired(player.classId, player.level);
  const currentNode = getNodeById(world.currentNodeId);

  const hpPct = Math.min(100, Math.round((player.hp / Math.max(1, totalStats.maxHp)) * 100));
  const etherPct = Math.min(100, Math.round((player.ether / Math.max(1, totalStats.maxEther)) * 100));
  const expPct = nextExp ? Math.min(100, Math.round((player.exp / Math.max(1, nextExp)) * 100)) : 100;

  const standings = buildAllFactionStandings(gameState);
  const codexEntries = buildAllMonsterCodexEntries(gameState.codex, gameState.pityTracker);
  const totalKills = codexEntries.reduce((sum, e) => sum + e.kills, 0);
  const discoveredMonsters = codexEntries.filter((e) => e.tier > 0).length;
  const completedQuests = Object.values(gameState.quests).filter((q) => q.status === 'COMPLETED').length;

  // 行囊物品清单（独立装备实例按品阶与评分降序排列）
  const ownedGearInstances = (player.bagEquipmentInstanceIds ?? [])
    .map((instId) => player.equipmentInstances?.[instId])
    .filter((inst): inst is EquipmentInstance => Boolean(inst))
    .map((inst) => ({ inst, eq: getEquipmentById(inst.templateId) }))
    .sort((a, b) => scoreEquipmentInstance(b.inst) - scoreEquipmentInstance(a.inst));
  const batchSalvageCandidates = ownedGearInstances.filter(
    ({ inst }) => !inst.locked && getRarityRank(inst.rarity) <= getRarityRank('UNCOMMON'),
  );
  const batchSalvageDustPreview = batchSalvageCandidates.reduce(
    (sum, { inst }) => sum + getRarityConfig(inst.rarity).salvageDust,
    0,
  );
  const ownedMaterials = Object.entries(player.inventory.materials)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ mat: getMaterialById(id), qty }));
  const ownedConsumables = CONSUMABLES_DATA.map((cons) => ({
    cons,
    qty: player.inventory.consumables[cons.id] ?? 0,
  }));
  const consumableTypesOwned = ownedConsumables.filter((c) => c.qty > 0).length;
  const totalBagKinds = ownedGearInstances.length + ownedMaterials.length + consumableTypesOwned;

  // 自动选中首项以便右侧详情永不空白
  const resolvedSelected: SelectedItem | null = (() => {
    if (selectedItem) {
      if (selectedItem.kind === 'equipment') {
        const exists = Boolean(player.equipmentInstances?.[selectedItem.instanceId]);
        if (exists) return selectedItem;
      } else if (selectedItem.kind === 'material') {
        if ((player.inventory.materials[selectedItem.id] ?? 0) > 0) return selectedItem;
      } else if (selectedItem.kind === 'consumable') {
        return selectedItem;
      }
    }
    if (bagFilter !== 'materials' && bagFilter !== 'consumables' && ownedGearInstances[0]) {
      return { kind: 'equipment', instanceId: ownedGearInstances[0].inst.instanceId };
    }
    if (bagFilter !== 'gear' && bagFilter !== 'consumables' && ownedMaterials[0]) {
      return { kind: 'material', id: ownedMaterials[0].mat.id };
    }
    if (ownedConsumables[0]) {
      return { kind: 'consumable', id: ownedConsumables[0].cons.id };
    }
    return null;
  })();

  const statRows = [
    { label: '生命上限', total: totalStats.maxHp, base: baseStats.maxHp, current: player.hp },
    { label: '星素上限', total: totalStats.maxEther, base: baseStats.maxEther, current: player.ether },
    { label: '物理攻击', total: totalStats.atk, base: baseStats.atk },
    { label: '星素魔攻', total: totalStats.matk, base: baseStats.matk },
    { label: '护甲防御', total: totalStats.def, base: baseStats.def },
    { label: '先攻速度', total: totalStats.spd, base: baseStats.spd },
  ];

  const baseSkillSet = new Set(parentCls?.skillIds ?? []);
  const masteredSkills = cls.skillIds.map((sid) => ({
    skill: getSkillById(sid),
    isTier2Signature: cls.tier === 2 && !baseSkillSet.has(sid),
  }));

  const renderInspector = () => {
    if (!resolvedSelected) {
      return (
        <div className="cb-inspector-empty">
          <span>行囊中暂无物品</span>
          <small>前往野外探索讨伐、采集或在金色天平商行购置物资后，即可在此查阅详情。</small>
        </div>
      );
    }

    if (resolvedSelected.kind === 'equipment') {
      const inst = player.equipmentInstances?.[resolvedSelected.instanceId];
      if (!inst) return null;
      const eq = getEquipmentById(inst.templateId);
      const rCfg = getRarityConfig(inst.rarity);
      const allowed = isEquipmentAllowedForClass(eq, player.classId);
      const currentInSlotInst = getEquippedInstanceForSlot(player, eq.slot);
      const isThisEquipped = player.equippedInstances?.[eq.slot] === inst.instanceId;
      const isInBag = (player.bagEquipmentInstanceIds ?? []).includes(inst.instanceId);
      const iconUrl = getItemIconUrl(eq.itemId);

      const instStats = computeEquipmentInstanceStats(inst);
      const curStats = currentInSlotInst ? computeEquipmentInstanceStats(currentInSlotInst) : null;

      const compareKeys: Array<{
        key: 'maxHp' | 'maxEther' | 'atk' | 'matk' | 'def' | 'spd' | 'etherRegenPerTurn';
        label: string;
      }> = [
        { key: 'maxHp', label: '生命上限' },
        { key: 'maxEther', label: '星素上限' },
        { key: 'atk', label: '物理攻击' },
        { key: 'matk', label: '星素魔攻' },
        { key: 'def', label: '护甲防御' },
        { key: 'spd', label: '先攻速度' },
        { key: 'etherRegenPerTurn', label: '回合回蓝' },
      ];
      const compareRows = compareKeys
        .map(({ key, label }) => {
          const val = instStats[key];
          const cur = curStats ? curStats[key] : 0;
          return { label, val, diff: val - cur };
        })
        .filter((r) => r.val !== 0 || (!isThisEquipped && r.diff !== 0));

      return (
        <div className="cb-inspector-card" style={{ borderColor: `${rCfg.colorHex}66` }}>
          <div className="cb-insp-head">
            <div
              className="cb-insp-icon gear"
              style={{ borderColor: rCfg.colorHex, boxShadow: `0 0 12px ${rCfg.colorHex}33` }}
            >
              {iconUrl ? <img src={iconUrl} alt={eq.name} /> : <MedievalGlyph kind="sword" size={24} />}
            </div>
            <div className="cb-insp-title">
              <div className="cb-insp-tags">
                <span style={{ color: rCfg.colorHex, borderColor: `${rCfg.colorHex}88` }}>
                  {rCfg.label} · T{inst.tier}
                </span>
                <span>{SLOT_LABELS[eq.slot]}</span>
                {isThisEquipped && <em className="is-eq">当前已穿戴</em>}
                {inst.locked && (
                  <em className="is-eq" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <MedievalGlyph kind="lock" size={12} /> 已锁定
                  </em>
                )}
                {!allowed && <em className="is-warn">当前职业不可穿戴</em>}
              </div>
              <h4 style={{ color: rCfg.colorHex }}>{formatInstanceDisplayName(inst)}</h4>
              <small>
                来源：{SOURCE_LABELS[inst.source]} · 卖店 {eq.sellPrice} 铜 · 拆解 +{rCfg.salvageDust} 星尘
                {inst.maxSockets > 0 ? ` · 星晶孔 ${inst.socketedCrystalIds.length}/${inst.maxSockets}` : ''}
                {inst.maxForgingPotential > 0 ? ` · FP ${inst.forgingPotential}/${inst.maxForgingPotential}` : ''}
              </small>
            </div>
          </div>

          <div className="cb-insp-section">
            <div className="cb-insp-label">
              综合面板属性（含品阶 ×{rCfg.statMultiplier.toFixed(2)} 与词条）
              {!isThisEquipped && currentInSlotInst && (
                <em>对比当前「{formatInstanceDisplayName(currentInSlotInst)}」</em>
              )}
            </div>
            <div className="cb-insp-stat-grid">
              {compareRows.map((row) => (
                <div key={row.label} className="cb-insp-stat-row">
                  <span>{row.label}</span>
                  <b>
                    {row.val > 0 ? `+${row.val}` : row.val}
                    {!isThisEquipped && row.diff !== 0 && (
                      <em className={row.diff > 0 ? 'up' : 'down'}>
                        {row.diff > 0 ? ` ▲+${row.diff}` : ` ▼${row.diff}`}
                      </em>
                    )}
                  </b>
                </div>
              ))}
            </div>
          </div>

          {inst.rolledAffixes.length > 0 && (
            <div className="cb-insp-section">
              <div className="cb-insp-label">随机词条（{inst.rolledAffixes.length}）</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {inst.rolledAffixes.map((aff, idx) => (
                  <p
                    key={`${aff.affixId}-${idx}`}
                    className="cb-insp-affix"
                    style={
                      aff.isGreater
                        ? { color: '#ffd97d', fontWeight: 700 }
                        : { color: '#bfe2ff' }
                    }
                  >
                    {aff.isGreater ? '★ [太古] ' : '◇ '}
                    {aff.name}：{aff.description}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="cb-insp-section">
            <div className="cb-insp-label">底材固有特性</div>
            <p className="cb-insp-affix">✦ {eq.affix.description}</p>
          </div>

          <div className="cb-insp-section">
            <div className="cb-insp-label">适用职业</div>
            <p className="cb-insp-meta">
              {eq.allowedClasses.length >= 6
                ? '全职业通用'
                : eq.allowedClasses.map((cid) => getClassById(cid).name).join(' · ')}
            </p>
          </div>

          <div className="cb-insp-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {isThisEquipped ? (
              <button
                type="button"
                className="cb-action-btn subtle"
                onClick={() => unequip(eq.slot)}
              >
                卸下装备
              </button>
            ) : (
              <button
                type="button"
                className="cb-action-btn primary"
                disabled={!allowed || !isInBag}
                onClick={() => equip(inst.instanceId)}
              >
                {!allowed
                  ? '职业不符'
                  : currentInSlotInst
                    ? `替换「${getEquipmentById(currentInSlotInst.templateId).name}」`
                    : '立即穿戴'}
              </button>
            )}
            <button
              type="button"
              className="cb-action-btn subtle"
              onClick={() => toggleEquipmentLock(inst.instanceId)}
            >
              <MedievalGlyph kind={inst.locked ? 'unlock' : 'lock'} size={13} />
              <span>{inst.locked ? '解锁' : '锁定'}</span>
            </button>
            {isInBag && !isThisEquipped && (
              <button
                type="button"
                className="cb-action-btn subtle"
                disabled={inst.locked}
                onClick={() => salvageEquipment(inst.instanceId)}
              >
                {inst.locked ? (
                  '锁定防拆'
                ) : (
                  <>
                    <MedievalGlyph kind="sparkle" size={13} />
                    <span>拆解 (+{rCfg.salvageDust}星尘)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      );
    }

    if (resolvedSelected.kind === 'material') {
      const mat = getMaterialById(resolvedSelected.id);
      const qty = player.inventory.materials[mat.id] ?? 0;
      const rev = getMaterialReverseInfo(mat.id);
      const quote = marketQuoteMap.get(mat.id);
      const effectiveSellPrice = getPlayerMaterialTradePrices(gameState, mat.id).sellPrice;
      const iconUrl = getItemIconUrl(mat.id);
      const pctDiff = quote ? Math.round(quote.changeFromBasePct) : 0;

      return (
        <div className="cb-inspector-card">
          <div className="cb-insp-head">
            <div className={`cb-insp-icon ${RARITY_CLASS[mat.rarity] ?? ''}`}>
              {iconUrl ? <img src={iconUrl} alt={mat.name} /> : <MedievalGlyph kind="bag" size={24} />}
            </div>
            <div className="cb-insp-title">
              <div className="cb-insp-tags">
                <span className={RARITY_CLASS[mat.rarity] ?? ''}>{mat.rarityLabel}</span>
                <span>持有 ×{qty}</span>
                {mat.enchantReagent && <em className="is-reagent">附魔试剂</em>}
              </div>
              <h4>{mat.name}</h4>
              <small>
                基准价 {mat.basePrice} 铜
                {quote
                  ? ` · 今日商行收购 ${effectiveSellPrice} 铜${effectiveSellPrice > quote.sellPrice ? ' (含特使加成)' : ''}${pctDiff !== 0 ? ` (${pctDiff > 0 ? '+' : ''}${pctDiff}%)` : ''}`
                  : ''}
              </small>
            </div>
          </div>

          <p className="cb-insp-desc">{mat.description}</p>

          {rev && (
            <>
              <div className="cb-insp-section">
                <div className="cb-insp-label">产出与来源</div>
                <div className="cb-insp-bullets">
                  {rev.sources.monsters.map((m) => (
                    <div key={`${m.monsterId}-${m.slot}`} className="cb-insp-bullet">
                      <span>魔物掉落</span>
                      <b>
                        {m.monsterName}（{m.regionName} · {m.slot === 'A' ? '必掉' : m.slot === 'C' ? '稀有/保底' : '常规'}）
                      </b>
                    </div>
                  ))}
                  {rev.sources.gatherNodes.map((g) => (
                    <div key={g.nodeId} className="cb-insp-bullet">
                      <span>野外采集</span>
                      <b>
                        {g.nodeName}（{g.regionName}）
                      </b>
                    </div>
                  ))}
                  {rev.sources.recipes.map((r) => (
                    <div key={r.recipeId} className="cb-insp-bullet">
                      <span>铁匠熔炼</span>
                      <b>{r.recipeName}</b>
                    </div>
                  ))}
                  {rev.sources.shop.available && (
                    <div className="cb-insp-bullet">
                      <span>商行补货</span>
                      <b>金色天平商行（每日限购 {rev.sources.shop.dailyLimit}）</b>
                    </div>
                  )}
                </div>
              </div>

              <div className="cb-insp-section">
                <div className="cb-insp-label">锻造与任务用途</div>
                <div className="cb-insp-bullets">
                  {rev.usages.recipes.map((r) => (
                    <div key={r.recipeId} className="cb-insp-bullet">
                      <span>锻造配方</span>
                      <b>
                        {r.outputName}（需 ×{r.qtyRequired}）
                      </b>
                    </div>
                  ))}
                  {rev.usages.quests.map((q) => (
                    <div key={q.questId} className="cb-insp-bullet">
                      <span>悬赏委托</span>
                      <b>
                        {q.questName}（需 ×{q.qtyRequired}）
                      </b>
                    </div>
                  ))}
                  {rev.usages.promotions.map((p) => (
                    <div key={p.classId} className="cb-insp-bullet is-gold">
                      <span>二转信物</span>
                      <b>
                        晋升「{p.className}」（需 ×{p.qtyRequired}）
                      </b>
                    </div>
                  ))}
                  {rev.usages.skills.map((sk) => (
                    <div key={sk.skillId} className="cb-insp-bullet is-ether">
                      <span>战斗催化</span>
                      <b>免星素施放「{sk.skillName}」</b>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    // Consumable inspector
    const cons: ConsumableData =
      CONSUMABLES_DATA.find((c) => c.id === resolvedSelected.id) ?? CONSUMABLES_DATA[0];
    const qty = player.inventory.consumables[cons.id] ?? 0;
    const iconUrl = getItemIconUrl(cons.id);
    const alreadyFull =
      cons.effect.type === 'HEAL_HP'
        ? player.hp >= totalStats.maxHp
        : player.ether >= totalStats.maxEther;

    return (
      <div className="cb-inspector-card">
        <div className="cb-insp-head">
          <div className="cb-insp-icon cons">
            {iconUrl ? <img src={iconUrl} alt={cons.name} /> : <MedievalGlyph kind="bag" size={24} />}
          </div>
          <div className="cb-insp-title">
            <div className="cb-insp-tags">
              <span>{cons.rarityLabel}补给</span>
              <span>持有 ×{qty}</span>
            </div>
            <h4>{cons.name}</h4>
            <small>
              购价 {cons.basePrice} 铜 · 回收 {cons.sellPrice} 铜
            </small>
          </div>
        </div>

        <p className="cb-insp-desc">{cons.description}</p>

        <div className="cb-insp-section">
          <div className="cb-insp-label">补给效力</div>
          <p className="cb-insp-affix">
            ✦{' '}
            {cons.effect.type === 'HEAL_HP'
              ? `立即恢复 ${cons.effect.amount} 点生命值（当前 ${player.hp}/${totalStats.maxHp}）`
              : `立即回复 ${cons.effect.amount} 点星素（当前 ${player.ether}/${totalStats.maxEther}）`}
          </p>
        </div>

        <div className="cb-insp-actions">
          <button
            type="button"
            className="cb-action-btn primary"
            disabled={qty < 1 || alreadyFull}
            onClick={() => useConsumable(cons.id)}
          >
            {qty < 1 ? '库存不足' : alreadyFull ? '当前状态已满' : `立即使用「${cons.name}」`}
          </button>
        </div>
      </div>
    );
  };

  return createPortal(
    <div className="cb-sanctuary" role="dialog" aria-modal="true" aria-label="角色状态与行囊">
      <div className="cb-orbit-bg" aria-hidden="true">
        <AstralOrbitRig />
      </div>

      {/* 极简无框顶栏 */}
      <header className="cb-topbar">
        <div className="cb-title-group">
          <span className="cb-kicker">PIONEER DOSSIER · 开拓者手札</span>
          <h2>
            {player.name}
            <small>
              Lv.{player.level} · {cls.name}
            </small>
          </h2>
        </div>

        <nav className="cb-main-tabs" role="tablist" aria-label="角色与行囊切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'status'}
            className={`cb-main-tab ${activeTab === 'status' ? 'active' : ''}`}
            onClick={() => setActiveTab('status')}
          >
            ✦ 角色状态
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bag'}
            className={`cb-main-tab ${activeTab === 'bag' ? 'active' : ''}`}
            onClick={() => setActiveTab('bag')}
          >
            ◇ 兵甲与行囊
            <em>{totalBagKinds}</em>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'skills'}
            className={`cb-main-tab ${activeTab === 'skills' ? 'active' : ''}`}
            onClick={() => setActiveTab('skills')}
          >
            <MedievalGlyph kind="sword" size={14} /> 战技谱系
            <em>{masteredSkills.length}</em>
          </button>
        </nav>

        <div className="cb-top-right">
          <span className="cb-coin-readout" title="拆解装备获得的锻造星尘">
            <MedievalGlyph kind="sparkle" size={14} /> <b>{player.forgeDust ?? 0}</b> 星尘
          </span>
          <span className="cb-coin-readout">
            <MedievalGlyph kind="coin" size={15} />
            <b>{player.copper}</b> 铜
          </span>
          <button type="button" className="asc-close-btn" onClick={onClose}>
            <CloseIcon size={15} />
            <span>离开</span>
          </button>
        </div>
      </header>

      {/* 核心双栏：左角色星姿 + 生存条 + 穿戴兵甲 / 右三页签详尽档案 */}
      <main className="cb-stage">
        <aside className="cb-hero-rail" aria-label="开拓者立绘与穿戴兵甲">
          <div className="cb-portrait-stage">
            <div className="cb-portrait-aura" aria-hidden="true" />
            <img
              src={ART_ASSET_OVERRIDES[player.classId]}
              alt={cls.name}
              className="cb-portrait-img"
            />
          </div>

          <div className="cb-vitals-block">
            <div className="cb-vital-row">
              <span>生命</span>
              <div className="cb-vital-track">
                <div className="cb-vital-fill hp" style={{ width: `${hpPct}%` }} />
              </div>
              <b>
                {player.hp}/{totalStats.maxHp}
              </b>
            </div>
            <div className="cb-vital-row">
              <span>星素</span>
              <div className="cb-vital-track">
                <div className="cb-vital-fill eth" style={{ width: `${etherPct}%` }} />
              </div>
              <b>
                {player.ether}/{totalStats.maxEther}
              </b>
            </div>
            <div className="cb-vital-row">
              <span>经验</span>
              <div className="cb-vital-track thin">
                <div className="cb-vital-fill exp" style={{ width: `${expPct}%` }} />
              </div>
              <b>{nextExp ? `${player.exp}/${nextExp}` : 'MAX'}</b>
            </div>
          </div>

          {/* 穿戴兵甲 3 槽（点击直达详情或一键卸下） */}
          <div className="cb-equipped-slots">
            <div className="cb-subhead">当前穿戴兵甲</div>
            {(['WEAPON', 'ARMOR', 'ACCESSORY'] as const).map((slot) => {
              const inst = getEquippedInstanceForSlot(player, slot);
              const eq = inst ? getEquipmentById(inst.templateId) : null;
              const rCfg = inst ? getRarityConfig(inst.rarity) : null;
              const iconUrl = eq ? getItemIconUrl(eq.itemId) : undefined;
              const isSelected =
                activeTab === 'bag' &&
                resolvedSelected?.kind === 'equipment' &&
                resolvedSelected.instanceId === inst?.instanceId;
              return (
                <div
                  key={slot}
                  className={`cb-equip-row ${eq ? 'has-gear' : 'empty'} ${isSelected ? 'selected' : ''}`}
                  style={rCfg && inst?.rarity !== 'COMMON' ? { borderColor: `${rCfg.colorHex}88` } : undefined}
                  onClick={() => {
                    if (!inst) return;
                    setActiveTab('bag');
                    setSelectedItem({ kind: 'equipment', instanceId: inst.instanceId, equippedSlot: slot });
                  }}
                >
                  <div className="cb-equip-icon" style={rCfg ? { borderColor: rCfg.colorHex } : undefined}>
                    {iconUrl ? (
                      <img src={iconUrl} alt={eq!.name} />
                    ) : (
                      <span className="cb-equip-placeholder">
                        {slot === 'WEAPON' ? '刃' : slot === 'ARMOR' ? '甲' : '饰'}
                      </span>
                    )}
                  </div>
                  <div className="cb-equip-copy">
                    <small>{SLOT_LABELS[slot]}</small>
                    <strong style={rCfg ? { color: rCfg.colorHex } : undefined}>
                      {inst ? formatInstanceDisplayName(inst) : '未穿戴'}
                    </strong>
                    <span>{inst ? summarizeInstanceStats(inst) : '可于铁匠铺锻造或从行囊换装'}</span>
                  </div>
                  {inst && (
                    <button
                      type="button"
                      className="cb-unequip-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        unequip(slot);
                      }}
                    >
                      卸下
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* 右侧主体工作区 */}
        <section className="cb-content-pane">
          {activeTab === 'status' && (
            <div className="cb-status-view" role="tabpanel">
              {/* 1. 六维属性明细（总值 + 基础/装备拆解） */}
              <div className="cb-section">
                <div className="cb-section-head">
                  <span>六维战力明细</span>
                  <small>
                    {cls.role}
                    {totalStats.etherRegenPerTurn > 0 ? ` · 回合回蓝 +${totalStats.etherRegenPerTurn}` : ''}
                  </small>
                </div>
                <div className="cb-stat-grid">
                  {statRows.map((row) => {
                    const gearBonus = row.total - row.base;
                    return (
                      <div key={row.label} className="cb-stat-box">
                        <span className="cb-stat-label">{row.label}</span>
                        <div className="cb-stat-main">
                          <b>{row.total}</b>
                          {gearBonus > 0 && <em>+{gearBonus}</em>}
                        </div>
                        <small>
                          基础 {row.base}
                          {gearBonus > 0 ? ` · 装备 +${gearBonus}` : ''}
                        </small>
                      </div>
                    );
                  })}
                </div>
                {(() => {
                  const rm = totalStats.rolledModifiers;
                  const modChips = [
                    rm.critChanceBonus > 0 ? `暴击率 +${Math.round(rm.critChanceBonus * 100)}%` : '',
                    rm.critDamageBonus > 0 ? `暴伤 +${Math.round(rm.critDamageBonus * 100)}%` : '',
                    rm.armorBreakBonus > 0 ? `[破甲]额外削甲 +${rm.armorBreakBonus}` : '',
                    rm.lifestealRatio > 0 ? `全伤吸血 +${Math.round(rm.lifestealRatio * 100)}%` : '',
                    rm.damageReductionRatio > 0 ? `常驻减伤 +${Math.round(rm.damageReductionRatio * 100)}%` : '',
                    rm.shieldPowerRatio > 0 ? `护盾效能 +${Math.round(rm.shieldPowerRatio * 100)}%` : '',
                    rm.brokenDamageBonus > 0 ? `破防增伤 +${Math.round(rm.brokenDamageBonus * 100)}%` : '',
                  ].filter(Boolean);
                  if (modChips.length === 0) return null;
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {modChips.map((chip) => (
                        <span key={chip} className="status-tag ether">
                          ◇ {chip}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* 2. 觉醒职业特性 & 当前生效装备词缀 */}
              <div className="cb-dual-sections">
                <div className="cb-section">
                  <div className="cb-section-head">
                    <span>职业觉醒特性</span>
                    {cls.tier === 1 && onOpenAscension && (
                      <button
                        type="button"
                        className="cb-inline-link"
                        onClick={() => {
                          onClose();
                          onOpenAscension();
                        }}
                      >
                        预览二转双分支 →
                      </button>
                    )}
                  </div>
                  {cls.passives.length > 0 ? (
                    <div className="cb-passive-list">
                      {cls.passives.map((p) => (
                        <div key={p.id} className="cb-passive-item">
                          <span className="cb-star" aria-hidden="true">✦</span>
                          <div>
                            <strong>{p.name}</strong>
                            <p>{p.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="cb-muted-note">
                      当前为一阶基础职业「{cls.name}」。角色达 Lv.5 且通过星环公会试炼后，可于「星阶转职殿」任选二转分支并觉醒两项专属特性。
                    </p>
                  )}
                </div>

                <div className="cb-section">
                  <div className="cb-section-head">
                    <span>已激活装备词缀</span>
                    <small>{totalStats.equippedItems.length} / 3 槽位</small>
                  </div>
                  {totalStats.equippedItems.length > 0 ? (
                    <div className="cb-passive-list">
                      {totalStats.equippedItems.map((eq) => (
                        <div key={eq.itemId} className="cb-passive-item">
                          <span className="cb-star" aria-hidden="true">◆</span>
                          <div>
                            <strong>{eq.name}</strong>
                            <p>{eq.affix.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="cb-muted-note">
                      尚未穿戴带词缀兵甲。前往霍尔格铁匠铺锻造专属武器与重甲后，词缀效果将在此实时列明。
                    </p>
                  )}
                </div>
              </div>

              {/* 3. 势力声望与开拓履历 */}
              <div className="cb-section">
                <div className="cb-section-head">
                  <span>北境声望与开拓履历</span>
                  <small>
                    第 {world.day} 日 · 当前驻足「{currentNode.name}」
                  </small>
                </div>
                <div className="cb-records-strip">
                  <div>
                    <span>累计讨伐</span>
                    <b>{totalKills} 头</b>
                  </div>
                  <div>
                    <span>图鉴辨识</span>
                    <b>
                      {discoveredMonsters} / {codexEntries.length}
                    </b>
                  </div>
                  <div>
                    <span>办结委托</span>
                    <b>{completedQuests} 项</b>
                  </div>
                  <div>
                    <span>职业阶位</span>
                    <b>{cls.tier === 2 ? '二阶星辉' : '一阶基础'}</b>
                  </div>
                </div>
                <div className="cb-factions-grid">
                  {standings.slice(0, 4).map((st) => (
                    <div key={st.factionId} className="cb-faction-row">
                      <span className="cb-faction-name">{st.name}</span>
                      <span className="cb-faction-rank">{st.currentRank.label}</span>
                      <em className="cb-faction-pts">{st.points} 声望</em>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bag' && (
            <div className="cb-bag-view" role="tabpanel">
              {/* 顶部随身补给快捷带 */}
              <div className="cb-supply-strip">
                {ownedConsumables.map(({ cons, qty }) => {
                  const iconUrl = getItemIconUrl(cons.id);
                  const alreadyFull =
                    cons.effect.type === 'HEAL_HP'
                      ? player.hp >= totalStats.maxHp
                      : player.ether >= totalStats.maxEther;
                  return (
                    <div
                      key={cons.id}
                      className="cb-supply-item"
                      onClick={() => setSelectedItem({ kind: 'consumable', id: cons.id })}
                    >
                      <div className="cb-supply-icon">
                        {iconUrl && <img src={iconUrl} alt={cons.name} />}
                        <b>×{qty}</b>
                      </div>
                      <div className="cb-supply-copy">
                        <strong>{cons.name}</strong>
                        <small>
                          {cons.effect.type === 'HEAL_HP'
                            ? `恢复 ${cons.effect.amount} 生命`
                            : `回复 ${cons.effect.amount} 星素`}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="cb-use-btn"
                        disabled={qty < 1 || alreadyFull}
                        onClick={(e) => {
                          e.stopPropagation();
                          useConsumable(cons.id);
                        }}
                      >
                        {alreadyFull ? '已满' : '使用'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 分类过滤 + 左右分栏（物品格 / 详尽档案） */}
              <div className="cb-bag-split">
                <div className="cb-bag-list-col">
                  <div className="cb-bag-filters" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    {(
                      [
                        ['all', `全部 (${totalBagKinds})`],
                        ['gear', `兵甲 (${ownedGearInstances.length})`],
                        ['materials', `素材 (${ownedMaterials.length})`],
                        ['consumables', `补给 (${consumableTypesOwned})`],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`cb-filter-tab ${bagFilter === id ? 'active' : ''}`}
                        onClick={() => setBagFilter(id)}
                      >
                        {label}
                      </button>
                    ))}
                    {batchSalvageCandidates.length > 0 && (
                      <button
                        type="button"
                        className="cb-filter-tab"
                        style={{ marginLeft: 'auto', color: '#f5b841', borderColor: 'rgba(245,184,65,0.45)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => batchSalvageEquipment('UNCOMMON')}
                      >
                        <MedievalGlyph kind="sparkle" size={13} />
                        <span>一键拆白/绿 ({batchSalvageCandidates.length}件 → +{batchSalvageDustPreview}尘)</span>
                      </button>
                    )}
                  </div>

                  <div className="cb-item-grid">
                    {(bagFilter === 'all' || bagFilter === 'gear') &&
                      ownedGearInstances.map(({ inst, eq }) => {
                        const allowed = isEquipmentAllowedForClass(eq, player.classId);
                        const rCfg = getRarityConfig(inst.rarity);
                        const hasGreater = inst.rolledAffixes.some((a) => a.isGreater);
                        const isSel =
                          resolvedSelected?.kind === 'equipment' &&
                          resolvedSelected.instanceId === inst.instanceId;
                        const iconUrl = getItemIconUrl(eq.itemId);
                        return (
                          <button
                            key={inst.instanceId}
                            type="button"
                            className={`cb-item-cell is-gear ${isSel ? 'selected' : ''} ${!allowed ? 'locked' : ''}`}
                            style={{ borderColor: isSel ? rCfg.colorHex : `${rCfg.colorHex}66` }}
                            onClick={() =>
                              setSelectedItem({ kind: 'equipment', instanceId: inst.instanceId })
                            }
                          >
                            <div className="cb-cell-art">
                              {iconUrl ? (
                                <img src={iconUrl} alt={eq.name} />
                              ) : (
                                <MedievalGlyph kind="sword" size={22} />
                              )}
                              {inst.locked && (
                                <span className="cb-cell-qty" style={{ left: 4, right: 'auto' }}>
                                  <MedievalGlyph kind="lock" size={11} />
                                </span>
                              )}
                              {hasGreater && (
                                <span className="cb-cell-qty" style={{ color: '#ffd97d' }}>
                                  ★
                                </span>
                              )}
                            </div>
                            <span className="cb-cell-name" style={{ color: rCfg.colorHex }}>
                              {eq.name}
                            </span>
                            <small className="cb-cell-sub">
                              {rCfg.label} · {SLOT_LABELS[eq.slot]}
                            </small>
                          </button>
                        );
                      })}

                    {(bagFilter === 'all' || bagFilter === 'materials') &&
                      ownedMaterials.map(({ mat, qty }) => {
                        const isSel =
                          resolvedSelected?.kind === 'material' && resolvedSelected.id === mat.id;
                        const iconUrl = getItemIconUrl(mat.id);
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            className={`cb-item-cell ${RARITY_CLASS[mat.rarity] ?? ''} ${isSel ? 'selected' : ''}`}
                            onClick={() => setSelectedItem({ kind: 'material', id: mat.id })}
                          >
                            <div className="cb-cell-art">
                              {iconUrl ? (
                                <img src={iconUrl} alt={mat.name} />
                              ) : (
                                <MedievalGlyph kind="bag" size={22} />
                              )}
                              <span className="cb-cell-qty">×{qty}</span>
                            </div>
                            <span className="cb-cell-name">{mat.name}</span>
                            <small className="cb-cell-sub">{mat.rarityLabel}</small>
                          </button>
                        );
                      })}

                    {(bagFilter === 'all' || bagFilter === 'consumables') &&
                      ownedConsumables
                        .filter((c) => c.qty > 0)
                        .map(({ cons, qty }) => {
                          const isSel =
                            resolvedSelected?.kind === 'consumable' && resolvedSelected.id === cons.id;
                          const iconUrl = getItemIconUrl(cons.id);
                          return (
                            <button
                              key={cons.id}
                              type="button"
                              className={`cb-item-cell is-cons ${isSel ? 'selected' : ''}`}
                              onClick={() => setSelectedItem({ kind: 'consumable', id: cons.id })}
                            >
                              <div className="cb-cell-art">
                                {iconUrl && <img src={iconUrl} alt={cons.name} />}
                                <span className="cb-cell-qty">×{qty}</span>
                              </div>
                              <span className="cb-cell-name">{cons.name}</span>
                              <small className="cb-cell-sub">补给</small>
                            </button>
                          );
                        })}
                  </div>
                </div>

                <div className="cb-bag-inspector-col">{renderInspector()}</div>
              </div>
            </div>
          )}

          {activeTab === 'skills' && (
            <div className="cb-skills-view" role="tabpanel">
              <div className="cb-section-head">
                <span>已掌握职业战技（{masteredSkills.length}）</span>
                <small>战斗中支持数字键 1–{masteredSkills.length} 快捷选招，Enter 施放</small>
              </div>
              <div className="cb-skills-grid">
                {masteredSkills.map(({ skill, isTier2Signature }, idx) => {
                  const iconUrl = getItemIconUrl(skill.id);
                  const reagentQty = skill.optionalReagent
                    ? player.inventory.materials[skill.optionalReagent.materialId] ?? 0
                    : null;
                  const metaTags: string[] = [];
                  if (skill.powerMultiplier) {
                    metaTags.push(
                      skill.hitCount && skill.hitCount > 1
                        ? `${Math.round(skill.powerMultiplier * 100)}%×${skill.hitCount} 段`
                        : `倍率 ${Math.round(skill.powerMultiplier * 100)}%`,
                    );
                  }
                  if (skill.armorBreak) metaTags.push(`削甲 ${skill.armorBreak} 层`);
                  if (skill.ignoreDefRatio) metaTags.push(`穿防 ${Math.round(skill.ignoreDefRatio * 100)}%`);
                  if (skill.aoe) metaTags.push('全体');

                  return (
                    <div
                      key={skill.id}
                      className={`cb-skill-row ${isTier2Signature ? 'is-sig' : ''}`}
                    >
                      <div className="cb-skill-icon">
                        {iconUrl ? (
                          <img src={iconUrl} alt={skill.name} />
                        ) : (
                          <MedievalGlyph kind="sword" size={22} />
                        )}
                        <span className="cb-skill-key">{idx + 1}</span>
                        {isTier2Signature && <span className="cb-skill-sig-tag">二转</span>}
                      </div>
                      <div className="cb-skill-copy">
                        <div className="cb-skill-head">
                          <strong>{skill.name}</strong>
                          {skill.tags.length > 0 && (
                            <span className="cb-skill-tags">
                              {skill.tags.map((t) => TAG_NAMES[t]).join(' · ')}
                            </span>
                          )}
                          <em className={skill.etherCost > 0 ? 'spend' : 'gain'}>
                            {skill.etherCost > 0 ? `-${skill.etherCost} 星素` : `+${skill.etherGain} 星素`}
                          </em>
                        </div>
                        {metaTags.length > 0 && (
                          <div className="cb-skill-meta">{metaTags.join(' · ')}</div>
                        )}
                        <p>{skill.description}</p>
                        {skill.optionalReagent && (
                          <small className="cb-skill-reagent">
                            催化试剂：{getMaterialById(skill.optionalReagent.materialId).name}（当前持有 ×{reagentQty}）
                          </small>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>,
    document.body,
  );
}
