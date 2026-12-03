import type { MonsterData, MonsterIntent } from '../types.ts';
import type { EnemyCombatState, EnemyIntentPreview, PlayerCombatState } from './types.ts';

export const CORRODED_DEF_RATIO = 0.65;
export const LOW_DEF_TARGET_THRESHOLD = 8;
export const LOW_DEF_BONUS_MULTIPLIER = 1.15;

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
