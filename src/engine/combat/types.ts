import type { RngState } from '../rng.ts';
import type {
  ClassPassive,
  CombatRolledModifiers,
  EquipmentInstance,
  FactEvent,
  MonsterIntentType,
  SkillDomainEffect,
  SkillEnchantEffect,
} from '../types.ts';

export type CombatStatus = 'ONGOING' | 'VICTORY' | 'DEFEAT' | 'ENEMY_FLED';

export interface ActiveChant {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
}

export interface ActiveEnchant {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly effect: SkillEnchantEffect;
  readonly justApplied: boolean;
}

export interface ActiveCounterStance {
  readonly skillId: string;
  readonly skillName: string;
  readonly damageReduction: number;
  readonly counterMultiplier: number;
}

export interface ActiveDomain {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly effect: SkillDomainEffect;
}

export interface ActiveConstruct {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly damageMultiplier: number;
}

export interface ActiveDot {
  readonly sourceSkillId: string;
  readonly sourceName: string;
  readonly damagePerTurn: number;
  readonly remainingTurns: number;
}

export interface PlayerCombatState {
  readonly classId: string;
  readonly className: string;
  readonly level: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly ether: number;
  readonly maxEther: number;
  readonly shield: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
  readonly etherRegenPerTurn: number;
  readonly copper: number;
  readonly equippedIds: readonly string[];
  readonly affixIds: readonly string[];
  readonly rolledModifiers?: CombatRolledModifiers;
  readonly passives: readonly ClassPassive[];
  readonly consumables: Readonly<Record<string, number>>;
  readonly reagents: Readonly<Record<string, number>>;
  readonly chanting: ActiveChant | null;
  readonly enchant: ActiveEnchant | null;
  readonly counterStance: ActiveCounterStance | null;
  readonly corrodedTurns: number;
  readonly corrodedJustApplied: boolean;
  readonly acidResistCharges: number;
  readonly openingCritAvailable: boolean;
  readonly rescueCostDiscountRatio?: number;
}

export interface EnemyCombatState {
  readonly monsterId: string;
  readonly name: string;
  readonly nicheLabel: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly def: number;
  readonly spd: number;
  readonly armorStacks: number;
  readonly initialArmorStacks: number;
  readonly brokenTurns: number;
  readonly brokenJustApplied: boolean;
  readonly burrowed: boolean;
  readonly isCharged: boolean;
  readonly chargedInterruptible: boolean;
  readonly dot: ActiveDot | null;
  readonly intentIndex: number;
  readonly intentUseCounts?: Readonly<Record<string, number>>;
  readonly intentCooldowns?: Readonly<Record<string, number>>;
  readonly fled?: boolean;
  readonly wasBreakKilled?: boolean;
}

export interface EnemyIntentPreview {
  readonly intentId: string;
  readonly label: string;
  readonly type: MonsterIntentType;
  readonly estimatedDamage: number | null;
  readonly isPhysical: boolean;
  readonly armorGain: number | null;
  readonly healAmount: number | null;
  readonly debuff: string | null;
  readonly interruptible: boolean;
  readonly fleeWarning: boolean;
  readonly summaryText: string;
}

export interface DefeatRescueOutcome {
  readonly rescueFactionId: string;
  readonly returnNodeId: string;
  readonly copperBefore: number;
  readonly copperLost: number;
  readonly copperAfter: number;
  readonly restoredHp: number;
  readonly restoredEther: number;
  readonly lostEquipment: false;
  readonly lostInventoryMaterials: false;
  readonly summary: string;
}

export interface CombatState {
  readonly turn: number;
  readonly status: CombatStatus;
  readonly player: PlayerCombatState;
  readonly enemy: EnemyCombatState;
  readonly enemies?: readonly EnemyCombatState[];
  readonly nextEnemyIntent: EnemyIntentPreview | null;
  readonly nextEnemyIntents?: readonly (EnemyIntentPreview | null)[];
  readonly selectedTargetIndex?: number;
  readonly companionId?: string | null;
  readonly activeDomain: ActiveDomain | null;
  readonly activeConstruct?: ActiveConstruct | null;
  readonly triggeredBreakKill: boolean;
  readonly totalBreaksTriggered: number;
  readonly defeatRescue: DefeatRescueOutcome | null;
  readonly isNightAmbush?: boolean;
  readonly log: readonly FactEvent[];
}

export type CombatAction =
  | {
      readonly type: 'USE_SKILL';
      readonly skillId: string;
      readonly useReagent?: boolean;
      readonly targetIndex?: number;
    }
  | {
      readonly type: 'RELEASE_CHANT';
      readonly targetIndex?: number;
    }
  | {
      readonly type: 'USE_CONSUMABLE';
      readonly consumableId: string;
    };

export interface CreateCombatConfig {
  readonly classId: string;
  readonly level: number;
  readonly monsterId: string;
  readonly extraMonsterIds?: readonly string[];
  readonly companionId?: string | null;
  readonly equippedIds?: readonly string[];
  readonly equippedInstances?: readonly EquipmentInstance[];
  readonly initialCopper?: number;
  readonly initialHp?: number;
  readonly initialEther?: number;
  readonly initialShield?: number;
  readonly consumables?: Readonly<Record<string, number>>;
  readonly reagents?: Readonly<Record<string, number>>;
  readonly rescueCostDiscountRatio?: number;
  readonly isNightAmbush?: boolean;
  readonly isFatigued?: boolean;
}

export interface CombatStepResult {
  readonly state: CombatState;
  readonly rng: RngState;
  readonly events: readonly FactEvent[];
}

export interface ActionValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface SkillOutcomePreview {
  readonly skillId: string;
  readonly isDamageSkill: boolean;
  readonly isChantStart: boolean;
  readonly isCounterStance: boolean;
  readonly isSupportOnly: boolean;
  readonly hitCount: number;
  readonly minDamage: number;
  readonly maxDamage: number;
  readonly critMinDamage: number;
  readonly critMaxDamage: number;
  readonly guaranteedCrit: boolean;
  readonly armorBreakDelta: number;
  readonly willTriggerBreak: boolean;
  readonly willInterruptCharge: boolean;
  readonly guaranteedHit: boolean;
  readonly canBeEvaded: boolean;
  readonly countersBurrow: boolean;
  readonly willKillMin: boolean;
  readonly willKillMax: boolean;
  readonly shieldGain: number;
  readonly etherNetDelta: number;
  readonly noteTag: string | null;
}
