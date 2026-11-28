import { useMemo, useState } from 'react';
import {
  canExecuteAction,
  CLASSES_DATA,
  computeEquipmentInstanceStats,
  computePlayerStats,
  CONSUMABLES_DATA,
  createCombatState,
  createPityTracker,
  createRngState,
  EQUIPMENT_DATA,
  formatInstanceDisplayName,
  getAllPityProgress,
  getClassSkills,
  getEffectivePlayerDef,
  getMaterialById,
  getMonsterById,
  getRarityConfig,
  isEquipmentAllowedForClass,
  MONSTERS_DATA,
  resolveCombatTurn,
  resolveLoot,
  rollEquipmentInstance,
  type CombatAction,
  type CombatState,
  type EquipmentData,
  type EquipmentInstance,
  type EquipmentRarity,
  type FactEvent,
  type LootResult,
  type PityTracker,
  type RngState,
  type SkillTag,
} from '../engine/index.ts';
import ArtSlot from './components/ArtSlot.tsx';
import './trialArena.css';

const TIER1_CLASSES = CLASSES_DATA.filter((c) => c.tier === 1);
const TIER2_CLASSES = CLASSES_DATA.filter((c) => c.tier === 2);
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const TRIAL_RARITIES: readonly EquipmentRarity[] = ['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY'];

const TAG_LABELS: Record<SkillTag, string> = {
  ARMOR_BREAK: '[破甲]',
  CHANT: '[咏唱]',
  ENCHANT: '[附魔]',
  COUNTER: '[反击]',
  CONSTRUCT: '[构装]',
  DOMAIN: '[领域]',
};

const SLOT_LABELS: Record<EquipmentData['slot'], string> = {
  WEAPON: '武器',
  ARMOR: '防具',
  ACCESSORY: '饰品',
};

const INTENT_TYPE_LABELS: Record<string, string> = {
  ATTACK: '普通攻击',
  HEAVY_ATTACK: '蓄力重击',
  DEBUFF_ATTACK: '腐蚀攻击',
  CHARGE: '蓄力准备',
  HEAL: '回复/凝甲',
  BUFF_ARMOR: '凝结护甲',
  BURROW: '钻地规避',
};

function formatEquipmentStats(equip: EquipmentData): string {
  const parts: string[] = [];
  if (equip.stats.atk) parts.push(`ATK +${equip.stats.atk}`);
  if (equip.stats.matk) parts.push(`MATK +${equip.stats.matk}`);
  if (equip.stats.def) parts.push(`DEF +${equip.stats.def}`);
  if (equip.stats.spd) parts.push(`SPD +${equip.stats.spd}`);
  if (equip.stats.maxHp) parts.push(`HP +${equip.stats.maxHp}`);
  if (equip.stats.etherRegenPerTurn) parts.push(`星素/回合 +${equip.stats.etherRegenPerTurn}`);
  return parts.join(' / ');
}

function getLogClass(event: FactEvent): string {
  switch (event.type) {
    case 'ATTACK_EVADED':
      return 'evade';
    case 'ARMOR_BROKEN':
    case 'ENEMY_CHARGE_INTERRUPTED':
      return 'break';
    case 'COUNTER_STANCE_ENTERED':
    case 'COUNTER_TRIGGERED':
      return 'counter';
    case 'CHANT_STARTED':
    case 'CHANT_RELEASED':
      return 'chant';
    case 'DOMAIN_ACTIVATED':
    case 'DOMAIN_REPLACED':
    case 'DOMAIN_TICK':
      return 'domain';
    case 'COMBAT_DEFEAT_RESCUE':
    case 'CHANT_INTERRUPTED':
    case 'DEBUFF_APPLIED':
      return 'danger';
    case 'COMBAT_VICTORY':
    case 'LOOT_RESOLVED':
      return 'victory';
    default:
      return '';
  }
}

function formatInstanceStats(inst: EquipmentInstance): string {
  const stats = computeEquipmentInstanceStats(inst);
  const parts: string[] = [];
  if (stats.atk) parts.push(`ATK +${stats.atk}`);
  if (stats.matk) parts.push(`MATK +${stats.matk}`);
  if (stats.def) parts.push(`DEF +${stats.def}`);
  if (stats.spd) parts.push(`SPD +${stats.spd}`);
  if (stats.maxHp) parts.push(`HP +${stats.maxHp}`);
  if (stats.etherRegenPerTurn) parts.push(`星素/回合 +${stats.etherRegenPerTurn}`);
  return parts.join(' / ');
}

function createInitialFight(params: {
  classId: string;
  level: number;
  monsterId: string;
  equippedIds: readonly string[];
  equippedInstances: readonly EquipmentInstance[];
  copper: number;
}): CombatState {
  return createCombatState({
    classId: params.classId,
    level: params.level,
    monsterId: params.monsterId,
    equippedIds: params.equippedIds,
    equippedInstances: params.equippedInstances,
    initialCopper: params.copper,
    consumables: {
      cons_hemostatic_salve: 3,
      cons_starmoss_vial: 3,
    },
    reagents: {
      mat_lizard_acid_sac: 2,
      mat_glowing_starmoss: 2,
    },
  });
}

export default function TrialArena() {
  const [selectedClassId, setSelectedClassId] = useState<string>(TIER1_CLASSES[0].id);
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [selectedMonsterId, setSelectedMonsterId] = useState<string>(MONSTERS_DATA[0].id);
  const [equippedIds, setEquippedIds] = useState<string[]>([]);
  const [selectedRarity, setSelectedRarity] = useState<EquipmentRarity>('RARE');
  const [affixRollNonce, setAffixRollNonce] = useState<number>(1);
  const [seedText, setSeedText] = useState<string>('kalain-m2-001');
  const [initialCopper, setInitialCopper] = useState<number>(200);
  const [preferReagent, setPreferReagent] = useState<boolean>(false);

  const equippedInstances = useMemo<readonly EquipmentInstance[]>(() => {
    let rollRng = createRngState(`trial-eq-${seedText}-${selectedRarity}-${affixRollNonce}`);
    return equippedIds.map((templateId, idx) => {
      const [inst, nextRng] = rollEquipmentInstance(
        {
          templateId,
          rarity: selectedRarity,
          source: 'CRAFT',
          instanceId: `trial_eq_${idx + 1}`,
        },
        rollRng,
      );
      rollRng = nextRng;
      return inst;
    });
  }, [equippedIds, selectedRarity, seedText, affixRollNonce]);

  const equippedInstanceMap = useMemo(
    () => new Map(equippedInstances.map((inst) => [inst.templateId, inst])),
    [equippedInstances],
  );

  const [combatState, setCombatState] = useState<CombatState>(() =>
    createInitialFight({
      classId: TIER1_CLASSES[0].id,
      level: 1,
      monsterId: MONSTERS_DATA[0].id,
      equippedIds: [],
      equippedInstances: [],
      copper: 200,
    }),
  );
  const [rngState, setRngState] = useState<RngState>(() => createRngState('kalain-m2-001'));
  const [pityTracker, setPityTracker] = useState<PityTracker>(() => createPityTracker());
  const [lastLoot, setLastLoot] = useState<LootResult | null>(null);
  const [killCounts, setKillCounts] = useState<Record<string, number>>({});
  const [simBreakKill, setSimBreakKill] = useState<boolean>(false);

  const previewStats = useMemo(
    () => computePlayerStats(selectedClassId, selectedLevel, equippedInstances),
    [selectedClassId, selectedLevel, equippedInstances],
  );

  const classSkills = useMemo(
    () => getClassSkills(combatState.player.classId),
    [combatState.player.classId],
  );

  const pityRows = useMemo(() => getAllPityProgress(pityTracker), [pityTracker]);
  const selectedMonster = useMemo(() => getMonsterById(selectedMonsterId), [selectedMonsterId]);

  const handleSelectClass = (classId: string) => {
    setSelectedClassId(classId);
    // 切换职业时自动卸下新职业不可穿戴的装备
    setEquippedIds((prev) =>
      prev.filter((id) => {
        const eq = EQUIPMENT_DATA.find((item) => item.itemId === id);
        return eq ? isEquipmentAllowedForClass(eq, classId) : false;
      }),
    );
  };

  const handleToggleEquipment = (equip: EquipmentData) => {
    if (!isEquipmentAllowedForClass(equip, selectedClassId)) {
      return;
    }
    setEquippedIds((prev) => {
      if (prev.includes(equip.itemId)) {
        return prev.filter((id) => id !== equip.itemId);
      }
      // 同部位自动替换
      const filtered = prev.filter((id) => {
        const existing = EQUIPMENT_DATA.find((item) => item.itemId === id);
        return existing ? existing.slot !== equip.slot : false;
      });
      return [...filtered, equip.itemId];
    });
  };

  const startOrResetBattle = (keepRngChain = false) => {
    const nextCombat = createInitialFight({
      classId: selectedClassId,
      level: selectedLevel,
      monsterId: selectedMonsterId,
      equippedIds,
      equippedInstances,
      copper: initialCopper,
    });
    setCombatState(nextCombat);
    setLastLoot(null);
    if (!keepRngChain) {
      setRngState(createRngState(seedText));
    }
  };

  const dispatchAction = (action: CombatAction) => {
    const validation = canExecuteAction(combatState, action);
    if (!validation.ok) {
      return;
    }

    const step = resolveCombatTurn(combatState, action, rngState);
    let nextState = step.state;
    let nextRng = step.rng;

    if (nextState.status === 'VICTORY') {
      const lootOutput = resolveLoot(
        nextState.enemy.monsterId,
        { brokenKill: nextState.triggeredBreakKill },
        pityTracker,
        nextRng,
        nextState.turn,
      );
      nextRng = lootOutput.rng;
      setPityTracker(lootOutput.pityTracker);
      setLastLoot(lootOutput.result);
      setKillCounts((prev) => ({
        ...prev,
        [nextState.enemy.monsterId]: (prev[nextState.enemy.monsterId] ?? 0) + 1,
      }));
      nextState = {
        ...nextState,
        log: [...nextState.log, ...lootOutput.events],
      };
    }

    setCombatState(nextState);
    setRngState(nextRng);
  };

  const handleQuickLootSim = () => {
    const lootOutput = resolveLoot(
      selectedMonsterId,
      { brokenKill: simBreakKill },
      pityTracker,
      rngState,
      0,
    );
    setRngState(lootOutput.rng);
    setPityTracker(lootOutput.pityTracker);
    setLastLoot(lootOutput.result);
    setKillCounts((prev) => ({
      ...prev,
      [selectedMonsterId]: (prev[selectedMonsterId] ?? 0) + 1,
    }));
  };

  const handleRandomSeed = () => {
    const nextSeed = `seed-${Math.floor(Math.random() * 900000 + 100000)}`;
    setSeedText(nextSeed);
  };

  const player = combatState.player;
  const enemy = combatState.enemy;
  const currentMonsterData = getMonsterById(enemy.monsterId);
  const enemyHasHighSpeed = currentMonsterData.traits.includes('HIGH_SPEED');
  const effectivePlayerDef = getEffectivePlayerDef(player);
  const hpPercent = Math.round((player.hp / Math.max(1, player.maxHp)) * 100);
  const etherPercent = Math.round((player.ether / Math.max(1, player.maxEther)) * 100);
  const enemyHpPercent = Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100);

  return (
    <div className="arena-root">
      <header className="arena-header">
        <div>
          <h1>卡莱恩编年史 — 纯规则战斗与实例化装备试炼场</h1>
          <div className="arena-subtitle">
            全 9 职业（Lv.1–10）· 确定性 Mulberry32 PRNG · 品阶/太古随机词条 · 破甲 / 咏唱 / 附魔 / 反击 / 构装 / 领域 · Slot A/B/C 保底验证
          </div>
        </div>
        <div className="arena-subtitle">
          当前 RNG 步进次数：{rngState.calls}（Seed: {rngState.seed}）
        </div>
      </header>

      {/* 顶部配置面板 */}
      <section className="panel controls-grid">
        <div className="control-row">
          <span className="control-label">一转职业</span>
          {TIER1_CLASSES.map((cls) => (
            <button
              key={cls.id}
              type="button"
              className={`chip-btn ${selectedClassId === cls.id ? 'active' : ''}`}
              onClick={() => handleSelectClass(cls.id)}
            >
              {cls.name}（{cls.role}）
            </button>
          ))}
        </div>

        <div className="control-row">
          <span className="control-label">二转进阶</span>
          {TIER2_CLASSES.map((cls) => (
            <button
              key={cls.id}
              type="button"
              className={`chip-btn ${selectedClassId === cls.id ? 'active' : ''}`}
              onClick={() => handleSelectClass(cls.id)}
            >
              {cls.name}（{cls.role}）
            </button>
          ))}
        </div>

        <div className="control-row">
          <span className="control-label">角色等级</span>
          {LEVELS.map((lv) => (
            <button
              key={lv}
              type="button"
              className={`chip-btn ${selectedLevel === lv ? 'active' : ''}`}
              onClick={() => setSelectedLevel(lv)}
            >
              Lv.{lv}
            </button>
          ))}
          <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>
            配置预览：HP {previewStats.maxHp} / 星素 {previewStats.maxEther} / ATK {previewStats.atk} /
            MATK {previewStats.matk} / DEF {previewStats.def} / SPD {previewStats.spd}
          </span>
        </div>

        <div className="control-row">
          <span className="control-label">装备品阶</span>
          {TRIAL_RARITIES.map((rar) => {
            const cfg = getRarityConfig(rar);
            return (
              <button
                key={rar}
                type="button"
                className={`chip-btn ${selectedRarity === rar ? 'active' : ''}`}
                style={{ borderColor: selectedRarity === rar ? cfg.colorHex : undefined, color: cfg.colorHex }}
                onClick={() => setSelectedRarity(rar)}
              >
                {cfg.label}（{cfg.affixCount} 词条 · ×{cfg.statMultiplier}）
              </button>
            );
          })}
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setAffixRollNonce((n) => n + 1)}
          >
            🎲 重掷随机词条
          </button>
        </div>

        <div className="control-row" style={{ alignItems: 'flex-start' }}>
          <span className="control-label" style={{ paddingTop: 6 }}>
            实例化装备
          </span>
          <div className="equip-grid">
            {EQUIPMENT_DATA.map((eq) => {
              const allowed = isEquipmentAllowedForClass(eq, selectedClassId);
              const activeInst = equippedInstanceMap.get(eq.itemId);
              const isEquipped = Boolean(activeInst);
              const rCfg = activeInst ? getRarityConfig(activeInst.rarity) : null;
              return (
                <button
                  key={eq.itemId}
                  type="button"
                  disabled={!allowed}
                  className={`equip-card ${isEquipped ? 'equipped' : ''}`}
                  style={rCfg ? { borderColor: rCfg.colorHex } : undefined}
                  onClick={() => handleToggleEquipment(eq)}
                  title={allowed ? eq.affix.description : '当前职业不可穿戴此装备'}
                >
                  <div className="equip-card-top">
                    <span style={rCfg ? { color: rCfg.colorHex } : undefined}>
                      {isEquipped ? '✅ ' : ''}
                      {activeInst ? formatInstanceDisplayName(activeInst) : eq.name}
                    </span>
                    <span className="muted">{SLOT_LABELS[eq.slot]}</span>
                  </div>
                  <div className="equip-card-desc">
                    {activeInst ? formatInstanceStats(activeInst) : formatEquipmentStats(eq)}
                  </div>
                  <div className="equip-card-desc">{eq.affix.description}</div>
                  {activeInst && activeInst.rolledAffixes.length > 0 && (
                    <div className="equip-card-desc" style={{ color: '#f5dfaa' }}>
                      {activeInst.rolledAffixes
                        .map((a) => `${a.isGreater ? '★' : '◇'}${a.description}`)
                        .join(' ｜ ')}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="control-row">
          <span className="control-label">选择魔物</span>
          {MONSTERS_DATA.map((mon) => (
            <button
              key={mon.id}
              type="button"
              className={`chip-btn ${selectedMonsterId === mon.id ? 'active' : ''}`}
              onClick={() => setSelectedMonsterId(mon.id)}
              title={mon.mechanicSummary}
            >
              {mon.name}（{mon.nicheLabel}）
            </button>
          ))}
        </div>

        <div className="control-row">
          <span className="control-label">开战参数</span>
          <label style={{ fontSize: 12 }}>
            Seed：
            <input
              className="text-input"
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
            />
          </label>
          <button type="button" className="secondary-btn" onClick={handleRandomSeed}>
            随机 Seed
          </button>
          <label style={{ fontSize: 12 }}>
            初始铜币：
            <input
              className="text-input"
              style={{ width: 80 }}
              type="number"
              min={0}
              value={initialCopper}
              onChange={(e) => setInitialCopper(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
          <button type="button" className="primary-btn" onClick={() => startOrResetBattle(false)}>
            一键开战 / 重置战斗（使用固定 Seed）
          </button>
          <span className="muted" style={{ fontSize: 12 }}>
            目标说明：{selectedMonster.mechanicSummary}
          </span>
        </div>
      </section>

      {/* 主战斗区 + 右侧掉落与保底面板 */}
      <div className="main-layout">
        <div className="combat-column">
          <section className="panel">
            <div className="panel-title">
              <span>⚔️ 战斗区域 — 第 {combatState.turn} 回合</span>
              <span className="muted">
                状态：
                {combatState.status === 'ONGOING'
                  ? '进行中'
                  : combatState.status === 'VICTORY'
                    ? '胜利'
                    : combatState.status === 'DEFEAT'
                      ? '战败救援'
                      : '魔物逃跑'}
              </span>
            </div>

            {/* 战场领域与构装栏 */}
            <div className="domain-banner" style={{ marginBottom: 10 }}>
              {combatState.activeDomain ? (
                <>
                  <span>
                    🌐 当前活跃领域：<strong>{combatState.activeDomain.skillName}</strong>（
                    {combatState.activeDomain.effect.enemyActionFixedDamage
                      ? `敌方每次行动受 ${combatState.activeDomain.effect.enemyActionFixedDamage} 点真实伤害`
                      : `每回合初恢复 ${combatState.activeDomain.effect.turnStartShieldGain ?? 0} 点护盾`}
                    ）
                  </span>
                  <span className="badge">剩余 {combatState.activeDomain.remainingTurns} 回合</span>
                </>
              ) : (
                <span className="muted">🌐 当前战场领域：无（同时最多仅存 1 个领域）</span>
              )}
              {combatState.activeConstruct && (
                <span className="badge shield">
                  ⚙️ 构装炮台：{combatState.activeConstruct.skillName}（余 {combatState.activeConstruct.remainingTurns} 回合）
                </span>
              )}
            </div>

            {/* 双方状态卡 */}
            <div className="combatants-grid">
              {/* 玩家卡 */}
              <div className="stat-card">
                <div className="stat-card-top">
                  <ArtSlot
                    variant="portrait"
                    className="combat-avatar"
                    artworkKey={player.classId}
                    alt={player.className}
                    assetPathHint={`/assets/portraits/${player.classId}.webp`}
                  />
                  <div className="stat-card-top-body">
                    <div className="stat-card-header">
                      <span className="stat-card-name">
                        {player.className} Lv.{player.level}
                      </span>
                      <span className="stat-meta">持有铜币：{player.copper}</span>
                    </div>
                    <div className="stats-inline">
                      <span>ATK {player.atk}</span>
                      <span>MATK {player.matk}</span>
                      <span>
                        DEF {effectivePlayerDef}
                        {player.corrodedTurns > 0 ? ` (原 ${player.def})` : ''}
                      </span>
                      <span>SPD {player.spd}</span>
                    </div>
                  </div>
                </div>

                <div className="bar-row">
                  <div className="bar-label">
                    <span>生命 HP</span>
                    <span>
                      {player.hp} / {player.maxHp}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill hp" style={{ width: `${hpPercent}%` }} />
                  </div>
                </div>

                <div className="bar-row">
                  <div className="bar-label">
                    <span>星素 Ether</span>
                    <span>
                      {player.ether} / {player.maxEther}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill ether" style={{ width: `${etherPercent}%` }} />
                  </div>
                </div>

                <div className="badge-row">
                  {player.shield > 0 && (
                    <span className="badge shield">护盾 {player.shield}</span>
                  )}
                  {player.chanting && (
                    <span className="badge chant">
                      [咏唱] {player.chanting.skillName}（下回合优先释放）
                    </span>
                  )}
                  {player.enchant && (
                    <span className="badge enchant">
                      [附魔] {player.enchant.skillName}（剩余 {player.enchant.remainingTurns} 回合）
                    </span>
                  )}
                  {player.counterStance && (
                    <span className="badge counter">
                      [反击] 减伤 {Math.round(player.counterStance.damageReduction * 100)}%
                    </span>
                  )}
                  {player.corrodedTurns > 0 && (
                    <span className="badge debuff">
                      腐蚀降防 -35%（剩余 {player.corrodedTurns} 回合）
                    </span>
                  )}
                  {player.acidResistCharges > 0 && (
                    <span className="badge">苔壳抗蚀免疫 ×{player.acidResistCharges}</span>
                  )}
                  {player.shield === 0 &&
                    !player.chanting &&
                    !player.enchant &&
                    !player.counterStance &&
                    player.corrodedTurns === 0 && (
                      <span className="muted" style={{ fontSize: 11 }}>
                        当前无特殊状态
                      </span>
                    )}
                </div>
              </div>

              {/* 敌人卡 */}
              <div className="stat-card">
                <div className="stat-card-top">
                  <ArtSlot
                    variant="monster"
                    artworkKey={enemy.monsterId}
                    alt={enemy.name}
                    assetPathHint={`/assets/monsters/${enemy.monsterId}.webp`}
                  />
                  <div className="stat-card-top-body">
                    <div className="stat-card-header">
                      <span className="stat-card-name">{enemy.name}</span>
                      <span className="stat-meta">{enemy.nicheLabel}</span>
                    </div>
                    <div className="stats-inline">
                      <span>ATK {enemy.atk}</span>
                      <span>DEF {enemy.def}</span>
                      <span>SPD {enemy.spd}</span>
                    </div>
                  </div>
                </div>

                <div className="bar-row">
                  <div className="bar-label">
                    <span>生命 HP</span>
                    <span>
                      {enemy.hp} / {enemy.maxHp}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill hp" style={{ width: `${enemyHpPercent}%` }} />
                  </div>
                </div>

                <div className="badge-row">
                  {enemy.armorStacks > 0 ? (
                    <span className="badge armor">🛡️ 护甲层数 ×{enemy.armorStacks}</span>
                  ) : (
                    <span className="badge">护甲 0 层</span>
                  )}
                  {enemyHasHighSpeed && (
                    <span className="badge agility">⚡ 身法敏捷·易闪避</span>
                  )}
                  {enemy.brokenTurns > 0 && (
                    <span className="badge broken">
                      💥 破防中（+35% 易伤，剩余 {enemy.brokenTurns} 回合）
                    </span>
                  )}
                  {enemy.isCharged && <span className="badge warn">⚠️ 蓄力完成（可破甲打断）</span>}
                  {enemy.burrowed && (
                    <span className="badge warn">🕳️ 钻地中（规避单次普攻）</span>
                  )}
                  {enemy.dot && (
                    <span className="badge debuff">
                      🧪 酸液腐蚀 {enemy.dot.damagePerTurn}/回合（剩余 {enemy.dot.remainingTurns} 回合）
                    </span>
                  )}
                </div>

                <div className="enemy-trait-strip">
                  <strong>魔物特性</strong>
                  <span>
                    {enemyHasHighSpeed
                      ? '身法敏捷，常规物理攻击可能被闪避（可尝试必中技如「疾风连射」、法术或破防后攻击）；残血有概率逃跑。'
                      : currentMonsterData.mechanicSummary}
                  </span>
                </div>

                {/* 敌人下回合意图预告 */}
                {combatState.nextEnemyIntent && (
                  <div
                    className={`intent-box ${
                      combatState.nextEnemyIntent.type === 'BUFF_ARMOR' ||
                      combatState.nextEnemyIntent.type === 'BURROW'
                        ? 'safe'
                        : ''
                    }`}
                  >
                    <div className="intent-title">
                      <span className="intent-label-text">
                        📌 下回合意图：{combatState.nextEnemyIntent.label}
                      </span>
                      <span className="intent-type-badge">
                        [{INTENT_TYPE_LABELS[combatState.nextEnemyIntent.type] ?? combatState.nextEnemyIntent.type}]
                      </span>
                    </div>
                    <div className="intent-summary">{combatState.nextEnemyIntent.summaryText}</div>
                  </div>
                )}
              </div>
            </div>

            {/* 行动按钮 / 结算横幅 */}
            <div style={{ marginTop: 12 }}>
              {combatState.status === 'ONGOING' ? (
                <>
                  {player.chanting ? (
                    <div className="actions-grid">
                      <button
                        type="button"
                        className="skill-btn chant-release"
                        onClick={() => dispatchAction({ type: 'RELEASE_CHANT' })}
                      >
                        <div className="skill-btn-head">
                          <span>✨ 释放咏唱：{player.chanting.skillName}</span>
                          <span className="skill-cost">优先结算</span>
                        </div>
                        <div className="skill-desc">
                          蓄力已完成，本回合优先于敌方行动释放并削减 2 层护甲。
                        </div>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="control-row" style={{ marginBottom: 8 }}>
                        <label style={{ fontSize: 12, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={preferReagent}
                            onChange={(e) => setPreferReagent(e.target.checked)}
                            style={{ marginRight: 6 }}
                          />
                          释放 [附魔] 技能时优先消耗试炼试剂免星素（岩蜥酸囊 ×
                          {player.reagents['mat_lizard_acid_sac'] ?? 0}，发光星苔 ×
                          {player.reagents['mat_glowing_starmoss'] ?? 0}）
                        </label>
                      </div>
                      <div className="actions-grid">
                        {classSkills.map((skill) => {
                          const canUseReagent =
                            preferReagent &&
                            Boolean(skill.optionalReagent) &&
                            (player.reagents[skill.optionalReagent!.materialId] ?? 0) >=
                              skill.optionalReagent!.qty;
                          const action: CombatAction = {
                            type: 'USE_SKILL',
                            skillId: skill.id,
                            useReagent: canUseReagent,
                          };
                          const check = canExecuteAction(combatState, action);
                          const reagentName = skill.optionalReagent
                            ? getMaterialById(skill.optionalReagent.materialId).name
                            : null;

                          return (
                            <button
                              key={skill.id}
                              type="button"
                              disabled={!check.ok}
                              className="skill-btn"
                              onClick={() => dispatchAction(action)}
                              title={check.ok ? skill.description : check.reason}
                            >
                              <div className="skill-btn-head">
                                <span>
                                  {skill.name}{' '}
                                  {skill.tags.map((t) => TAG_LABELS[t]).join('')}
                                </span>
                                <span className="skill-cost">
                                  {canUseReagent && reagentName
                                    ? `耗 ${reagentName}×1`
                                    : skill.etherCost > 0
                                      ? `耗 ${skill.etherCost} 星素`
                                      : `+${skill.etherGain} 星素`}
                                </span>
                              </div>
                              <div className="skill-desc">{skill.description}</div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* 消耗品栏 */}
                  <div className="consumable-bar">
                    {CONSUMABLES_DATA.map((cons) => {
                      const count = player.consumables[cons.id] ?? 0;
                      const action: CombatAction = {
                        type: 'USE_CONSUMABLE',
                        consumableId: cons.id,
                      };
                      const check = canExecuteAction(combatState, action);
                      return (
                        <button
                          key={cons.id}
                          type="button"
                          disabled={!check.ok}
                          className="secondary-btn"
                          onClick={() => dispatchAction(action)}
                          title={cons.description}
                        >
                          🧪 {cons.name}（剩余 {count}）—{' '}
                          {cons.effect.type === 'HEAL_HP'
                            ? `回血 +${cons.effect.amount}`
                            : `回星素 +${cons.effect.amount}`}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div
                  className={`outcome-banner ${
                    combatState.status === 'VICTORY'
                      ? 'victory'
                      : combatState.status === 'DEFEAT'
                        ? 'defeat'
                        : 'fled'
                  }`}
                >
                  {combatState.status === 'VICTORY' && (
                    <>
                      <strong>
                        🏆 战斗胜利！击败了 {enemy.name}
                        {combatState.triggeredBreakKill ? '（触发破防击杀，Slot B 已移除空槽！）' : ''}
                      </strong>
                      <div>
                        本场累计破防次数：{combatState.totalBreaksTriggered}，右侧已自动结算 Slot A / B / C 掉落并刷新保底计数。
                      </div>
                    </>
                  )}
                  {combatState.status === 'DEFEAT' && combatState.defeatRescue && (
                    <>
                      <strong>💀 战败救援结算（星环公会拖回灰棘堡）</strong>
                      <div>{combatState.defeatRescue.summary}</div>
                      <div>
                        铜币：{combatState.defeatRescue.copperBefore} →{' '}
                        <strong>{combatState.defeatRescue.copperAfter}</strong>（扣除{' '}
                        {combatState.defeatRescue.copperLost} 铜币，向下取整）；城镇恢复至 HP{' '}
                        {combatState.defeatRescue.restoredHp} / 星素{' '}
                        {combatState.defeatRescue.restoredEther}；装备与背包材料完好保留。
                      </div>
                    </>
                  )}
                  {combatState.status === 'ENEMY_FLED' && (
                    <>
                      <strong>💨 {enemy.name} 残血逃跑了！</strong>
                      <div>未触发战利品掉落，亦无战败惩罚。</div>
                    </>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => startOrResetBattle(true)}
                    >
                      再战一场（延续 RNG 与保底计数）
                    </button>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => startOrResetBattle(false)}
                    >
                      按当前 Seed 重打本场
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 逐回合中文战报 */}
          <section className="panel">
            <div className="panel-title">
              <span>📜 逐回合中文战报（共 {combatState.log.length} 条事实事件）</span>
            </div>
            <div className="log-list">
              {[...combatState.log].reverse().map((ev, idx) => (
                <div key={`${ev.turn}-${ev.type}-${idx}`} className={`log-item ${getLogClass(ev)}`}>
                  <span className="log-turn">[第 {ev.turn} 回合]</span>
                  <span>{ev.message}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 右侧：本场掉落 + 保底计数器面板 */}
        <aside className="loot-column">
          <section className="panel">
            <div className="panel-title">
              <span>🎁 本场三层掉落结果</span>
              {lastLoot && (
                <span className="muted">
                  +{lastLoot.expReward} EXP / +{lastLoot.copperReward} 铜币
                </span>
              )}
            </div>

            {lastLoot ? (
              <div className="loot-list">
                <div className="muted" style={{ fontSize: 12 }}>
                  来源：{lastLoot.monsterName}
                  {lastLoot.slotBEmptyRemoved ? ' ｜ ⚡ 破防击杀：Slot B 已移除空槽权重' : ''}
                  {lastLoot.slotBRolledEmpty ? ' ｜ Slot B 本次轮空' : ''}
                </div>

                {lastLoot.drops.map((drop, idx) => (
                  <div key={`${drop.slot}-${drop.materialId}-${idx}`} className="loot-row">
                    <div>
                      <span className={`slot-tag ${drop.slot}`}>Slot {drop.slot}</span>{' '}
                      <strong>{drop.materialName}</strong> ×{drop.qty}{' '}
                      <span className="muted">({drop.rarityLabel})</span>
                    </div>
                    {drop.triggeredPity && <span className="badge enchant">保底必出！</span>}
                  </div>
                ))}

                {lastLoot.slotCDetails.length > 0 && (
                  <div style={{ marginTop: 4, fontSize: 11 }} className="muted">
                    {lastLoot.slotCDetails.map((detail) => (
                      <div key={detail.materialId}>
                        Slot C 判定「{detail.materialName}」（基础 {Math.round(detail.baseChance * 100)}
                        %）：{detail.dropped ? (detail.triggeredPity ? '触发保底必出' : '概率命中') : '未命中'}，保底{' '}
                        {detail.pityBefore}/{detail.pityThreshold} → {detail.pityAfter}/{detail.pityThreshold}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 12 }}>
                击败当前魔物后，这里将按 Slot A（必掉）/ Slot B（权重池）/ Slot C（独立稀有+保底）展示明细。
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-title">
              <span>🎯 累计保底计数器面板（Slot C）</span>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setPityTracker(createPityTracker());
                  setKillCounts({});
                  setLastLoot(null);
                }}
              >
                清空计数
              </button>
            </div>

            <div className="pity-list">
              {pityRows.map((row) => {
                const percent = Math.min(100, Math.round((row.pityCount / row.pityThreshold) * 100));
                return (
                  <div
                    key={`${row.monsterId}-${row.materialId}`}
                    className={`pity-item ${row.guaranteedNext ? 'guaranteed' : ''}`}
                  >
                    <div className="pity-head">
                      <span>
                        <strong>{row.monsterName}</strong> → {row.materialName}
                      </span>
                      <span className="muted">
                        已击杀 {killCounts[row.monsterId] ?? 0} 次
                      </span>
                    </div>
                    <div className="bar-label">
                      <span>
                        基础概率 {Math.round(row.baseChance * 100)}%
                        {row.guaranteedNext ? ' · 🔥 下一次必出保底！' : ''}
                      </span>
                      <strong>
                        {row.pityCount} / {row.pityThreshold}
                      </strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill pity" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="helper-box">
              <div className="muted">
                验收快捷工具（调用与实战完全相同的 <code>resolveLoot</code> 引擎）：
              </div>
              <label style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={simBreakKill}
                  onChange={(e) => setSimBreakKill(e.target.checked)}
                  style={{ marginRight: 6 }}
                />
                模拟破防击杀（移除 Slot B 空槽）
              </label>
              <button type="button" className="secondary-btn" onClick={handleQuickLootSim}>
                模拟击杀 1 次「{selectedMonster.name}」并结算三层掉落
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
