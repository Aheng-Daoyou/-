import {
  COMBAT_RULES_DATA,
  computePlayerStats,
  getClassById,
  getCompanionById,
  getConsumableById,
  getMaterialById,
  getMonsterById,
  getSkillById,
} from '../data.ts';
import {
  nextRangeFloat,
  rollChance,
  type RngState,
} from '../rng.ts';
import type {
  CombatRulesData,
  FactEvent,
  MonsterData,
  SkillData,
} from '../types.ts';
import {
  buildEnemyIntentPreview,
  getCurrentEnemyIntent,
  getEffectivePlayerDef,
  isFleeWarningActive,
  isPhysicalIntent,
  LOW_DEF_BONUS_MULTIPLIER,
  LOW_DEF_TARGET_THRESHOLD,
} from './intent.ts';
import type {
  ActionValidationResult,
  ActiveChant,
  ActiveConstruct,
  ActiveCounterStance,
  ActiveDomain,
  ActiveDot,
  ActiveEnchant,
  CombatAction,
  CombatState,
  CombatStepResult,
  CreateCombatConfig,
  DefeatRescueOutcome,
  EnemyCombatState,
  PlayerCombatState,
} from './types.ts';

const DAMAGE_VARIANCE_MIN = 0.95;
const DAMAGE_VARIANCE_MAX = 1.05;
const BASE_CRIT_CHANCE = 0.05;
const OPENING_CRIT_BONUS = 0.25;
const CRIT_MULTIPLIER = 1.5;
const ARMOR_STACK_PHYSICAL_MITIGATION = 0.12;
const MAX_ARMOR_PHYSICAL_MITIGATION = 0.48;
const HIGH_SPEED_EVADE_CHANCE = 0.2;
const HARE_FLEE_CHANCE = 0.5;
const CHANT_SHIELD_AFFIX_VALUE = 15;
const COUNTER_FORTIFY_REDUCTION_BONUS = 0.2;
const MAX_COUNTER_REDUCTION = 0.85;
const OPENING_SPD_BONUS = 10;
const VANGUARD_BASE_SHIELD_DEF_RATIO = 0.8;
const VANGUARD_MIN_SHIELD = 20;
const VANGUARD_COUNTER_SHIELD_MIN = 15;

interface MutablePlayer extends Omit<PlayerCombatState, 'consumables' | 'reagents'> {
  hp: number;
  ether: number;
  shield: number;
  consumables: Record<string, number>;
  reagents: Record<string, number>;
  chanting: ActiveChant | null;
  enchant: ActiveEnchant | null;
  counterStance: ActiveCounterStance | null;
  corrodedTurns: number;
  corrodedJustApplied: boolean;
  acidResistCharges: number;
  openingCritAvailable: boolean;
}

interface MutableEnemy extends EnemyCombatState {
  hp: number;
  armorStacks: number;
  brokenTurns: number;
  brokenJustApplied: boolean;
  burrowed: boolean;
  isCharged: boolean;
  chargedInterruptible: boolean;
  dot: ActiveDot | null;
  intentIndex: number;
}

function clonePlayer(player: PlayerCombatState): MutablePlayer {
  return {
    ...player,
    consumables: { ...player.consumables },
    reagents: { ...player.reagents },
    chanting: player.chanting ? { ...player.chanting } : null,
    enchant: player.enchant ? { ...player.enchant } : null,
    counterStance: player.counterStance ? { ...player.counterStance } : null,
  };
}

function cloneEnemy(enemy: EnemyCombatState): MutableEnemy {
  return {
    ...enemy,
    dot: enemy.dot ? { ...enemy.dot } : null,
  };
}

function hasAffix(player: PlayerCombatState, affixId: string): boolean {
  return player.affixIds.includes(affixId);
}

function isBasicAttackSkill(skill: SkillData): boolean {
  return skill.etherCost === 0 && skill.damageType !== 'NONE';
}

function advanceIntentIndex(currentIndex: number, step: number, patternLength: number): number {
  return ((currentIndex + step) % patternLength + patternLength) % patternLength;
}

/**
 * 依据 data/entities/combat_rules.json 计算战败后的星环公会救援结算。
 */
export function resolveDefeatRescue(
  playerCopper: number,
  maxHp: number,
  maxEther: number,
  rules: CombatRulesData = COMBAT_RULES_DATA,
  rescueCostDiscountRatio = 0,
): DefeatRescueOutcome {
  const penalty = rules.defeatPenalty;
  const safeCopper = Math.max(0, Math.floor(playerCopper));
  const discount = Math.max(0, Math.min(0.8, rescueCostDiscountRatio));
  const rawLoss = safeCopper * penalty.copperLossRatio * (1 - discount);
  const copperLost =
    penalty.copperLossRounding === 'FLOOR' ? Math.floor(rawLoss) : Math.round(rawLoss);

  return {
    rescueFactionId: penalty.rescueFactionId,
    returnNodeId: penalty.returnNodeId,
    copperBefore: safeCopper,
    copperLost,
    copperAfter: Math.max(0, safeCopper - copperLost),
    restoredHp: Math.max(1, Math.floor(maxHp * penalty.restoreHpRatio)),
    restoredEther: Math.floor(maxEther * penalty.restoreEtherRatio),
    lostEquipment: penalty.loseEquipment,
    lostInventoryMaterials: penalty.loseInventoryMaterials,
    summary: penalty.summary,
  };
}

/**
 * 创建初始战斗状态（纯函数，读取 data/ JSON 数据）。
 */
function buildEnemyCombatUnit(monster: MonsterData): EnemyCombatState {
  return {
    monsterId: monster.id,
    name: monster.name,
    nicheLabel: monster.nicheLabel,
    hp: monster.stats.hp,
    maxHp: monster.stats.hp,
    atk: monster.stats.atk,
    def: monster.stats.def,
    spd: monster.stats.spd,
    armorStacks: monster.initialArmorStacks,
    initialArmorStacks: monster.initialArmorStacks,
    brokenTurns: 0,
    brokenJustApplied: false,
    burrowed: false,
    isCharged: false,
    chargedInterruptible: false,
    dot: null,
    intentIndex: 0,
  };
}

export function createCombatState(config: CreateCombatConfig): CombatState {
  const cls = getClassById(config.classId);
  const monster = getMonsterById(config.monsterId);
  const computed = computePlayerStats(config.classId, config.level, config.equippedIds ?? []);

  const maxHp = computed.maxHp;
  const maxEther = computed.maxEther;
  const startHp =
    config.initialHp !== undefined ? Math.max(1, Math.min(maxHp, Math.floor(config.initialHp))) : maxHp;
  const startEther =
    config.initialEther !== undefined
      ? Math.max(0, Math.min(maxEther, Math.floor(config.initialEther)))
      : maxEther;

  const defaultConsumables: Record<string, number> = config.consumables
    ? { ...config.consumables }
    : {
        cons_hemostatic_salve: 3,
        cons_starmoss_vial: 3,
      };

  const defaultReagents: Record<string, number> = config.reagents ? { ...config.reagents } : {};

  const startShield =
    config.initialShield !== undefined
      ? Math.max(0, Math.floor(config.initialShield))
      : cls.id === 'class_vanguard_knight'
        ? Math.max(VANGUARD_MIN_SHIELD, Math.round(computed.def * VANGUARD_BASE_SHIELD_DEF_RATIO))
        : 0;

  const player: PlayerCombatState = {
    classId: cls.id,
    className: cls.name,
    level: Math.floor(config.level),
    hp: startHp,
    maxHp,
    ether: startEther,
    maxEther,
    shield: startShield,
    atk: computed.atk,
    matk: computed.matk,
    def: computed.def,
    spd: computed.spd,
    etherRegenPerTurn: computed.etherRegenPerTurn,
    copper: Math.max(0, Math.floor(config.initialCopper ?? 200)),
    equippedIds: computed.equippedItems.map((e) => e.itemId),
    affixIds: [...computed.affixIds],
    passives: [...computed.passives],
    consumables: defaultConsumables,
    reagents: defaultReagents,
    chanting: null,
    enchant: null,
    counterStance: null,
    corrodedTurns: 0,
    corrodedJustApplied: false,
    acidResistCharges: computed.affixIds.includes('affix_acid_resist_once') ? 1 : 0,
    openingCritAvailable:
      computed.affixIds.includes('affix_opening_crit') ||
      computed.affixIds.includes('affix_starfall_pierce'),
    rescueCostDiscountRatio: config.rescueCostDiscountRatio ?? 0,
  };

  const primaryEnemy = buildEnemyCombatUnit(monster);
  const extraEnemies = (config.extraMonsterIds ?? []).map((id) =>
    buildEnemyCombatUnit(getMonsterById(id)),
  );
  const enemies: EnemyCombatState[] = [primaryEnemy, ...extraEnemies];
  const nextEnemyIntents = enemies.map((e) =>
    buildEnemyIntentPreview(player, e, getMonsterById(e.monsterId)),
  );
  const enemy = enemies[0];
  const nextEnemyIntent = nextEnemyIntents[0]!;

  const startMessage =
    enemies.length > 1
      ? `遭遇 ${enemies.length} 名敌手：${enemies.map((e) => `${e.name}(HP ${e.maxHp})`).join(' 与 ')}！首要目标下回合意图：${nextEnemyIntent.label}。`
      : `遭遇 ${monster.name}（${monster.nicheLabel}，HP ${monster.stats.hp}${monster.initialArmorStacks > 0 ? `，护甲 ${monster.initialArmorStacks} 层` : ''}）！下回合意图：${nextEnemyIntent.label}。`;

  const startEvent: FactEvent = {
    turn: 1,
    type: 'COMBAT_STARTED',
    actor: 'SYSTEM',
    message: startMessage,
    payload: {
      classId: player.classId,
      level: player.level,
      monsterId: monster.id,
      enemyIds: enemies.map((e) => e.monsterId),
      initialArmorStacks: monster.initialArmorStacks,
      nextIntentId: nextEnemyIntent.intentId,
    },
  };

  return {
    turn: 1,
    status: 'ONGOING',
    player,
    enemy,
    enemies,
    activeDomain: null,
    activeConstruct: null,
    nextEnemyIntent,
    nextEnemyIntents,
    selectedTargetIndex: 0,
    companionId: config.companionId ?? null,
    triggeredBreakKill: false,
    totalBreaksTriggered: 0,
    defeatRescue: null,
    log: [startEvent],
  };
}

/**
 * 校验某动作在当前战斗状态下是否合法。
 */
export function canExecuteAction(state: CombatState, action: CombatAction): ActionValidationResult {
  if (state.status !== 'ONGOING') {
    return { ok: false, reason: '战斗已经结束。' };
  }

  if (state.player.chanting) {
    if (action.type === 'RELEASE_CHANT') {
      return { ok: true };
    }
    if (action.type === 'USE_SKILL' && action.skillId === state.player.chanting.skillId) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: `正在咏唱「${state.player.chanting.skillName}」，本回合需释放咏唱。`,
    };
  }

  if (action.type === 'RELEASE_CHANT') {
    return { ok: false, reason: '当前没有可释放的咏唱技能。' };
  }

  if (action.type === 'USE_CONSUMABLE') {
    const consumable = getConsumableById(action.consumableId);
    if (!consumable.usableInCombat) {
      return { ok: false, reason: `「${consumable.name}」无法在战斗中使用。` };
    }
    const count = state.player.consumables[action.consumableId] ?? 0;
    if (count <= 0) {
      return { ok: false, reason: `「${consumable.name}」库存不足。` };
    }
    return { ok: true };
  }

  const cls = getClassById(state.player.classId);
  if (!cls.skillIds.includes(action.skillId)) {
    return { ok: false, reason: `当前职业「${cls.name}」未掌握该技能。` };
  }
  const skill = getSkillById(action.skillId);

  if (skill.consumesShieldAsTrueDamage && state.player.shield <= 0) {
    return {
      ok: false,
      reason: '当前护盾值为 0，无法发动「铁壁突进」（开启「迎击架势」触发反击可凝聚铁壁护盾）。',
    };
  }

  if (action.useReagent && skill.optionalReagent) {
    const available = state.player.reagents[skill.optionalReagent.materialId] ?? 0;
    if (available < skill.optionalReagent.qty) {
      const mat = getMaterialById(skill.optionalReagent.materialId);
      return { ok: false, reason: `附魔试剂「${mat.name}」数量不足。` };
    }
    return { ok: true };
  }

  if (state.player.ether < skill.etherCost) {
    return {
      ok: false,
      reason: `星素不足（需要 ${skill.etherCost}，当前 ${state.player.ether}）。`,
    };
  }

  return { ok: true };
}

/**
 * 纯函数执行一个完整战斗回合：(State, Action, RNG) -> (NewState, NextRng, FactEvents)。
 */
export function resolveCombatTurn(
  state: CombatState,
  action: CombatAction,
  rng: RngState,
  rules: CombatRulesData = COMBAT_RULES_DATA,
): CombatStepResult {
  const validation = canExecuteAction(state, action);
  if (!validation.ok) {
    throw new Error(validation.reason ?? 'Invalid combat action');
  }

  const enemies: MutableEnemy[] =
    state.enemies && state.enemies.length > 1
      ? state.enemies.map((e) => cloneEnemy(e))
      : [cloneEnemy(state.enemy)];
  let targetIdx =
    (action.type === 'USE_SKILL' || action.type === 'RELEASE_CHANT') &&
    action.targetIndex !== undefined
      ? Math.max(0, Math.min(enemies.length - 1, Math.floor(action.targetIndex)))
      : Math.max(0, Math.min(enemies.length - 1, state.selectedTargetIndex ?? 0));
  if (enemies[targetIdx] && enemies[targetIdx].hp <= 0) {
    const aliveIdx = enemies.findIndex((e) => e.hp > 0);
    if (aliveIdx >= 0) targetIdx = aliveIdx;
  }

  let activeIdx = targetIdx;
  let enemy = enemies[activeIdx]!;
  let monster = getMonsterById(enemy.monsterId);
  const selectEnemyContext = (idx: number) => {
    activeIdx = idx;
    enemy = enemies[idx]!;
    monster = getMonsterById(enemy.monsterId);
  };

  const turn = state.turn;
  const player = clonePlayer(state.player);
  let activeDomain: ActiveDomain | null = state.activeDomain ? { ...state.activeDomain } : null;
  let activeConstruct: ActiveConstruct | null = state.activeConstruct
    ? { ...state.activeConstruct }
    : null;
  let status = state.status;
  let triggeredBreakKill = state.triggeredBreakKill;
  let totalBreaksTriggered = state.totalBreaksTriggered;
  let defeatRescue = state.defeatRescue;
  let currentRng = rng;
  const events: FactEvent[] = [];

  const enemyActedFlags = enemies.map(() => false);
  const enemyInterruptedFlags = enemies.map(() => false);
  const fallenNotified = enemies.map((e) => e.hp <= 0);

  const pushEvent = (event: Omit<FactEvent, 'turn'>) => {
    events.push({ turn, ...event });
  };

  const applyArmorBreakToEnemy = (breakAmount: number, sourceName: string): boolean => {
    if (breakAmount <= 0 || enemy.armorStacks <= 0) {
      return false;
    }

    const before = enemy.armorStacks;
    const after = Math.max(0, before - breakAmount);
    enemy.armorStacks = after;

    pushEvent({
      type: 'ARMOR_REDUCED',
      actor: 'PLAYER',
      message: `${sourceName} 削减了 ${enemy.name} ${before - after} 层护甲（剩余 ${after} 层）。`,
      payload: {
        sourceName,
        reduced: before - after,
        armorBefore: before,
        armorAfter: after,
      },
    });

    if (before > 0 && after === 0) {
      enemy.brokenTurns = rules.armorBreak.brokenDurationTurns;
      enemy.brokenJustApplied = true;
      totalBreaksTriggered += 1;

      pushEvent({
        type: 'ARMOR_BROKEN',
        actor: 'PLAYER',
        message: `💥 护甲归零！${enemy.name} 陷入「破防」状态（持续 ${rules.armorBreak.brokenDurationTurns} 回合，受到伤害 +${Math.round(rules.armorBreak.brokenBonusDamageRatio * 100)}%）！`,
        payload: {
          monsterId: enemy.monsterId,
          brokenDurationTurns: rules.armorBreak.brokenDurationTurns,
          bonusDamageRatio: rules.armorBreak.brokenBonusDamageRatio,
        },
      });

      if (rules.armorBreak.interruptsEnemyCharge) {
        const currentIntent = getCurrentEnemyIntent(enemy, monster);
        if (enemy.isCharged && enemy.chargedInterruptible) {
          enemy.isCharged = false;
          enemy.chargedInterruptible = false;
          if (!enemyActedFlags[activeIdx]) {
            // 敌方上回合蓄力完成，本回合原本要释放蓄力大招 -> 立即打断并跳过
            enemyInterruptedFlags[activeIdx] = true;
            enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
            pushEvent({
              type: 'ENEMY_CHARGE_INTERRUPTED',
              actor: 'PLAYER',
              message: `⚡ 破防打断了 ${enemy.name} 的蓄力招式「${currentIntent.label}」！`,
              payload: {
                interruptedIntentId: currentIntent.id,
                interruptedIntentLabel: currentIntent.label,
              },
            });
          } else {
            // 敌方本回合刚刚蓄力 -> 清除蓄力并跳过下回合的大招
            const upcomingRelease = getCurrentEnemyIntent(enemy, monster);
            enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
            pushEvent({
              type: 'ENEMY_CHARGE_INTERRUPTED',
              actor: 'PLAYER',
              message: `⚡ 破防震散了 ${enemy.name} 的蓄力，取消了「${upcomingRelease.label}」！`,
              payload: {
                interruptedIntentId: upcomingRelease.id,
                interruptedIntentLabel: upcomingRelease.label,
              },
            });
          }
        } else if (
          !enemyActedFlags[activeIdx] &&
          currentIntent.type === 'CHARGE' &&
          (currentIntent.interruptible ?? true)
        ) {
          enemyInterruptedFlags[activeIdx] = true;
          enemy.isCharged = false;
          enemy.chargedInterruptible = false;
          // 跳过 CHARGE 及其紧随其后的释放招式（如果存在）
          const nextIdx = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
          const nextIntent = monster.intentPattern[nextIdx];
          const skipSteps =
            nextIntent &&
            (nextIntent.type === 'HEAL' ||
              nextIntent.type === 'HEAVY_ATTACK' ||
              nextIntent.type === 'DEBUFF_ATTACK')
              ? 2
              : 1;
          enemy.intentIndex = advanceIntentIndex(
            enemy.intentIndex,
            skipSteps,
            monster.intentPattern.length,
          );
          pushEvent({
            type: 'ENEMY_CHARGE_INTERRUPTED',
            actor: 'PLAYER',
            message: `⚡ 破防直接打断了 ${enemy.name} 的蓄力意图「${currentIntent.label}」！`,
            payload: {
              interruptedIntentId: currentIntent.id,
              interruptedIntentLabel: currentIntent.label,
            },
          });
        }
      }

      return true;
    }

    return false;
  };

  const checkEnemyDefeated = (brokeOnThisHit: boolean) => {
    if (enemy.hp <= 0 && status === 'ONGOING') {
      enemy.hp = 0;
      const allDead = enemies.every((e) => e.hp <= 0);
      if (allDead) {
        status = 'VICTORY';
        triggeredBreakKill = brokeOnThisHit || enemy.brokenTurns > 0;
        const defeatedNames = enemies.map((e) => e.name).join(' 与 ');
        pushEvent({
          type: 'COMBAT_VICTORY',
          actor: 'SYSTEM',
          message: `🏆 击败了 ${defeatedNames}！${triggeredBreakKill ? '（触发「破防击杀」，Slot B 移除空槽！）' : ''}`,
          payload: {
            monsterId: enemy.monsterId,
            monsterIds: enemies.map((e) => e.monsterId),
            triggeredBreakKill,
            totalBreaksTriggered,
            turns: turn,
          },
        });
      } else if (!fallenNotified[activeIdx]) {
        fallenNotified[activeIdx] = true;
        pushEvent({
          type: 'DAMAGE_DEALT',
          actor: 'SYSTEM',
          message: `💀 ${enemy.name} 已被击倒！继续应对剩余敌手！`,
          payload: { monsterId: enemy.monsterId, targetDefeated: true, targetIndex: activeIdx },
        });
      }
    }
  };

  const resolvePlayerHitOnEnemy = (
    skill: SkillData,
    options: {
      isCounter?: boolean;
      overrideMultiplier?: number;
      overrideArmorBreak?: number;
      hitIndex?: number;
      totalHits?: number;
    } = {},
  ) => {
    if (enemy.hp <= 0 || status !== 'ONGOING') {
      return;
    }

    const isCounter = options.isCounter ?? false;
    const isBasic = !isCounter && isBasicAttackSkill(skill);
    const hasActiveEnchant = player.enchant !== null;

    // 1. 噬矿地鼠钻地规避检查：仅规避未附魔的普通物理攻击；法术/真实伤害/附魔攻击/破甲技能可克制
    if (enemy.burrowed) {
      const canBypassBurrow =
        skill.damageType === 'MAGICAL' ||
        skill.damageType === 'TRUE' ||
        hasActiveEnchant ||
        skill.tags.includes('ARMOR_BREAK') ||
        !isBasic;

      if (!canBypassBurrow) {
        enemy.burrowed = false;
        pushEvent({
          type: 'ATTACK_EVADED',
          actor: 'ENEMY',
          message: `${enemy.name} 钻在矿渣下规避了「${skill.name}」，并趁机钻出地面！（可用 [附魔]、[领域] 或法术克制）`,
          payload: {
            reason: 'BURROW',
            skillId: skill.id,
          },
        });
        return;
      } else {
        enemy.burrowed = false;
        pushEvent({
          type: 'ENEMY_EMERGED',
          actor: 'PLAYER',
          message: `「${skill.name}」有效克制了钻地状态，将 ${enemy.name} 逼出矿渣！`,
          payload: {
            reason: hasActiveEnchant ? 'ENCHANT_COUNTER' : 'SKILL_COUNTER',
            skillId: skill.id,
          },
        });
      }
    }

    // 2. 长耳岩兔高敏捷闪避判定（疾风连射 guaranteedHitLowArmor / 法术 / 真实伤害 / 破防 必中）
    if (
      monster.traits.includes('HIGH_SPEED') &&
      skill.damageType === 'PHYSICAL' &&
      !skill.guaranteedHitLowArmor &&
      enemy.brokenTurns <= 0
    ) {
      const [evaded, nextRng] = rollChance(currentRng, HIGH_SPEED_EVADE_CHANCE);
      currentRng = nextRng;
      if (evaded) {
        pushEvent({
          type: 'ATTACK_EVADED',
          actor: 'ENEMY',
          message: `💨 ${enemy.name} 身法敏捷，闪避了本次「${skill.name}」！（目标为高敏捷魔物，可尝试必中/高命中技能如「疾风连射」、法术/真实伤害，或破防后攻击）`,
          payload: {
            reason: 'HIGH_SPEED',
            skillId: skill.id,
          },
        });
        return;
      }
    }

    // 3. 计算破甲层数
    let armorBreakAmount = options.overrideArmorBreak ?? (skill.armorBreak ?? 0);
    if (
      !isCounter &&
      skill.tags.includes('ARMOR_BREAK') &&
      (hasAffix(player, 'affix_extra_armor_break') || hasAffix(player, 'affix_starsteel_bastion'))
    ) {
      armorBreakAmount += 1;
    }
    if (
      !isCounter &&
      skill.tags.includes('ARMOR_BREAK') &&
      hasAffix(player, 'affix_starsteel_bastion') &&
      (options.hitIndex ?? 0) === 0
    ) {
      player.shield += 10;
      pushEvent({
        type: 'SHIELD_GAINED',
        actor: 'PLAYER',
        message: `🛡️ 「星钢破阵大剑」共鸣，凝聚 10 点铁壁护盾（当前护盾 ${player.shield}）。`,
        payload: { amount: 10, shieldAfter: player.shield, source: 'affix_starsteel_bastion' },
      });
    }
    if (isBasic && player.enchant?.effect.basicAttackArmorBreak) {
      armorBreakAmount += player.enchant.effect.basicAttackArmorBreak;
    }

    // 4. 计算伤害
    const wasAlreadyBroken = enemy.brokenTurns > 0;
    let finalDamage = 0;
    let isCrit = false;
    let consumedShield = 0;

    if (skill.consumesShieldAsTrueDamage) {
      consumedShield = Math.max(0, player.shield);
      finalDamage = Math.max(1, consumedShield);
      player.shield = 0;
    } else if (skill.damageType === 'TRUE') {
      const mult = options.overrideMultiplier ?? skill.powerMultiplier ?? 1.0;
      finalDamage = Math.max(1, Math.round(player.atk * mult));
    } else {
      const mult = options.overrideMultiplier ?? skill.powerMultiplier ?? 1.0;
      const offenseStat = skill.damageType === 'MAGICAL' ? player.matk : player.atk;

      let defReduction = 0;
      if (skill.damageType === 'MAGICAL') {
        const magicDefFactor = skill.ignoresPhysicalArmor ? 0.25 : 0.35;
        defReduction = enemy.def * magicDefFactor;
      } else {
        const extraIgnore =
          skill.tags.includes('ARMOR_BREAK') && hasAffix(player, 'affix_starfall_pierce') ? 0.25 : 0;
        const effectiveIgnore = Math.min(1, (skill.ignoreDefRatio ?? 0) + extraIgnore);
        const effectiveEnemyDef = enemy.def * (1 - effectiveIgnore);
        defReduction = effectiveEnemyDef * 0.5;
      }

      let base = Math.max(1, offenseStat * mult - defReduction);

      // 物理攻击受未破防护甲层数减伤；法术（ignoresPhysicalArmor）无视护甲减伤
      if (skill.damageType === 'PHYSICAL' && enemy.armorStacks > 0 && !skill.ignoresPhysicalArmor) {
        const armorMitigation = Math.min(
          MAX_ARMOR_PHYSICAL_MITIGATION,
          enemy.armorStacks * ARMOR_STACK_PHYSICAL_MITIGATION,
        );
        base *= 1 - armorMitigation;
      }

      // 目标处于破防状态：受 combat_rules.json brokenBonusDamageRatio (+35%) 易伤
      const hasPredatorMark = player.passives.some((p) => p.id === 'passive_predator_mark');
      if (wasAlreadyBroken) {
        base *= 1 + rules.armorBreak.brokenBonusDamageRatio;
        if (skill.brokenTargetBonusRatio) {
          base *= 1 + skill.brokenTargetBonusRatio;
        }
        if (hasPredatorMark) {
          base *= 1.2;
        }
      }

      // 暴击判定（豺筋短弓/星陨反曲弓首击 +25% 暴击率；星影追猎者对破防目标 +25% 暴击率）
      let critChance = BASE_CRIT_CHANCE;
      if (player.openingCritAvailable && turn === 1) {
        critChance += OPENING_CRIT_BONUS;
        player.openingCritAvailable = false;
      }
      if (wasAlreadyBroken && hasPredatorMark) {
        critChance += 0.25;
      }
      const [critHit, rngAfterCrit] = rollChance(currentRng, critChance);
      currentRng = rngAfterCrit;
      if (critHit) {
        isCrit = true;
        base *= CRIT_MULTIPLIER;
      }

      // 确定性 RNG 浮动（0.95 ~ 1.05）
      const [variance, rngAfterVar] = nextRangeFloat(
        currentRng,
        DAMAGE_VARIANCE_MIN,
        DAMAGE_VARIANCE_MAX,
      );
      currentRng = rngAfterVar;

      finalDamage = Math.max(1, Math.round(base * variance));
    }

    enemy.hp = Math.max(0, enemy.hp - finalDamage);

    const hitSuffix =
      options.totalHits && options.totalHits > 1
        ? `（第 ${(options.hitIndex ?? 0) + 1}/${options.totalHits} 击）`
        : '';

    const damageMessage = skill.consumesShieldAsTrueDamage
      ? `🛡️ 「${skill.name}」消耗自身 ${consumedShield} 点护盾，对 ${enemy.name} 造成 ${finalDamage} 点真实破甲伤害！`
      : `${isCounter ? '反击' : '「' + skill.name + '」'}${hitSuffix} 对 ${enemy.name} 造成 ${finalDamage} 点${skill.damageType === 'MAGICAL' ? '法术' : skill.damageType === 'TRUE' ? '真实' : '物理'}伤害${isCrit ? '（暴击！）' : ''}${wasAlreadyBroken ? '（破防易伤）' : ''}。`;

    pushEvent({
      type: 'DAMAGE_DEALT',
      actor: 'PLAYER',
      message: damageMessage,
      payload: {
        skillId: skill.id,
        damage: finalDamage,
        damageType: skill.damageType,
        isCrit,
        isCounter,
        wasBroken: wasAlreadyBroken,
        enemyHpAfter: enemy.hp,
        ...(skill.consumesShieldAsTrueDamage
          ? { consumedShield, playerShieldAfter: player.shield }
          : {}),
      },
    });

    // 5. 结算破甲（只在最后一次命中或每次技能命中时结算：多段技能若带 armorBreak 只在第一段结算）
    let brokeOnThisHit = false;
    if (armorBreakAmount > 0 && (options.hitIndex ?? 0) === 0) {
      const passiveCounterName = player.passives.find(
        (p) => p.trigger === 'ON_COUNTER_SUCCESS',
      )?.name;
      brokeOnThisHit = applyArmorBreakToEnemy(
        armorBreakAmount,
        isCounter
          ? passiveCounterName
            ? `「${passiveCounterName}」（反击）`
            : `${skill.name}（反击）`
          : `「${skill.name}」`,
      );
    }

    // 6. 附魔附加效果（星苔回能 / 酸液涂箭持续腐蚀 DoT）
    if (player.enchant && !isCounter && (options.hitIndex ?? 0) === 0) {
      if (isBasic && player.enchant.effect.basicAttackEtherRestore) {
        const gain = player.enchant.effect.basicAttackEtherRestore;
        const beforeEther = player.ether;
        player.ether = Math.min(player.maxEther, player.ether + gain);
        const actualGain = player.ether - beforeEther;
        if (actualGain > 0) {
          pushEvent({
            type: 'ETHER_CHANGED',
            actor: 'PLAYER',
            message: `「${player.enchant.skillName}」共鸣回复了 ${actualGain} 点星素。`,
            payload: { delta: actualGain, etherAfter: player.ether, source: player.enchant.skillId },
          });
        }
      }
      if (
        player.enchant.effect.applyDotDamage &&
        player.enchant.effect.applyDotTurns &&
        enemy.hp > 0
      ) {
        enemy.dot = {
          sourceSkillId: player.enchant.skillId,
          sourceName: player.enchant.skillName,
          damagePerTurn: player.enchant.effect.applyDotDamage,
          remainingTurns: player.enchant.effect.applyDotTurns,
        };
        pushEvent({
          type: 'DEBUFF_APPLIED',
          actor: 'PLAYER',
          message: `「${player.enchant.skillName}」使 ${enemy.name} 陷入腐蚀掉血（每回合 ${enemy.dot.damagePerTurn} 伤害，持续 ${enemy.dot.remainingTurns} 回合）。`,
          payload: {
            target: 'ENEMY',
            debuff: 'ACID_DOT',
            damagePerTurn: enemy.dot.damagePerTurn,
            duration: enemy.dot.remainingTurns,
          },
        });
      }
    }

    checkEnemyDefeated(brokeOnThisHit);
  };

  const executePlayerAction = () => {
    if (status !== 'ONGOING') {
      return;
    }

    // A. 释放已完成的咏唱
    if (action.type === 'RELEASE_CHANT' || player.chanting) {
      const chant = player.chanting!;
      const skill = getSkillById(chant.skillId);
      player.chanting = null;

      pushEvent({
        type: 'CHANT_RELEASED',
        actor: 'PLAYER',
        message: `✨ 咏唱完成！优先释放「${skill.name}」！`,
        payload: {
          skillId: skill.id,
          skillName: skill.name,
        },
      });

      const hits = skill.hitCount ?? 1;
      const targets = skill.aoe
        ? enemies.map((_, idx) => idx).filter((idx) => enemies[idx].hp > 0)
        : [targetIdx];
      for (const tIdx of targets) {
        selectEnemyContext(tIdx);
        for (let i = 0; i < hits; i += 1) {
          resolvePlayerHitOnEnemy(skill, { hitIndex: i, totalHits: hits });
          if (status !== 'ONGOING') break;
        }
        if (status !== 'ONGOING') break;
      }
      const nextAlive = enemies.findIndex((e) => e.hp > 0);
      if (nextAlive >= 0) selectEnemyContext(nextAlive);
      return;
    }

    // B. 使用消耗品
    if (action.type === 'USE_CONSUMABLE') {
      const consumable = getConsumableById(action.consumableId);
      player.consumables[consumable.id] = Math.max(0, (player.consumables[consumable.id] ?? 0) - 1);

      if (consumable.effect.type === 'HEAL_HP') {
        const before = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + consumable.effect.amount);
        const healed = player.hp - before;
        pushEvent({
          type: 'CONSUMABLE_USED',
          actor: 'PLAYER',
          message: `使用了「${consumable.name}」，恢复了 ${healed} 点生命值（当前 ${player.hp}/${player.maxHp}）。`,
          payload: {
            consumableId: consumable.id,
            effectType: consumable.effect.type,
            amount: healed,
            hpAfter: player.hp,
          },
        });
      } else if (consumable.effect.type === 'RESTORE_ETHER') {
        const before = player.ether;
        player.ether = Math.min(player.maxEther, player.ether + consumable.effect.amount);
        const restored = player.ether - before;
        pushEvent({
          type: 'CONSUMABLE_USED',
          actor: 'PLAYER',
          message: `饮用了「${consumable.name}」，回复了 ${restored} 点星素（当前 ${player.ether}/${player.maxEther}）。`,
          payload: {
            consumableId: consumable.id,
            effectType: consumable.effect.type,
            amount: restored,
            etherAfter: player.ether,
          },
        });
      }
      return;
    }

    // C. 释放技能
    const skill = getSkillById(action.skillId);
    const usedReagent = Boolean(action.useReagent && skill.optionalReagent);
    if (usedReagent && skill.optionalReagent) {
      const matId = skill.optionalReagent.materialId;
      player.reagents[matId] = Math.max(0, (player.reagents[matId] ?? 0) - skill.optionalReagent.qty);
    } else if (skill.etherCost > 0) {
      player.ether = Math.max(0, player.ether - skill.etherCost);
    }

    if (skill.etherGain > 0) {
      player.ether = Math.min(player.maxEther, player.ether + skill.etherGain);
    }

    pushEvent({
      type: 'SKILL_USED',
      actor: 'PLAYER',
      message: `${player.className} 使用了「${skill.name}」${usedReagent ? '（消耗附魔试剂，免星素）' : skill.etherCost > 0 ? `（消耗 ${skill.etherCost} 星素）` : skill.etherGain > 0 ? `（回复 ${skill.etherGain} 星素）` : ''}。`,
      payload: {
        skillId: skill.id,
        skillName: skill.name,
        tags: [...skill.tags],
        etherCost: usedReagent ? 0 : skill.etherCost,
        etherGain: skill.etherGain,
        usedReagent,
      },
    });

    // 1. [咏唱] 技能：本回合进入蓄力态，下回合释放
    if (skill.tags.includes('CHANT') && (skill.chantTurns ?? 1) > 0) {
      player.chanting = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: skill.chantTurns ?? 1,
      };
      pushEvent({
        type: 'CHANT_STARTED',
        actor: 'PLAYER',
        message: `🔮 开始咏唱「${skill.name}」，蓄力 ${player.chanting.remainingTurns} 回合（期间受重击有 ${Math.round(rules.chant.interruptChanceOnHeavyHit * 100)}% 概率被打断）。`,
        payload: {
          skillId: skill.id,
          chantTurns: player.chanting.remainingTurns,
        },
      });

      if (hasAffix(player, 'affix_chant_shield') || hasAffix(player, 'affix_conduit_overcharge')) {
        const shieldAmt = hasAffix(player, 'affix_conduit_overcharge') ? 20 : CHANT_SHIELD_AFFIX_VALUE;
        player.shield += shieldAmt;
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'PLAYER',
          message: `法杖共鸣触发，咏唱时获得 ${shieldAmt} 点临时护盾（当前护盾 ${player.shield}）。`,
          payload: {
            amount: shieldAmt,
            shieldAfter: player.shield,
            source: hasAffix(player, 'affix_conduit_overcharge')
              ? 'affix_conduit_overcharge'
              : 'affix_chant_shield',
          },
        });
      }
      return;
    }

    // 2. [反击] 技能：进入本回合反击架势
    if (skill.tags.includes('COUNTER')) {
      const baseReduction = skill.stanceDamageReduction ?? 0.35;
      const bonusReduction = hasAffix(player, 'affix_counter_fortify')
        ? COUNTER_FORTIFY_REDUCTION_BONUS
        : 0;
      const totalReduction = Math.min(MAX_COUNTER_REDUCTION, baseReduction + bonusReduction);
      player.counterStance = {
        skillId: skill.id,
        skillName: skill.name,
        damageReduction: totalReduction,
        counterMultiplier: skill.powerMultiplier ?? 1.1,
      };
      pushEvent({
        type: 'COUNTER_STANCE_ENTERED',
        actor: 'PLAYER',
        message: `🛡️ 进入「${skill.name}」：本回合受物理攻击减伤 ${Math.round(totalReduction * 100)}%，并在受击后立刻免费还击！`,
        payload: {
          skillId: skill.id,
          damageReduction: totalReduction,
          counterMultiplier: player.counterStance.counterMultiplier,
        },
      });
      return;
    }

    // 3. [附魔] 技能：赋予武器持续效果（受棘角共鸣护符 +1 回合加成）
    if (skill.tags.includes('ENCHANT') && skill.enchantEffect) {
      const baseDuration = skill.enchantDurationTurns ?? rules.enchant.defaultDurationTurns;
      const extended = hasAffix(player, 'affix_enchant_extend') ? 1 : 0;
      const totalDuration = baseDuration + extended;
      player.enchant = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: totalDuration,
        effect: skill.enchantEffect,
        justApplied: true,
      };
      pushEvent({
        type: 'ENCHANT_APPLIED',
        actor: 'PLAYER',
        message: `✨ 武器附魔「${skill.name}」生效，持续 ${totalDuration} 回合${extended > 0 ? '（棘角共鸣护符 +1 回合）' : ''}！`,
        payload: {
          skillId: skill.id,
          duration: totalDuration,
          effect: skill.enchantEffect,
        },
      });
      return;
    }

    // 4. [领域] 技能：同时仅存 1 个领域（互斥覆盖），持续 3 回合
    if (skill.tags.includes('DOMAIN') && skill.domainEffect) {
      const duration = skill.domainDurationTurns ?? rules.domain.defaultDurationTurns;
      const previousDomain = activeDomain;
      activeDomain = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: duration,
        effect: skill.domainEffect,
      };

      if (previousDomain && rules.domain.maxActiveDomains <= 1) {
        pushEvent({
          type: 'DOMAIN_REPLACED',
          actor: 'DOMAIN',
          message: `🌐 领域互斥覆盖：「${skill.name}」顶替了原有领域「${previousDomain.skillName}」（持续 ${duration} 回合）！`,
          payload: {
            previousSkillId: previousDomain.skillId,
            previousSkillName: previousDomain.skillName,
            newSkillId: skill.id,
            newSkillName: skill.name,
            duration,
          },
        });
      } else {
        pushEvent({
          type: 'DOMAIN_ACTIVATED',
          actor: 'DOMAIN',
          message: `🌐 展开领域「${skill.name}」，持续 ${duration} 回合！`,
          payload: {
            skillId: skill.id,
            skillName: skill.name,
            duration,
          },
        });
      }

      // 护盾类领域在展开当回合立刻提供首回合护盾
      if (skill.domainEffect.turnStartShieldGain) {
        const gain = skill.domainEffect.turnStartShieldGain;
        player.shield += gain;
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'DOMAIN',
          message: `「${skill.name}」为己方注入 ${gain} 点星素护盾（当前护盾 ${player.shield}）。`,
          payload: {
            amount: gain,
            shieldAfter: player.shield,
            source: skill.id,
          },
        });
      }
      return;
    }

    // 4b. [构装] 技能：部署持续炮台，每回合结束时自动轰击目标
    if (skill.tags.includes('CONSTRUCT')) {
      const duration = skill.constructDurationTurns ?? 3;
      const mult = skill.constructDamageMultiplier ?? 0.75;
      const deployShield = skill.constructDeployShield ?? 0;
      activeConstruct = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: duration,
        damageMultiplier: mult,
      };
      if (deployShield > 0) {
        player.shield += deployShield;
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'PLAYER',
          message: `🛡️ 部署「${skill.name}」同时展开 ${deployShield} 点星素护盾（当前护盾 ${player.shield}）。`,
          payload: { amount: deployShield, shieldAfter: player.shield, source: skill.id },
        });
      }
      pushEvent({
        type: 'CONSTRUCT_DEPLOYED',
        actor: 'PLAYER',
        message: `⚙️ 「${skill.name}」已架设就绪，将在未来 ${duration} 个回合自动开火追击！`,
        payload: { skillId: skill.id, duration, damageMultiplier: mult },
      });
      return;
    }

    // 5. 直接攻击类技能（含多段与群体 AOE）
    const hitCount = skill.hitCount ?? 1;
    const targets = skill.aoe
      ? enemies.map((_, idx) => idx).filter((idx) => enemies[idx].hp > 0)
      : [targetIdx];
    for (const tIdx of targets) {
      selectEnemyContext(tIdx);
      for (let i = 0; i < hitCount; i += 1) {
        resolvePlayerHitOnEnemy(skill, { hitIndex: i, totalHits: hitCount });
        if (status !== 'ONGOING') {
          break;
        }
      }
      if (status !== 'ONGOING') break;
    }
    const nextAlive = enemies.findIndex((e) => e.hp > 0);
    if (nextAlive >= 0) selectEnemyContext(nextAlive);
  };

  const executeSingleEnemyTurn = () => {
    if (status !== 'ONGOING' || enemy.hp <= 0 || enemyInterruptedFlags[activeIdx]) {
      return;
    }

    enemyActedFlags[activeIdx] = true;

    // 1. 长耳岩兔残血逃跑判定
    if (isFleeWarningActive(enemy, monster)) {
      const [fled, nextRng] = rollChance(currentRng, HARE_FLEE_CHANCE);
      currentRng = nextRng;
      if (fled) {
        status = 'ENEMY_FLED';
        pushEvent({
          type: 'ENEMY_FLED',
          actor: 'ENEMY',
          message: `💨 ${enemy.name} 见伤势过重，一个折返窜入岩缝逃跑了！`,
          payload: {
            monsterId: enemy.monsterId,
            hpRemaining: enemy.hp,
          },
        });
        return;
      }
    }

    const intent = getCurrentEnemyIntent(enemy, monster);

    // 若上回合钻地且本回合非钻地，则破土现身
    if (enemy.burrowed && intent.type !== 'BURROW') {
      enemy.burrowed = false;
      pushEvent({
        type: 'ENEMY_EMERGED',
        actor: 'ENEMY',
        message: `${enemy.name} 从矿渣中钻出地面准备行动。`,
        payload: { monsterId: enemy.monsterId },
      });
    }

    // 2. 活跃领域在敌方行动时触发（如「灰棘陷阵」固定 12 点真实伤害，克制钻地目标）
    if (activeDomain?.effect.enemyActionFixedDamage) {
      const domainDmg = activeDomain.effect.enemyActionFixedDamage;
      enemy.hp = Math.max(0, enemy.hp - domainDmg);
      pushEvent({
        type: 'DOMAIN_TICK',
        actor: 'DOMAIN',
        message: `🌿 领域「${activeDomain.skillName}」刺伤行动中的 ${enemy.name}，造成 ${domainDmg} 点真实伤害！`,
        payload: {
          domainSkillId: activeDomain.skillId,
          damage: domainDmg,
          enemyHpAfter: enemy.hp,
        },
      });
      checkEnemyDefeated(false);
      if (status !== 'ONGOING') {
        return;
      }
    }

    // 3. 结算意图
    switch (intent.type) {
      case 'CHARGE': {
        enemy.isCharged = true;
        enemy.chargedInterruptible = intent.interruptible ?? true;
        pushEvent({
          type: 'ENEMY_CHARGE_STARTED',
          actor: 'ENEMY',
          message: `⚠️ ${enemy.name} 正在蓄力：${intent.label}！`,
          payload: {
            intentId: intent.id,
            interruptible: enemy.chargedInterruptible,
          },
        });
        break;
      }

      case 'HEAL': {
        enemy.isCharged = false;
        enemy.chargedInterruptible = false;
        const healAmt = intent.healAmount ?? 0;
        const beforeHp = enemy.hp;
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + healAmt);
        const actualHeal = enemy.hp - beforeHp;
        pushEvent({
          type: 'HEAL_APPLIED',
          actor: 'ENEMY',
          message: `💚 ${enemy.name} 发动「${intent.label}」，恢复了 ${actualHeal} 点生命值！`,
          payload: {
            intentId: intent.id,
            healed: actualHeal,
            enemyHpAfter: enemy.hp,
          },
        });
        if (intent.armorGain && intent.armorGain > 0) {
          enemy.armorStacks += intent.armorGain;
          pushEvent({
            type: 'ARMOR_GAINED',
            actor: 'ENEMY',
            message: `${enemy.name} 额外凝结了 ${intent.armorGain} 层护甲（当前 ${enemy.armorStacks} 层）。`,
            payload: {
              armorGain: intent.armorGain,
              armorAfter: enemy.armorStacks,
            },
          });
        }
        break;
      }

      case 'BUFF_ARMOR': {
        const gain = intent.armorGain ?? 1;
        enemy.armorStacks += gain;
        pushEvent({
          type: 'ARMOR_GAINED',
          actor: 'ENEMY',
          message: `🛡️ ${enemy.name} 发动「${intent.label}」，获得 ${gain} 层护甲（当前 ${enemy.armorStacks} 层）。`,
          payload: {
            intentId: intent.id,
            armorGain: gain,
            armorAfter: enemy.armorStacks,
          },
        });
        break;
      }

      case 'BURROW': {
        enemy.burrowed = true;
        pushEvent({
          type: 'ENEMY_BURROWED',
          actor: 'ENEMY',
          message: `🕳️ ${enemy.name} 发动「${intent.label}」，钻入地下规避下一次普通攻击！`,
          payload: {
            intentId: intent.id,
          },
        });
        break;
      }

      case 'ATTACK':
      case 'HEAVY_ATTACK':
      case 'DEBUFF_ATTACK': {
        enemy.isCharged = false;
        enemy.chargedInterruptible = false;

        const effectiveDef = getEffectivePlayerDef(player);
        const multiplier = intent.damageMultiplier ?? 1.0;
        let attackPower = enemy.atk * multiplier;

        if (monster.traits.includes('TARGETS_LOW_DEF') && effectiveDef <= LOW_DEF_TARGET_THRESHOLD) {
          attackPower *= LOW_DEF_BONUS_MULTIPLIER;
        }

        const [variance, rngAfterVar] = nextRangeFloat(
          currentRng,
          DAMAGE_VARIANCE_MIN,
          DAMAGE_VARIANCE_MAX,
        );
        currentRng = rngAfterVar;

        let rawDamage = Math.max(1, Math.round((attackPower - effectiveDef * 0.5) * variance));
        const physical = isPhysicalIntent(intent);
        let reducedByCounter = false;

        if (physical && player.counterStance) {
          reducedByCounter = true;
          rawDamage = Math.max(1, Math.round(rawDamage * (1 - player.counterStance.damageReduction)));
        }

        // 先扣护盾再扣血
        const shieldAbsorbed = Math.min(player.shield, rawDamage);
        player.shield -= shieldAbsorbed;
        const hpDamage = rawDamage - shieldAbsorbed;
        player.hp = Math.max(0, player.hp - hpDamage);

        pushEvent({
          type: 'DAMAGE_DEALT',
          actor: 'ENEMY',
          message: `${enemy.name} 发动「${intent.label}」造成 ${rawDamage} 点伤害${reducedByCounter ? '（反击架势减伤）' : ''}${shieldAbsorbed > 0 ? `（护盾吸收 ${shieldAbsorbed}，生命受创 ${hpDamage}）` : ''}。`,
          payload: {
            intentId: intent.id,
            intentType: intent.type,
            rawDamage,
            shieldAbsorbed,
            hpDamage,
            reducedByCounter,
            playerHpAfter: player.hp,
            playerShieldAfter: player.shield,
          },
        });

        // 检查咏唱重击打断（受重击且造成实际生命伤害时）
        if (
          player.hp > 0 &&
          player.chanting &&
          hpDamage > 0 &&
          (intent.type === 'HEAVY_ATTACK' || hpDamage >= Math.ceil(player.maxHp * 0.25))
        ) {
          const [interrupted, rngAfterChant] = rollChance(
            currentRng,
            rules.chant.interruptChanceOnHeavyHit,
          );
          currentRng = rngAfterChant;
          if (interrupted) {
            const interruptedChant = player.chanting;
            player.chanting = null;
            pushEvent({
              type: 'CHANT_INTERRUPTED',
              actor: 'ENEMY',
              message: `💥 受到重击震荡！你的咏唱「${interruptedChant.skillName}」被打断了！`,
              payload: {
                skillId: interruptedChant.skillId,
                skillName: interruptedChant.skillName,
              },
            });
          }
        }

        // 腐蚀降防判定（赤爪岩蜥）
        const appliesCorrosion =
          intent.debuff === 'CORRODED' ||
          (monster.traits.includes('CORROSIVE_DEBUFF') && intent.type === 'ATTACK');
        if (player.hp > 0 && appliesCorrosion) {
          const duration = intent.debuff === 'CORRODED' ? 2 : 1;
          if (player.acidResistCharges > 0) {
            player.acidResistCharges -= 1;
            pushEvent({
              type: 'DEBUFF_RESISTED',
              actor: 'PLAYER',
              message: `🛡️ 「苔壳皮甲」抵御了 ${enemy.name} 的腐蚀降防效果（本场免疫次数已耗尽）！`,
              payload: {
                debuff: 'CORRODED',
                source: 'affix_acid_resist_once',
              },
            });
          } else {
            player.corrodedTurns = Math.max(player.corrodedTurns, duration);
            player.corrodedJustApplied = true;
            pushEvent({
              type: 'DEBUFF_APPLIED',
              actor: 'ENEMY',
              message: `🧪 ${enemy.name} 的酸液使你陷入「腐蚀降防」（防御 -35%，持续 ${player.corrodedTurns} 回合）！`,
              payload: {
                target: 'PLAYER',
                debuff: 'CORRODED',
                duration: player.corrodedTurns,
              },
            });
          }
        }

        // 触发 [反击] 免费还击
        if (player.hp > 0 && physical && player.counterStance) {
          const stance = player.counterStance;
          const counterSkill = getSkillById(stance.skillId);
          const counterPassives = player.passives.filter((p) => p.trigger === 'ON_COUNTER_SUCCESS');
          const counterPassiveBonus = counterPassives.reduce(
            (sum, p) => sum + (p.armorBreakBonus ?? 0),
            0,
          );
          const passiveLabel =
            counterPassives.length > 0
              ? `，触发被动「${counterPassives.map((p) => p.name).join(' / ')}」（附加 ${counterPassiveBonus} 层 [破甲]）`
              : '';

          pushEvent({
            type: 'COUNTER_TRIGGERED',
            actor: 'PLAYER',
            message: `⚔️ 「${stance.skillName}」触发！立刻对 ${enemy.name} 发动免费还击${passiveLabel}！`,
            payload: {
              skillId: stance.skillId,
              passiveArmorBreakBonus: counterPassiveBonus,
              passiveIds: counterPassives.map((p) => p.id),
            },
          });

          resolvePlayerHitOnEnemy(counterSkill, {
            isCounter: true,
            overrideMultiplier: stance.counterMultiplier,
            overrideArmorBreak: counterPassiveBonus,
          });

          // 重装破阵骑士反击成功后凝聚铁壁护盾，供下回合发动「铁壁突进」消耗转化真实破甲伤害
          if (player.classId === 'class_vanguard_knight' && player.hp > 0 && status === 'ONGOING') {
            const shieldGain = Math.max(
              VANGUARD_COUNTER_SHIELD_MIN,
              Math.round(player.def * VANGUARD_BASE_SHIELD_DEF_RATIO),
            );
            player.shield += shieldGain;
            pushEvent({
              type: 'SHIELD_GAINED',
              actor: 'PLAYER',
              message: `🛡️ 重装反击蓄势！凝聚 ${shieldGain} 点铁壁护盾（当前护盾 ${player.shield}，可用于「铁壁突进」）。`,
              payload: {
                amount: shieldGain,
                shieldAfter: player.shield,
                source: 'passive_concussive_counter',
              },
            });
          }
        }

        // 玩家战败判定 -> 星环公会救援结算
        if (player.hp <= 0 && status === 'ONGOING') {
          status = 'DEFEAT';
          defeatRescue = resolveDefeatRescue(
            player.copper,
            player.maxHp,
            player.maxEther,
            rules,
            player.rescueCostDiscountRatio ?? 0,
          );
          pushEvent({
            type: 'COMBAT_DEFEAT_RESCUE',
            actor: 'SYSTEM',
            message: `💀 你在战斗中力竭倒下……星环公会救援队将你拖回灰棘堡，扣除 ${defeatRescue.copperLost} 铜币（剩余 ${defeatRescue.copperAfter} 铜币），装备与背包材料完好无损。`,
            payload: { ...defeatRescue },
          });
        }
        break;
      }
    }

    // 推进敌人意图指针
    if (status === 'ONGOING') {
      enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
    }
  };

  const executeEnemyAction = () => {
    for (let eIdx = 0; eIdx < enemies.length; eIdx += 1) {
      if (status !== 'ONGOING') break;
      if (enemies[eIdx].hp <= 0 || enemyInterruptedFlags[eIdx]) continue;
      selectEnemyContext(eIdx);
      executeSingleEnemyTurn();
    }
    const firstAlive = enemies.findIndex((e) => e.hp > 0);
    if (firstAlive >= 0) {
      selectEnemyContext(firstAlive);
    }
  };

  // === 决定本回合行动先后手 ===
  const playerHasPriority =
    action.type === 'USE_CONSUMABLE' ||
    ((action.type === 'RELEASE_CHANT' || Boolean(player.chanting)) &&
      rules.chant.priorityOnRelease) ||
    (action.type === 'USE_SKILL' &&
      (getSkillById(action.skillId).tags.includes('COUNTER') ||
        getSkillById(action.skillId).tags.includes('DOMAIN')));

  const playerEffectiveSpd =
    player.spd + (turn === 1 && hasAffix(player, 'affix_opening_crit') ? OPENING_SPD_BONUS : 0);
  const playerGoesFirst = playerHasPriority || playerEffectiveSpd >= enemy.spd;

  if (playerGoesFirst) {
    executePlayerAction();
    if (status === 'ONGOING') {
      executeEnemyAction();
    }
  } else {
    executeEnemyAction();
    if (status === 'ONGOING') {
      executePlayerAction();
    }
  }

  // === 回合末 & 下一回合初状态结算（仅在战斗持续时） ===
  let nextTurn = turn;
  if (status === 'ONGOING' && activeConstruct && activeConstruct.remainingTurns > 0) {
    const aliveIdx = Math.max(0, enemies.findIndex((e) => e.hp > 0));
    selectEnemyContext(aliveIdx);
    const constructPassive = player.passives.find((p) => p.trigger === 'ON_CONSTRUCT_ACTIVE');
    const conduitMult = hasAffix(player, 'affix_conduit_overcharge') ? 1.25 : 1.0;
    const passiveMult = constructPassive ? 1.25 : 1.0;
    let barrageBase = Math.max(
      1,
      player.matk * activeConstruct.damageMultiplier * conduitMult * passiveMult - enemy.def * 0.25,
    );
    if (enemy.brokenTurns > 0) {
      barrageBase *= 1 + rules.armorBreak.brokenBonusDamageRatio;
    }
    const constructDmg = Math.max(1, Math.round(barrageBase));
    enemy.hp = Math.max(0, enemy.hp - constructDmg);

    pushEvent({
      type: 'CONSTRUCT_FIRED',
      actor: 'PLAYER',
      message: `⚙️ 「${activeConstruct.skillName}」自动锁定 ${enemy.name} 齐射，造成 ${constructDmg} 点星素炮火伤害！`,
      payload: {
        skillId: activeConstruct.skillId,
        damage: constructDmg,
        enemyHpAfter: enemy.hp,
      },
    });

    let brokeByConstruct = false;
    if (constructPassive?.armorBreakBonus) {
      brokeByConstruct = applyArmorBreakToEnemy(
        constructPassive.armorBreakBonus,
        constructPassive.name,
      );
    }

    checkEnemyDefeated(brokeByConstruct);
    const nextConstructTurns = activeConstruct.remainingTurns - 1;
    if (status === 'ONGOING') {
      if (nextConstructTurns <= 0) {
        pushEvent({
          type: 'CONSTRUCT_EXPIRED',
          actor: 'PLAYER',
          message: `⚙️ 「${activeConstruct.skillName}」能量耗尽，自动收起。`,
          payload: { skillId: activeConstruct.skillId },
        });
        activeConstruct = null;
      } else {
        activeConstruct = { ...activeConstruct, remainingTurns: nextConstructTurns };
      }
    }
  }

  if (status === 'ONGOING' && state.companionId) {
    const comp = getCompanionById(state.companionId);
    const fx = comp.assistEffect;
    const assistNotes: string[] = [];
    if (fx.shieldGain > 0) {
      player.shield += fx.shieldGain;
      assistNotes.push(`护盾 +${fx.shieldGain}`);
    }
    if (fx.healHp > 0) {
      const before = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + fx.healHp);
      assistNotes.push(`生命 +${player.hp - before}`);
    }
    if (fx.restoreEther > 0) {
      const before = player.ether;
      player.ether = Math.min(player.maxEther, player.ether + fx.restoreEther);
      assistNotes.push(`星素 +${player.ether - before}`);
    }
    let companionBroke = false;
    if (fx.bonusDamage > 0 || fx.armorBreak > 0) {
      const aliveIdx = Math.max(0, enemies.findIndex((e) => e.hp > 0));
      selectEnemyContext(aliveIdx);
      if (fx.bonusDamage > 0) {
        enemy.hp = Math.max(0, enemy.hp - fx.bonusDamage);
        assistNotes.push(`对 ${enemy.name} 造成 ${fx.bonusDamage} 穿刺伤害`);
      }
      if (fx.armorBreak > 0 && enemy.hp > 0) {
        companionBroke = applyArmorBreakToEnemy(fx.armorBreak, comp.name);
      }
      checkEnemyDefeated(companionBroke);
    }
    if (assistNotes.length > 0) {
      pushEvent({
        type: 'COMPANION_ASSIST',
        actor: 'PLAYER',
        message: `🤝 同行佣兵「${comp.name}」协同支援：${assistNotes.join('、')}！`,
        payload: { companionId: comp.id, notes: assistNotes },
      });
    }
  }

  if (status === 'ONGOING') {
    // 1. 敌方腐蚀 DoT 结算（遍历全部存活目标）
    for (let eIdx = 0; eIdx < enemies.length; eIdx += 1) {
      if (status !== 'ONGOING') break;
      const curEnemy = enemies[eIdx]!;
      if (curEnemy.hp <= 0 || !curEnemy.dot || curEnemy.dot.remainingTurns <= 0) continue;
      selectEnemyContext(eIdx);
      const dotDmg = enemy.dot!.damagePerTurn;
      enemy.hp = Math.max(0, enemy.hp - dotDmg);
      const nextDotTurns = enemy.dot!.remainingTurns - 1;
      pushEvent({
        type: 'DOT_TICK',
        actor: 'PLAYER',
        message: `🧪 「${enemy.dot!.sourceName}」腐蚀生效，${enemy.name} 损失 ${dotDmg} 点生命值。`,
        payload: {
          sourceSkillId: enemy.dot!.sourceSkillId,
          damage: dotDmg,
          enemyHpAfter: enemy.hp,
          remainingTurns: nextDotTurns,
        },
      });
      enemy.dot = nextDotTurns > 0 ? { ...enemy.dot!, remainingTurns: nextDotTurns } : null;
      checkEnemyDefeated(false);
    }
  }

  if (status === 'ONGOING') {
    // 2. 清除单回合反击架势
    player.counterStance = null;

    // 3. 附魔持续回合递减
    if (player.enchant) {
      if (player.enchant.justApplied) {
        player.enchant = { ...player.enchant, justApplied: false };
      } else {
        const nextRemaining = player.enchant.remainingTurns - 1;
        if (nextRemaining <= 0) {
          pushEvent({
            type: 'ENCHANT_EXPIRED',
            actor: 'PLAYER',
            message: `武器附魔「${player.enchant.skillName}」效果消散。`,
            payload: { skillId: player.enchant.skillId },
          });
          player.enchant = null;
        } else {
          player.enchant = { ...player.enchant, remainingTurns: nextRemaining };
        }
      }
    }

    // 4. 破防回合递减（遍历全部存活目标）
    for (const curEnemy of enemies) {
      if (curEnemy.hp <= 0) continue;
      if (curEnemy.brokenTurns > 0) {
        if (curEnemy.brokenJustApplied) {
          curEnemy.brokenJustApplied = false;
        } else {
          curEnemy.brokenTurns = Math.max(0, curEnemy.brokenTurns - 1);
        }
      }
    }

    // 5. 玩家腐蚀降防回合递减
    if (player.corrodedTurns > 0) {
      if (player.corrodedJustApplied) {
        player.corrodedJustApplied = false;
      } else {
        player.corrodedTurns = Math.max(0, player.corrodedTurns - 1);
      }
    }

    // 6. 推进到下一回合，处理领域与每回合星素回复
    nextTurn = turn + 1;

    if (activeDomain) {
      const nextDomainTurns = activeDomain.remainingTurns - 1;
      if (nextDomainTurns <= 0) {
        events.push({
          turn: nextTurn,
          type: 'DOMAIN_EXPIRED',
          actor: 'DOMAIN',
          message: `领域「${activeDomain.skillName}」持续时间结束，战场恢复常态。`,
          payload: { skillId: activeDomain.skillId },
        });
        activeDomain = null;
      } else {
        activeDomain = { ...activeDomain, remainingTurns: nextDomainTurns };
        if (activeDomain.effect.turnStartShieldGain) {
          const gain = activeDomain.effect.turnStartShieldGain;
          player.shield += gain;
          events.push({
            turn: nextTurn,
            type: 'DOMAIN_TICK',
            actor: 'DOMAIN',
            message: `🌐 「${activeDomain.skillName}」在第 ${nextTurn} 回合初为你恢复 ${gain} 点护盾（当前护盾 ${player.shield}）。`,
            payload: {
              domainSkillId: activeDomain.skillId,
              shieldGain: gain,
              shieldAfter: player.shield,
            },
          });
        }
      }
    }

    if (player.etherRegenPerTurn > 0 && player.ether < player.maxEther) {
      const before = player.ether;
      player.ether = Math.min(player.maxEther, player.ether + player.etherRegenPerTurn);
      const gained = player.ether - before;
      if (gained > 0) {
        events.push({
          turn: nextTurn,
          type: 'ETHER_CHANGED',
          actor: 'PLAYER',
          message: `装备共鸣在第 ${nextTurn} 回合初回复了 ${gained} 点星素。`,
          payload: { delta: gained, etherAfter: player.ether, source: 'equipment_regen' },
        });
      }
    }
  }

  const firstAliveFinal = enemies.findIndex((e) => e.hp > 0);
  const finalTargetIdx =
    firstAliveFinal >= 0
      ? enemies[targetIdx] && enemies[targetIdx].hp > 0
        ? targetIdx
        : firstAliveFinal
      : 0;
  const finalEnemy = enemies[finalTargetIdx]!;
  const nextEnemyIntents = enemies.map((e) =>
    status === 'ONGOING' && e.hp > 0
      ? buildEnemyIntentPreview(player, e, getMonsterById(e.monsterId))
      : null,
  );
  const nextEnemyIntent = nextEnemyIntents[finalTargetIdx] ?? null;

  const nextState: CombatState = {
    turn: nextTurn,
    status,
    player,
    enemy: finalEnemy,
    enemies,
    activeDomain,
    activeConstruct,
    nextEnemyIntent,
    nextEnemyIntents,
    selectedTargetIndex: finalTargetIdx,
    companionId: state.companionId ?? null,
    triggeredBreakKill,
    totalBreaksTriggered,
    defeatRescue,
    log: [...state.log, ...events],
  };

  return {
    state: nextState,
    rng: currentRng,
    events,
  };
}
