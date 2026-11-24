import { useState } from 'react';
import {
  canExecuteAction,
  CONSUMABLES_DATA,
  getClassSkills,
  getEffectivePlayerDef,
  getMaterialById,
  getMonsterById,
  type CombatAction,
  type FactEvent,
  type MonsterData,
  type SkillTag,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import ArtSlot from '../components/ArtSlot.tsx';

const TAG_LABELS: Record<SkillTag, string> = {
  ARMOR_BREAK: '[破甲]',
  CHANT: '[咏唱]',
  ENCHANT: '[附魔]',
  COUNTER: '[反击]',
  CONSTRUCT: '[构装]',
  DOMAIN: '[领域]',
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

function getCombatLogClass(event: FactEvent): string {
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

function getEnemyTraitHint(monster: MonsterData): string {
  if (monster.traits.includes('HIGH_SPEED')) {
    return '身法敏捷，常规物理攻击可能被闪避（可尝试必中技如「疾风连射」、法术或破防后攻击）；残血有概率逃跑。';
  }
  return monster.mechanicSummary;
}

export default function CombatPanel() {
  const gameState = useGameStore((s) => s.gameState);
  const combatAction = useGameStore((s) => s.combatAction);
  const dismissCombat = useGameStore((s) => s.dismissCombat);
  const [preferReagent, setPreferReagent] = useState(false);

  if (!gameState || !gameState.activeCombat) {
    return null;
  }

  const combat = gameState.activeCombat;
  const lastLoot = gameState.lastCombatLoot;
  const { player, enemy } = combat;
  const monsterData = getMonsterById(enemy.monsterId);
  const isBossFight = monsterData.niche === 'LORD';
  const hasHighSpeed = monsterData.traits.includes('HIGH_SPEED');
  const classSkills = getClassSkills(player.classId);
  const effectivePlayerDef = getEffectivePlayerDef(player);

  const hpPct = Math.round((player.hp / Math.max(1, player.maxHp)) * 100);
  const etherPct = Math.round((player.ether / Math.max(1, player.maxEther)) * 100);
  const enemyHpPct = Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100);

  return (
    <section className="panel">
      <div className="panel-title">
        <span>
          {isBossFight ? '👑 区域领主 Boss 战' : '⚔️ 野外遭遇战'} — 第 {combat.turn} 回合
        </span>
        <span className={`pill ${isBossFight ? 'gold' : 'danger'}`}>
          {combat.status === 'ONGOING'
            ? isBossFight
              ? '领主激战中'
              : '纯回合制交锋中'
            : combat.status === 'VICTORY'
              ? isBossFight
                ? '👑 领主讨伐成功'
                : '战斗胜利'
              : combat.status === 'DEFEAT'
                ? '战败救援'
                : '魔物逃跑'}
        </span>
      </div>

      {/* 战场领域栏 */}
      <div className="domain-banner" style={{ marginBottom: 10 }}>
        {combat.activeDomain ? (
          <>
            <span>
              🌐 当前领域：<strong>{combat.activeDomain.skillName}</strong>（
              {combat.activeDomain.effect.enemyActionFixedDamage
                ? `敌方行动受 ${combat.activeDomain.effect.enemyActionFixedDamage} 点真伤`
                : `每回合初恢复 ${combat.activeDomain.effect.turnStartShieldGain ?? 0} 点护盾`}
              ）
            </span>
            <span className="badge">剩余 {combat.activeDomain.remainingTurns} 回合</span>
          </>
        ) : (
          <span className="muted">🌐 当前战场领域：无</span>
        )}
      </div>

      <div className="combatants-grid">
        {/* 我方状态 */}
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
                  {gameState.player.name} · {player.className}
                </span>
                <span className="stat-meta">Lv.{player.level}</span>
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
              <div className="bar-fill hp" style={{ width: `${hpPct}%` }} />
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
              <div className="bar-fill ether" style={{ width: `${etherPct}%` }} />
            </div>
          </div>

          <div className="badge-row">
            {player.passives.map((p) => (
              <span key={p.id} className="badge counter" title={p.description}>
                🛡️ 被动：{p.name}
              </span>
            ))}
            {player.shield > 0 && <span className="badge shield">护盾 {player.shield}</span>}
            {player.chanting && (
              <span className="badge chant">[咏唱] {player.chanting.skillName}</span>
            )}
            {player.enchant && (
              <span className="badge enchant">
                [附魔] {player.enchant.skillName}（余 {player.enchant.remainingTurns} 回合）
              </span>
            )}
            {player.counterStance && (
              <span className="badge counter">
                [反击] 减伤 {Math.round(player.counterStance.damageReduction * 100)}%
              </span>
            )}
            {player.corrodedTurns > 0 && (
              <span className="badge debuff">腐蚀降防（余 {player.corrodedTurns} 回合）</span>
            )}
            {player.acidResistCharges > 0 && (
              <span className="badge">苔壳抗蚀 ×{player.acidResistCharges}</span>
            )}
            {player.shield === 0 &&
              !player.chanting &&
              !player.enchant &&
              !player.counterStance &&
              player.corrodedTurns === 0 &&
              player.acidResistCharges === 0 && (
                <span className="muted" style={{ fontSize: 11 }}>
                  状态平稳 · 每回合初自动恢复 +{player.etherRegenPerTurn} 星素
                </span>
              )}
          </div>
        </div>

        {/* 敌方状态、特性栏与固定高度下回合意图 */}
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
              <div className="bar-fill hp" style={{ width: `${enemyHpPct}%` }} />
            </div>
          </div>

          <div className="badge-row">
            {enemy.armorStacks > 0 ? (
              <span className="badge armor">🛡️ 护甲 ×{enemy.armorStacks}</span>
            ) : (
              <span className="badge">护甲 0 层</span>
            )}
            {hasHighSpeed && (
              <span
                className="badge agility"
                title="高敏捷魔物可闪避常规物理攻击，建议改用必中技（疾风连射）、法术/真实伤害或破防后攻击"
              >
                ⚡ 身法敏捷·易闪避
              </span>
            )}
            {enemy.brokenTurns > 0 && (
              <span className="badge broken">💥 破防中（+35% 易伤）</span>
            )}
            {enemy.isCharged && <span className="badge warn">⚠️ 蓄力完成（可破甲打断）</span>}
            {enemy.burrowed && <span className="badge warn">🕳️ 钻地中</span>}
            {enemy.dot && (
              <span className="badge debuff">
                🧪 腐蚀 {enemy.dot.damagePerTurn}/回合（余 {enemy.dot.remainingTurns}）
              </span>
            )}
          </div>

          <div className="enemy-trait-strip">
            <strong>魔物特性</strong>
            <span>{getEnemyTraitHint(monsterData)}</span>
          </div>

          {combat.nextEnemyIntent && (
            <div
              className={`intent-box ${
                combat.nextEnemyIntent.type === 'BUFF_ARMOR' ||
                combat.nextEnemyIntent.type === 'BURROW'
                  ? 'safe'
                  : ''
              }`}
            >
              <div className="intent-title">
                <span className="intent-label-text">
                  📌 下回合意图：{combat.nextEnemyIntent.label}
                </span>
                <span className="intent-type-badge">
                  [{INTENT_TYPE_LABELS[combat.nextEnemyIntent.type] ?? combat.nextEnemyIntent.type}]
                </span>
              </div>
              <div className="intent-summary">{combat.nextEnemyIntent.summaryText}</div>
            </div>
          )}
        </div>
      </div>

      {/* 行动操作区或战斗结算区 */}
      <div style={{ marginTop: 12 }}>
        {combat.status === 'ONGOING' ? (
          <>
            {player.chanting ? (
              <div className="actions-grid">
                <button
                  type="button"
                  className="skill-btn chant-release"
                  onClick={() => combatAction({ type: 'RELEASE_CHANT' })}
                >
                  <div className="skill-btn-head">
                    <span>✨ 释放咏唱：{player.chanting.skillName}</span>
                    <span className="skill-cost">优先结算</span>
                  </div>
                  <div className="skill-desc">蓄力已完成，本回合优先释放并削减 2 层护甲。</div>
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
                    [附魔] 优先消耗背包试剂免星素（岩蜥酸囊 ×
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
                    const check = canExecuteAction(combat, action);
                    const reagentName = skill.optionalReagent
                      ? getMaterialById(skill.optionalReagent.materialId).name
                      : null;

                    return (
                      <button
                        key={skill.id}
                        type="button"
                        disabled={!check.ok}
                        className="skill-btn"
                        onClick={() => combatAction(action)}
                        title={check.ok ? skill.description : check.reason}
                      >
                        <div className="skill-btn-head">
                          <span>
                            {skill.name} {skill.tags.map((t) => TAG_LABELS[t]).join('')}
                          </span>
                          <span className="skill-cost">
                            {skill.consumesShieldAsTrueDamage
                              ? `耗 ${skill.etherCost} 星素 + ${player.shield} 盾`
                              : canUseReagent && reagentName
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

            <div className="consumable-bar">
              {CONSUMABLES_DATA.map((cons) => {
                const count = player.consumables[cons.id] ?? 0;
                const action: CombatAction = { type: 'USE_CONSUMABLE', consumableId: cons.id };
                const check = canExecuteAction(combat, action);
                return (
                  <button
                    key={cons.id}
                    type="button"
                    disabled={!check.ok}
                    className="secondary-btn"
                    onClick={() => combatAction(action)}
                  >
                    🧪 {cons.name}（余 {count}）—{' '}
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
              combat.status === 'VICTORY'
                ? 'victory'
                : combat.status === 'DEFEAT'
                  ? 'defeat'
                  : 'fled'
            }`}
          >
            {combat.status === 'VICTORY' && (
              <>
                <strong>
                  {isBossFight ? '👑 区域领主讨伐成功！' : '🏆 讨伐成功！'}击败了「{enemy.name}」
                  {combat.triggeredBreakKill ? '（破防击杀：Slot B 移除空槽！）' : ''}
                </strong>
                {gameState.narrative.latestVictoryNarrative && (
                  <div className="victory-chronicle">
                    {gameState.narrative.latestVictoryNarrative}
                  </div>
                )}
                {isBossFight && (
                  <div style={{ marginTop: 4 }}>
                    <span className="pill safe">
                      🌿 赤铁矿谷已进入 14 日丰饶期（采集产出 +25%，已同步至《每日生态简报》）
                    </span>
                  </div>
                )}
                {lastLoot && (
                  <div className="loot-list" style={{ marginTop: 4 }}>
                    <div style={{ fontSize: 12 }}>
                      收获：<strong className="text-gold">+{lastLoot.expReward} EXP</strong> ·{' '}
                      <strong className="text-gold">+{lastLoot.copperReward} 铜币</strong>
                    </div>
                    {lastLoot.drops.map((drop, idx) => (
                      <div key={`${drop.slot}-${drop.materialId}-${idx}`} className="loot-row">
                        <span>
                          <span className={`slot-tag ${drop.slot}`}>Slot {drop.slot}</span>{' '}
                          <strong>{drop.materialName}</strong> ×{drop.qty}
                        </span>
                        {drop.triggeredPity && <span className="badge enchant">保底必出！</span>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {combat.status === 'DEFEAT' && combat.defeatRescue && (
              <>
                <strong>💀 战败救援：星环公会救援队已将你拖回灰棘堡</strong>
                <div>{combat.defeatRescue.summary}</div>
                <div>
                  铜币：{combat.defeatRescue.copperBefore} →{' '}
                  <strong className="text-gold">{combat.defeatRescue.copperAfter}</strong>（扣除{' '}
                  {combat.defeatRescue.copperLost} 铜）；状态恢复至 HP{' '}
                  {combat.defeatRescue.restoredHp} / 星素 {combat.defeatRescue.restoredEther}
                  ，装备与背包材料完好保留。
                </div>
              </>
            )}

            {combat.status === 'ENEMY_FLED' && (
              <>
                <strong>💨 「{enemy.name}」残血逃窜了！</strong>
                <div>未获得战利品，也无战败惩罚。</div>
              </>
            )}

            <div style={{ marginTop: 6 }}>
              <button type="button" className="primary-btn" onClick={dismissCombat}>
                {combat.status === 'DEFEAT' ? '回到灰棘堡继续冒险' : '收起战报，继续探索'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 本场逐回合明细 */}
      <div style={{ marginTop: 12 }}>
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          📜 本场回合战报（{combat.log.length} 条）
        </div>
        <div className="log-list" style={{ maxHeight: 190 }}>
          {[...combat.log].reverse().map((ev, idx) => (
            <div key={`${ev.turn}-${ev.type}-${idx}`} className={`log-item ${getCombatLogClass(ev)}`}>
              <span className="log-turn">[第 {ev.turn} 回合]</span>
              <span>{ev.message}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
