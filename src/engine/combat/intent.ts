import { COMBAT_RULES_DATA, getMonsterById, getSkillById } from '../data.ts';
import type { MonsterData, MonsterIntent } from '../types.ts';
import type {
  CombatState,
  EnemyCombatState,
  EnemyIntentPreview,
  PlayerCombatState,
  SkillOutcomePreview,
} from './types.ts';

export const CORRODED_DEF_RATIO = 0.65;
export const LOW_DEF_TARGET_THRESHOLD = 8;
export const LOW_DEF_BONUS_MULTIPLIER = 1.15;

const PREVIEW_VARIANCE_MIN = 0.95;
const PREVIEW_VARIANCE_MAX = 1.05;
const PREVIEW_CRIT_MULTIPLIER = 1.5;
const PREVIEW_ARMOR_PHYSICAL_MITIGATION = 0.12;
const PREVIEW_MAX_ARMOR_PHYSICAL_MITIGATION = 0.48;

export function getEffectivePlayerDef(player: PlayerCombatState): number {
  if (player.corrodedTurns > 0) {
    return Math.floor(player.def * CORRODED_DEF_RATIO);
  }
  return player.def;
}

export function isPhysicalIntent(intent: MonsterIntent): boolean {
  return intent.type === 'ATTACK' || intent.type === 'HEAVY_ATTACK';
}

export function applyPassiveDamageReduction(player: PlayerCombatState, rawDamage: number): number {
  // 重装破阵骑士被动「重铠威压」：持有护盾期间受到伤害额外减免
  if (player.shield > 0) {
    const shieldMit = player.passives.reduce(
      (sum, p) => sum + (p.shieldedDamageReductionRatio ?? 0),
      0,
    );
    if (shieldMit > 0) {
      rawDamage = Math.max(1, Math.round(rawDamage * (1 - Math.min(0.5, shieldMit))));
    }
  }
  // 霜鳞斗篷词缀「极北冰丝护幕」+ 装备随机词条「铁幕」减伤
  const veilMit = player.affixIds.includes('affix_frost_veil') ? 0.08 : 0;
  const rolledMit = Math.min(0.35, player.rolledModifiers?.damageReductionRatio ?? 0);
  const gearMit = Math.min(0.4, veilMit + rolledMit);
  if (gearMit > 0) {
    rawDamage = Math.max(1, Math.round(rawDamage * (1 - gearMit)));
  }
  return rawDamage;
}

export function estimateEnemyIntentDamage(
  player: PlayerCombatState,
  enemy: EnemyCombatState,
  monster: MonsterData,
  intent: MonsterIntent,
): number | null {
  if (
    intent.type !== 'ATTACK' &&
    intent.type !== 'HEAVY_ATTACK' &&
    intent.type !== 'DEBUFF_ATTACK'
  ) {
    return null;
  }

  const effectiveDef = getEffectivePlayerDef(player);
  const multiplier = intent.damageMultiplier ?? 1.0;
  let attackPower = enemy.atk * multiplier;

  if (monster.traits.includes('TARGETS_LOW_DEF') && effectiveDef <= LOW_DEF_TARGET_THRESHOLD) {
    attackPower *= LOW_DEF_BONUS_MULTIPLIER;
  }

  // 同步计入「腐毒蔓延」等腐蚀降攻被动，使意图预告与实际结算一致
  if (enemy.dot && enemy.dot.remainingTurns > 0) {
    const dotAtkRed = player.passives.reduce(
      (sum, p) => sum + (p.dotEnemyAtkReductionRatio ?? 0),
      0,
    );
    if (dotAtkRed > 0) {
      attackPower *= Math.max(0.2, 1 - dotAtkRed);
    }
  }

  const raw = Math.max(1, Math.round(attackPower - effectiveDef * 0.5));
  return applyPassiveDamageReduction(player, raw);
}

export function isFleeWarningActive(enemy: EnemyCombatState, monster: MonsterData): boolean {
  if (!monster.traits.includes('FLEE_AT_LOW_HP') || monster.fleeThresholdHpRatio === undefined) {
    return false;
  }
  return enemy.hp > 0 && enemy.hp / enemy.maxHp <= monster.fleeThresholdHpRatio;
}

function findFallbackIntent(monster: MonsterData, fallbackIntentId?: string): MonsterIntent {
  if (fallbackIntentId) {
    const found = monster.intentPattern.find((i) => i.id === fallbackIntentId);
    if (found) return found;
  }
  const firstAttack = monster.intentPattern.find((i) => i.type === 'ATTACK');
  return firstAttack ?? monster.intentPattern[0];
}

function isIntentBlockedByGuards(
  intent: MonsterIntent,
  enemy: EnemyCombatState,
  monster: MonsterData,
): boolean {
  const useCount = enemy.intentUseCounts?.[intent.id] ?? 0;
  if (intent.maxUses !== undefined && useCount >= intent.maxUses) {
    return true;
  }
  const cd = enemy.intentCooldowns?.[intent.id] ?? 0;
  if (intent.cooldownTurns !== undefined && cd > 0) {
    return true;
  }
  if (intent.hpBelowRatio !== undefined) {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    if (hpRatio > intent.hpBelowRatio) {
      return true;
    }
  }
  if (intent.type === 'BUFF_ARMOR') {
    // 破防期内禁止立即再生护甲
    if (enemy.brokenTurns > 0) {
      return true;
    }
    const cap = intent.maxArmorStacks ?? Math.max(2, monster.initialArmorStacks);
    if (enemy.armorStacks >= cap) {
      return true;
    }
  }
  return false;
}

export function getCurrentEnemyIntent(
  enemy: EnemyCombatState,
  monster: MonsterData,
): MonsterIntent {
  const len = monster.intentPattern.length;
  const index = ((enemy.intentIndex % len) + len) % len;
  const rawIntent = monster.intentPattern[index];

  if (isIntentBlockedByGuards(rawIntent, enemy, monster)) {
    return findFallbackIntent(monster, rawIntent.fallbackIntentId);
  }

  // 若当前为蓄力意图，且紧随其后的释放招式已被次数/冷却/血量条件阻断，则同步回退普攻
  if (rawIntent.type === 'CHARGE') {
    const nextIdx = (index + 1) % len;
    const nextIntent = monster.intentPattern[nextIdx];
    if (
      nextIntent &&
      (nextIntent.type === 'HEAL' || nextIntent.type === 'HEAVY_ATTACK' || nextIntent.type === 'DEBUFF_ATTACK') &&
      isIntentBlockedByGuards(nextIntent, enemy, monster)
    ) {
      return findFallbackIntent(monster, rawIntent.fallbackIntentId);
    }
  }

  return rawIntent;
}

export function buildEnemyIntentPreview(
  player: PlayerCombatState,
  enemy: EnemyCombatState,
  monster: MonsterData,
): EnemyIntentPreview {
  const intent = getCurrentEnemyIntent(enemy, monster);
  const estimatedDamage = estimateEnemyIntentDamage(player, enemy, monster, intent);
  const physical = isPhysicalIntent(intent);
  const interruptible =
    intent.type === 'CHARGE'
      ? (intent.interruptible ?? true)
      : enemy.isCharged && enemy.chargedInterruptible;
  const fleeWarning = isFleeWarningActive(enemy, monster);

  const parts: string[] = [];

  if (fleeWarning) {
    parts.push('残血警戒：行动时有概率逃跑');
  }

  switch (intent.type) {
    case 'ATTACK': {
      parts.push(`预计物理攻击 ~${estimatedDamage ?? 0} 伤害（可反击）`);
      if (monster.traits.includes('CORROSIVE_DEBUFF')) {
        parts.push('附带腐蚀降防');
      }
      break;
    }
    case 'HEAVY_ATTACK': {
      parts.push(`预计物理重击 ~${estimatedDamage ?? 0} 伤害（可反击 / 可能打断咏唱）`);
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'DEBUFF_ATTACK': {
      parts.push(`预计腐蚀攻击 ~${estimatedDamage ?? 0} 伤害`);
      if (intent.debuff === 'CORRODED') {
        parts.push('施加「腐蚀降防」');
      }
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'CHARGE': {
      parts.push('蓄力准备强力招式');
      if (interruptible) {
        parts.push('可用 [破甲] 技能打断');
      }
      break;
    }
    case 'HEAL': {
      const heal = intent.healAmount ?? 0;
      const armor = intent.armorGain ?? 0;
      parts.push(`预计回复 ${heal} HP${armor > 0 ? ` 并获得 ${armor} 层护甲` : ''}`);
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'BUFF_ARMOR': {
      parts.push(`预计凝结 +${intent.armorGain ?? 1} 层护甲`);
      break;
    }
    case 'BURROW': {
      parts.push('潜入地下，规避下一次普通物理攻击（[领域]/[附魔]/法术可克制）');
      break;
    }
  }

  return {
    intentId: intent.id,
    label: intent.label,
    type: intent.type,
    estimatedDamage,
    isPhysical: physical,
    armorGain: intent.armorGain ?? null,
    healAmount: intent.healAmount ?? null,
    debuff: intent.debuff ?? null,
    interruptible,
    fleeWarning,
    summaryText: parts.join('；'),
  };
}

/**
 * 纯函数实时预演玩家选定技能对当前锁定目标的伤害区间、削甲层数、破防/打断预判与护盾/星素净变动。
 * 公式与 src/engine/combat/engine.ts 完全同源，供战斗舞台实时显示预期血条与策略徽记。
 */
export function estimatePlayerSkillOutcome(
  combat: CombatState,
  skillId: string,
  useReagent: boolean,
  targetIndex?: number,
): SkillOutcomePreview {
  const skill = getSkillById(skillId);
  const { player } = combat;
  const enemies =
    combat.enemies && combat.enemies.length > 0 ? combat.enemies : [combat.enemy];
  let resolvedIdx =
    targetIndex !== undefined
      ? Math.max(0, Math.min(enemies.length - 1, Math.floor(targetIndex)))
      : Math.max(0, Math.min(enemies.length - 1, combat.selectedTargetIndex ?? 0));
  if (!enemies[resolvedIdx] || enemies[resolvedIdx].hp <= 0 || enemies[resolvedIdx].fled) {
    const aliveIdx = enemies.findIndex((e) => e.hp > 0 && !e.fled);
    resolvedIdx = aliveIdx >= 0 ? aliveIdx : 0;
  }
  const enemy = enemies[resolvedIdx] ?? combat.enemy;
  const monster = getMonsterById(enemy.monsterId);

  const hasAffix = (affixId: string) => player.affixIds.includes(affixId);
  const isReleasingChant = player.chanting?.skillId === skill.id;
  const isChantStart =
    !isReleasingChant && skill.tags.includes('CHANT') && (skill.chantTurns ?? 1) > 0;
  const isCounterStance = skill.tags.includes('COUNTER');
  const isEnchant = skill.tags.includes('ENCHANT');
  const isDomain = skill.tags.includes('DOMAIN');
  const isConstruct = skill.tags.includes('CONSTRUCT');

  const isBasic = skill.etherCost === 0 && skill.damageType !== 'NONE';
  const usedReagent = Boolean(
    useReagent &&
      skill.optionalReagent &&
      (player.reagents[skill.optionalReagent.materialId] ?? 0) >= skill.optionalReagent.qty,
  );

  // 1. 星素净变化
  let etherNetDelta = 0;
  if (!isReleasingChant) {
    etherNetDelta = (skill.etherGain ?? 0) - (usedReagent ? 0 : skill.etherCost);
    if (isBasic && player.enchant?.effect.basicAttackEtherRestore) {
      etherNetDelta += player.enchant.effect.basicAttackEtherRestore;
    }
  }

  // 2. 护盾获取预览
  const maxPlayerShield = Math.max(100, Math.round(player.maxHp * 0.85));
  const shieldPowerRatio = player.rolledModifiers?.shieldPowerRatio ?? 0;
  let rawShieldGain = 0;

  if (isChantStart) {
    rawShieldGain += player.passives.reduce((sum, p) => sum + (p.chantShieldBonus ?? 0), 0);
    if (hasAffix('affix_froststar_cataclysm')) rawShieldGain += 24;
    else if (hasAffix('affix_conduit_overcharge')) rawShieldGain += 20;
    else if (hasAffix('affix_chant_shield')) rawShieldGain += 15;
    if (hasAffix('affix_arcane_ward')) rawShieldGain += 14;
  } else if (isCounterStance && (skill.selfShieldDefRatio || skill.selfShieldMin)) {
    rawShieldGain += Math.max(
      skill.selfShieldMin ?? 0,
      Math.round(player.def * (skill.selfShieldDefRatio ?? 0)),
    );
  } else if (isDomain && skill.domainEffect) {
    const domainPassiveShield = player.passives.reduce(
      (sum, p) => sum + (p.domainTurnShieldGain ?? 0),
      0,
    );
    rawShieldGain += (skill.domainEffect.turnStartShieldGain ?? 0) + domainPassiveShield;
  } else if (isConstruct) {
    rawShieldGain += (skill.constructDeployShield ?? 0) + (hasAffix('affix_arcane_ward') ? 14 : 0);
  }

  const isDamageSkill =
    skill.damageType !== 'NONE' &&
    !isCounterStance &&
    !isEnchant &&
    !isDomain &&
    !isConstruct;

  if (
    isDamageSkill &&
    !isChantStart &&
    skill.tags.includes('ARMOR_BREAK') &&
    (hasAffix('affix_starsteel_bastion') || hasAffix('affix_rime_breaker'))
  ) {
    rawShieldGain += hasAffix('affix_rime_breaker') ? 14 : 10;
  }

  const boostedShield =
    rawShieldGain > 0 && shieldPowerRatio > 0
      ? Math.max(1, Math.round(rawShieldGain * (1 + shieldPowerRatio)))
      : rawShieldGain;
  const shieldGain = Math.max(0, Math.min(maxPlayerShield - player.shield, boostedShield));

  // 3. 破甲与破防/打断预判
  let rawArmorBreak = 0;
  if (isDomain && skill.domainDeployArmorBreak) {
    rawArmorBreak = skill.domainDeployArmorBreak;
  } else if (isDamageSkill) {
    rawArmorBreak = skill.armorBreak ?? 0;
    if (skill.tags.includes('ARMOR_BREAK')) {
      if (
        hasAffix('affix_extra_armor_break') ||
        hasAffix('affix_starsteel_bastion') ||
        hasAffix('affix_rime_breaker')
      ) {
        rawArmorBreak += 1;
      }
      rawArmorBreak += player.rolledModifiers?.armorBreakBonus ?? 0;
    }
    if (isBasic && player.enchant?.effect.basicAttackArmorBreak) {
      rawArmorBreak += player.enchant.effect.basicAttackArmorBreak;
    }
    if (skill.damageType === 'MAGICAL' && skill.etherCost > 0) {
      rawArmorBreak += player.passives.reduce(
        (sum, p) => sum + (p.magicBurstArmorBreakBonus ?? 0),
        0,
      );
    }
  }

  const armorBreakDelta = Math.min(enemy.armorStacks, Math.max(0, rawArmorBreak));
  const willTriggerBreak = enemy.armorStacks > 0 && rawArmorBreak >= enemy.armorStacks;
  const currentIntent = getCurrentEnemyIntent(enemy, monster);
  const enemyIsInterruptible =
    (enemy.isCharged && enemy.chargedInterruptible) ||
    (currentIntent.type === 'CHARGE' && (currentIntent.interruptible ?? true));
  const willInterruptCharge =
    !isChantStart &&
    COMBAT_RULES_DATA.armorBreak.interruptsEnemyCharge &&
    enemyIsInterruptible &&
    (willTriggerBreak || (enemy.armorStacks <= 0 && rawArmorBreak > 0));

  // 4. 伤害区间计算
  const hitCount = isDamageSkill ? (skill.hitCount ?? 1) : 1;
  let minDamage = 0;
  let maxDamage = 0;
  let critMinDamage = 0;
  let critMaxDamage = 0;
  let guaranteedCrit = false;

  if (isDamageSkill) {
    const enemyHpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    if (skill.consumesShieldAsTrueDamage) {
      const dmg = Math.max(1, Math.max(0, player.shield));
      minDamage = dmg;
      maxDamage = dmg;
      critMinDamage = dmg;
      critMaxDamage = dmg;
    } else if (skill.damageType === 'TRUE') {
      const perHit = Math.max(1, Math.round(player.atk * (skill.powerMultiplier ?? 1.0)));
      minDamage = perHit * hitCount;
      maxDamage = perHit * hitCount;
      critMinDamage = minDamage;
      critMaxDamage = maxDamage;
    } else {
      const mult = skill.powerMultiplier ?? 1.0;
      const offenseStat = skill.damageType === 'MAGICAL' ? player.matk : player.atk;

      let defReduction = 0;
      if (skill.damageType === 'MAGICAL') {
        const magicDefFactor = skill.ignoresPhysicalArmor ? 0.25 : 0.35;
        defReduction = enemy.def * magicDefFactor;
      } else {
        const extraIgnore = skill.tags.includes('ARMOR_BREAK')
          ? hasAffix('affix_glacier_snipe')
            ? 0.3
            : hasAffix('affix_starfall_pierce')
              ? 0.25
              : 0
          : 0;
        const passiveIgnore = player.passives.reduce(
          (sum, p) => sum + (p.ignoreDefBonusRatio ?? 0),
          0,
        );
        const effectiveIgnore = Math.min(1, (skill.ignoreDefRatio ?? 0) + extraIgnore + passiveIgnore);
        defReduction = enemy.def * (1 - effectiveIgnore) * 0.5;
      }

      let base = Math.max(1, offenseStat * mult - defReduction);

      if (skill.damageType === 'PHYSICAL' && enemy.armorStacks > 0 && !skill.ignoresPhysicalArmor) {
        const armorMitigation = Math.min(
          PREVIEW_MAX_ARMOR_PHYSICAL_MITIGATION,
          enemy.armorStacks * PREVIEW_ARMOR_PHYSICAL_MITIGATION,
        );
        base *= 1 - armorMitigation;
      }

      if (skill.damageType === 'PHYSICAL' && player.shield > 0) {
        const shieldDmgRatio = player.passives.reduce(
          (sum, p) => sum + (p.shieldedDamageBonusRatio ?? 0),
          0,
        );
        if (shieldDmgRatio > 0) {
          base *= 1 + shieldDmgRatio;
        }
      }

      for (const p of player.passives) {
        if (
          p.executeThresholdRatio &&
          p.executeBonusDamageRatio &&
          enemyHpRatio < p.executeThresholdRatio
        ) {
          base *= 1 + p.executeBonusDamageRatio;
        }
      }
      if (skill.damageType === 'PHYSICAL' && hasAffix('affix_crimson_edge') && enemyHpRatio < 0.5) {
        base *= 1.15;
      }

      if (skill.damageType === 'MAGICAL' && skill.etherCost > 0) {
        const magicBurstRatio = player.passives.reduce(
          (sum, p) => sum + (p.magicBurstBonusRatio ?? 0),
          0,
        );
        if (magicBurstRatio > 0) {
          base *= 1 + magicBurstRatio;
        }
        if (hasAffix('affix_froststar_cataclysm')) {
          base *= 1.15;
        }
      }
      if (skill.etherCost > 0 && hasAffix('affix_astrolabe_harmony')) {
        base *= 1.1;
      }

      if (
        skill.constructSynergyBonusRatio &&
        combat.activeConstruct &&
        combat.activeConstruct.remainingTurns > 0
      ) {
        base *= 1 + skill.constructSynergyBonusRatio;
      }

      const wasAlreadyBroken = enemy.brokenTurns > 0;
      const hasPredatorMark = player.passives.some((p) => p.id === 'passive_predator_mark');
      if (wasAlreadyBroken) {
        base *= 1 + COMBAT_RULES_DATA.armorBreak.brokenBonusDamageRatio;
        if (skill.brokenTargetBonusRatio) {
          base *= 1 + skill.brokenTargetBonusRatio;
        }
        if (hasPredatorMark) {
          base *= 1.2;
        }
        if (hasAffix('affix_rime_breaker')) {
          base *= 1.15;
        }
        const rolledBrokenBonus = player.rolledModifiers?.brokenDamageBonus ?? 0;
        if (rolledBrokenBonus > 0) {
          base *= 1 + rolledBrokenBonus;
        }
      }

      guaranteedCrit = Boolean(
        skill.executeCritThresholdRatio && enemyHpRatio < skill.executeCritThresholdRatio,
      );
      const critMult = PREVIEW_CRIT_MULTIPLIER + (player.rolledModifiers?.critDamageBonus ?? 0);

      const nonCritMin = Math.max(1, Math.round(base * PREVIEW_VARIANCE_MIN)) * hitCount;
      const nonCritMax = Math.max(1, Math.round(base * PREVIEW_VARIANCE_MAX)) * hitCount;
      critMinDamage = Math.max(1, Math.round(base * critMult * PREVIEW_VARIANCE_MIN)) * hitCount;
      critMaxDamage = Math.max(1, Math.round(base * critMult * PREVIEW_VARIANCE_MAX)) * hitCount;

      if (guaranteedCrit) {
        minDamage = critMinDamage;
        maxDamage = critMaxDamage;
      } else {
        minDamage = nonCritMin;
        maxDamage = nonCritMax;
      }
    }
  }

  const canBeEvaded =
    isDamageSkill &&
    monster.traits.includes('HIGH_SPEED') &&
    skill.damageType === 'PHYSICAL' &&
    !skill.guaranteedHitLowArmor &&
    enemy.brokenTurns <= 0;
  const guaranteedHit =
    isDamageSkill &&
    !canBeEvaded &&
    Boolean(
      skill.guaranteedHitLowArmor ||
        skill.damageType === 'MAGICAL' ||
        skill.damageType === 'TRUE' ||
        enemy.brokenTurns > 0,
    );
  const countersBurrow =
    enemy.burrowed &&
    (skill.damageType === 'MAGICAL' ||
      skill.damageType === 'TRUE' ||
      player.enchant !== null ||
      skill.tags.includes('ARMOR_BREAK') ||
      !isBasic ||
      isDomain);

  const willKillMin = isDamageSkill && !isChantStart && minDamage >= enemy.hp;
  const willKillMax = isDamageSkill && !isChantStart && maxDamage >= enemy.hp;

  const noteTag = usedReagent
    ? '试剂催化 · 免星素'
    : isChantStart
      ? '蓄力1回合后释放'
      : isCounterStance
        ? `减伤${Math.round((skill.stanceDamageReduction ?? 0.35) * 100)}%并反击`
        : isDomain
          ? '展开持续领域'
          : isConstruct
            ? '部署自动炮台'
            : isEnchant
              ? '武器附魔增益'
              : null;

  return {
    skillId: skill.id,
    isDamageSkill,
    isChantStart,
    isCounterStance,
    isSupportOnly: !isDamageSkill,
    hitCount,
    minDamage,
    maxDamage,
    critMinDamage,
    critMaxDamage,
    guaranteedCrit,
    armorBreakDelta,
    willTriggerBreak,
    willInterruptCharge,
    guaranteedHit,
    canBeEvaded,
    countersBurrow,
    willKillMin,
    willKillMax,
    shieldGain,
    etherNetDelta,
    noteTag,
  };
}
