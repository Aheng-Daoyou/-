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

  const raw = Math.max(1, Math.round(attackPower - effectiveDef * 0.5));
  return raw;
}

export function isFleeWarningActive(enemy: EnemyCombatState, monster: MonsterData): boolean {
  if (!monster.traits.includes('FLEE_AT_LOW_HP') || monster.fleeThresholdHpRatio === undefined) {
    return false;
  }
  return enemy.hp > 0 && enemy.hp / enemy.maxHp <= monster.fleeThresholdHpRatio;
}

export function getCurrentEnemyIntent(
  enemy: EnemyCombatState,
  monster: MonsterData,
): MonsterIntent {
  const index =
    ((enemy.intentIndex % monster.intentPattern.length) + monster.intentPattern.length) %
    monster.intentPattern.length;
  return monster.intentPattern[index];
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
        parts.push('可用 [破甲] 击破护甲打断');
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
