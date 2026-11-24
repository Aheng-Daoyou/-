export type SkillTag =
  | 'ARMOR_BREAK'
  | 'CHANT'
  | 'ENCHANT'
  | 'COUNTER'
  | 'CONSTRUCT'
  | 'DOMAIN';

export type DamageType = 'PHYSICAL' | 'MAGICAL' | 'TRUE' | 'NONE';

export type MonsterNiche = 'PREY' | 'PREDATOR' | 'APEX' | 'LORD';

export type MonsterIntentType =
  | 'ATTACK'
  | 'HEAVY_ATTACK'
  | 'DEBUFF_ATTACK'
  | 'CHARGE'
  | 'HEAL'
  | 'BUFF_ARMOR'
  | 'BURROW';

export interface MonsterIntent {
  readonly id: string;
  readonly type: MonsterIntentType;
  readonly label: string;
  readonly damageMultiplier?: number;
  readonly armorGain?: number;
  readonly healAmount?: number;
  readonly interruptible?: boolean;
  readonly debuff?: string;
}

export interface MonsterLootSlotAEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
}

export interface MonsterLootSlotBEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly weight: number;
}

export interface MonsterLootSlotCEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly pityThreshold: number;
}

export interface MonsterData {
  readonly id: string;
  readonly name: string;
  readonly niche: MonsterNiche;
  readonly nicheLabel: string;
  readonly regionId: string;
  readonly habitatNodeIds: readonly string[];
  readonly description: string;
  readonly stats: {
    readonly hp: number;
    readonly atk: number;
    readonly def: number;
    readonly spd: number;
  };
  readonly initialArmorStacks: number;
  readonly traits: readonly string[];
  readonly fleeThresholdHpRatio?: number;
  readonly mechanicSummary: string;
  readonly respawnCooldownDays: number;
  readonly expReward: number;
  readonly copperReward: {
    readonly min: number;
    readonly max: number;
  };
  readonly intentPattern: readonly MonsterIntent[];
  readonly loot: {
    readonly slotA: readonly MonsterLootSlotAEntry[];
    readonly slotB: {
      readonly emptyWeight: number;
      readonly entries: readonly MonsterLootSlotBEntry[];
    };
    readonly slotC: readonly MonsterLootSlotCEntry[];
  };
}

export interface SkillEnchantEffect {
  readonly basicAttackArmorBreak?: number;
  readonly applyDotDamage?: number;
  readonly applyDotTurns?: number;
  readonly basicAttackEtherRestore?: number;
}

export interface SkillDomainEffect {
  readonly enemyActionFixedDamage?: number;
  readonly turnStartShieldGain?: number;
}

export interface SkillData {
  readonly id: string;
  readonly name: string;
  readonly classId: string;
  readonly tags: readonly SkillTag[];
  readonly damageType: DamageType;
  readonly etherCost: number;
  readonly etherGain: number;
  readonly powerMultiplier?: number;
  readonly hitCount?: number;
  readonly armorBreak?: number;
  readonly brokenTargetBonusRatio?: number;
  readonly stanceDamageReduction?: number;
  readonly ignoreDefRatio?: number;
  readonly ignoresPhysicalArmor?: boolean;
  readonly guaranteedHitLowArmor?: boolean;
  readonly chantTurns?: number;
  readonly aoe?: boolean;
  readonly enchantDurationTurns?: number;
  readonly optionalReagent?: {
    readonly materialId: string;
    readonly qty: number;
  };
  readonly enchantEffect?: SkillEnchantEffect;
  readonly domainDurationTurns?: number;
  readonly domainEffect?: SkillDomainEffect;
  readonly consumesShieldAsTrueDamage?: boolean;
  readonly description: string;
}

export interface LevelGrowthEntry {
  readonly level: number;
  readonly expRequired: number;
  readonly maxHp: number;
  readonly maxEther: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
}

export interface ClassPassive {
  readonly id: string;
  readonly name: string;
  readonly trigger: string;
  readonly armorBreakBonus?: number;
  readonly description: string;
}

export interface CharacterClassData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly tier: 1 | 2;
  readonly parentClassId: string | null;
  readonly role: string;
  readonly description: string;
  readonly skillIds: readonly string[];
  readonly levelGrowth: readonly LevelGrowthEntry[];
  readonly promotionBonus: {
    readonly maxHp: number;
    readonly maxEther: number;
    readonly atk: number;
    readonly matk: number;
    readonly def: number;
    readonly spd: number;
  } | null;
  readonly passives: readonly ClassPassive[];
}

export interface CombatRulesData {
  readonly combatMode: 'TURN_BASED_WITH_INTENT_PREVIEW';
  readonly armorBreak: {
    readonly brokenBonusDamageRatio: number;
    readonly brokenDurationTurns: number;
    readonly interruptsEnemyCharge: boolean;
  };
  readonly chant: {
    readonly interruptChanceOnHeavyHit: number;
    readonly priorityOnRelease: boolean;
  };
  readonly enchant: {
    readonly defaultDurationTurns: number;
  };
  readonly domain: {
    readonly defaultDurationTurns: number;
    readonly maxActiveDomains: number;
  };
  readonly defeatPenalty: {
    readonly rescueFactionId: string;
    readonly returnNodeId: string;
    readonly copperLossRatio: number;
    readonly copperLossRounding: 'FLOOR' | 'ROUND';
    readonly loseEquipment: false;
    readonly loseInventoryMaterials: false;
    readonly restoreHpRatio: number;
    readonly restoreEtherRatio: number;
    readonly summary: string;
  };
}

export interface MaterialData {
  readonly id: string;
  readonly name: string;
  readonly rarity: 'COMMON' | 'UNCOMMON' | 'RARE' | 'RELIC';
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly basePrice: number;
  readonly originRegionId: string;
  readonly tradeGood: boolean;
  readonly enchantReagent: boolean;
  readonly description: string;
}

export interface ConsumableData {
  readonly id: string;
  readonly name: string;
  readonly rarity: 'COMMON' | 'UNCOMMON' | 'RARE';
  readonly rarityLabel: string;
  readonly basePrice: number;
  readonly sellPrice: number;
  readonly usableInCombat: boolean;
  readonly usableInExploration: boolean;
  readonly effect: {
    readonly type: 'HEAL_HP' | 'RESTORE_ETHER';
    readonly amount: number;
  };
  readonly description: string;
}

export type EquipmentSlot = 'WEAPON' | 'ARMOR' | 'ACCESSORY';

export interface EquipmentStats {
  readonly atk?: number;
  readonly matk?: number;
  readonly def?: number;
  readonly spd?: number;
  readonly maxHp?: number;
  readonly etherRegenPerTurn?: number;
}

export interface EquipmentData {
  readonly itemId: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly allowedClasses: readonly string[];
  readonly basePrice: number;
  readonly sellPrice: number;
  readonly stats: EquipmentStats;
  readonly affix: {
    readonly id: string;
    readonly description: string;
  };
}

export interface ComputedPlayerStats {
  readonly maxHp: number;
  readonly maxEther: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
  readonly etherRegenPerTurn: number;
  readonly equippedItems: readonly EquipmentData[];
  readonly affixIds: readonly string[];
  readonly passives: readonly ClassPassive[];
}

export type FactEventActor = 'PLAYER' | 'ENEMY' | 'DOMAIN' | 'SYSTEM';

export type FactEventType =
  | 'COMBAT_STARTED'
  | 'TURN_STARTED'
  | 'SKILL_USED'
  | 'DAMAGE_DEALT'
  | 'ATTACK_EVADED'
  | 'ARMOR_REDUCED'
  | 'ARMOR_BROKEN'
  | 'ENEMY_CHARGE_STARTED'
  | 'ENEMY_CHARGE_INTERRUPTED'
  | 'COUNTER_STANCE_ENTERED'
  | 'COUNTER_TRIGGERED'
  | 'CHANT_STARTED'
  | 'CHANT_INTERRUPTED'
  | 'CHANT_RELEASED'
  | 'ENCHANT_APPLIED'
  | 'ENCHANT_EXPIRED'
  | 'DOMAIN_ACTIVATED'
  | 'DOMAIN_REPLACED'
  | 'DOMAIN_TICK'
  | 'DOMAIN_EXPIRED'
  | 'SHIELD_GAINED'
  | 'ETHER_CHANGED'
  | 'HEAL_APPLIED'
  | 'ARMOR_GAINED'
  | 'DEBUFF_APPLIED'
  | 'DEBUFF_RESISTED'
  | 'DOT_TICK'
  | 'ENEMY_BURROWED'
  | 'ENEMY_EMERGED'
  | 'CONSUMABLE_USED'
  | 'ENEMY_FLED'
  | 'COMBAT_VICTORY'
  | 'COMBAT_DEFEAT_RESCUE'
  | 'LOOT_RESOLVED';

export interface FactEvent {
  readonly turn: number;
  readonly type: FactEventType;
  readonly actor: FactEventActor;
  readonly message: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
