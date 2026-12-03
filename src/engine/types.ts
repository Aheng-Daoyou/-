import type { CombatState } from './combat/types.ts';
import type { EcologyBriefingItem, RegionEcologyState } from './ecology/types.ts';
import type { MarketState } from './economy/types.ts';
import type { LootResult } from './loot/types.ts';
import type { PityTracker, RngState } from './rng.ts';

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
  readonly maxUses?: number;
  readonly cooldownTurns?: number;
  readonly hpBelowRatio?: number;
  readonly maxArmorStacks?: number;
  readonly fallbackIntentId?: string;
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
  readonly recommendedLevel?: number;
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
  readonly constructDurationTurns?: number;
  readonly constructDamageMultiplier?: number;
  readonly constructDeployShield?: number;
  readonly consumesShieldAsTrueDamage?: boolean;
  readonly selfShieldDefRatio?: number;
  readonly selfShieldMin?: number;
  readonly onBreakEtherGain?: number;
  readonly constructSynergyBonusRatio?: number;
  readonly constructExtendTurns?: number;
  readonly executeCritThresholdRatio?: number;
  readonly directDotDamage?: number;
  readonly directDotTurns?: number;
  readonly domainDeployArmorBreak?: number;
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
  readonly etherRegenBonus?: number;
  readonly shieldedDamageBonusRatio?: number;
  readonly shieldedDamageReductionRatio?: number;
  readonly lifestealRatio?: number;
  readonly executeThresholdRatio?: number;
  readonly executeBonusDamageRatio?: number;
  readonly flatCritBonus?: number;
  readonly ignoreDefBonusRatio?: number;
  readonly dotBonusDamage?: number;
  readonly dotEnemyAtkReductionRatio?: number;
  readonly domainDamageBonusRatio?: number;
  readonly domainTurnShieldGain?: number;
  readonly constructTurnShieldGain?: number;
  readonly constructBonusTurns?: number;
  readonly chantInterruptImmune?: boolean;
  readonly critEtherRestore?: number;
  readonly chantShieldBonus?: number;
  readonly magicBurstBonusRatio?: number;
  readonly magicBurstArmorBreakBonus?: number;
  readonly description: string;
}

export interface ClassPromotionRequirements {
  readonly minLevel: number;
  readonly factionId: string;
  readonly minReputationRank: FactionRankId;
  readonly requiredKills: readonly {
    readonly monsterId: string;
    readonly count: number;
  }[];
  readonly requiredMaterials: readonly {
    readonly materialId: string;
    readonly qty: number;
  }[];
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
  readonly promotionRequirements: ClassPromotionRequirements | null;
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

export type EquipmentRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY' | 'RELIC';

export type EquipmentSource =
  | 'STARTER'
  | 'CRAFT'
  | 'DROP'
  | 'SHOP'
  | 'MYSTERY_BOX'
  | 'CHEST'
  | 'FACTION'
  | 'MIGRATED';

export type AffixStatKey =
  | 'atk'
  | 'matk'
  | 'def'
  | 'maxHp'
  | 'spd'
  | 'maxEther'
  | 'etherRegenPerTurn'
  | 'critChanceBonus'
  | 'critDamageBonus'
  | 'armorBreakBonus'
  | 'lifestealRatio'
  | 'damageReductionRatio'
  | 'shieldPowerRatio'
  | 'brokenDamageBonus';

export interface EquipmentAffixData {
  readonly id: string;
  readonly name: string;
  readonly statKey: AffixStatKey;
  readonly valueType: 'FLAT' | 'RATIO';
  readonly allowedSlots: readonly EquipmentSlot[];
  readonly weight: number;
  readonly tiers: {
    readonly '1': readonly [number, number];
    readonly '2': readonly [number, number];
    readonly '3': readonly [number, number];
  };
  readonly descriptionTemplate: string;
}

export interface RarityTierConfig {
  readonly label: string;
  readonly colorHex: string;
  readonly statMultiplier: number;
  readonly affixCount: number;
  readonly socketCount: number;
  readonly forgingPotential: number;
  readonly greaterAffixChance: number;
  readonly salvageDust: number;
  readonly shopPriceMultiplier: number;
}

export interface RarityRulesData {
  readonly tiers: Readonly<Record<EquipmentRarity, RarityTierConfig>>;
  readonly greaterAffixMultiplier: number;
  readonly craftBaseWeights: Readonly<Partial<Record<EquipmentRarity, number>>>;
  readonly dropChanceByNiche: Readonly<Record<MonsterNiche, number>>;
  readonly dropRarityWeightsByNiche: Readonly<
    Record<MonsterNiche, Readonly<Partial<Record<EquipmentRarity, number>>>>
  >;
  readonly nightDropChanceBonus: number;
  readonly shopDailyFeaturedCount: number;
  readonly shopMysteryBoxPriceByTier: {
    readonly '1': number;
    readonly '2': number;
    readonly '3': number;
  };
  readonly shopMysteryBoxDailyLimit: number;
  readonly shopMysteryBoxWeights: Readonly<Partial<Record<EquipmentRarity, number>>>;
}

export interface RolledEquipmentAffix {
  readonly affixId: string;
  readonly name: string;
  readonly statKey: AffixStatKey;
  readonly valueType: 'FLAT' | 'RATIO';
  readonly value: number;
  readonly isGreater: boolean;
  readonly description: string;
}

export interface EquipmentInstance {
  readonly instanceId: string;
  readonly templateId: string;
  readonly rarity: EquipmentRarity;
  readonly tier: 1 | 2 | 3;
  readonly rolledAffixes: readonly RolledEquipmentAffix[];
  readonly locked: boolean;
  readonly source: EquipmentSource;
  // Phase 2 & 3 预留字段（一次落盘 v5 架构，后续无需再迁存档）
  readonly forgingPotential: number;
  readonly maxForgingPotential: number;
  readonly aspectId: string | null;
  readonly aspectValue: number | null;
  readonly maxSockets: number;
  readonly socketedCrystalIds: readonly string[];
  readonly legendaryPotential: number;
  readonly relicId: string | null;
}

export interface CombatRolledModifiers {
  readonly critChanceBonus: number;
  readonly critDamageBonus: number;
  readonly armorBreakBonus: number;
  readonly lifestealRatio: number;
  readonly damageReductionRatio: number;
  readonly shieldPowerRatio: number;
  readonly brokenDamageBonus: number;
}

export interface ShopEquipmentOffer {
  readonly offerId: string;
  readonly price: number;
  readonly sold: boolean;
  readonly instance: EquipmentInstance;
}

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

export interface RecipeIngredient {
  readonly materialId: string;
  readonly qty: number;
}

export type RecipeOutput =
  | ({
      readonly kind: 'EQUIPMENT';
      readonly qty: number;
    } & EquipmentData)
  | {
      readonly kind: 'MATERIAL';
      readonly materialId: string;
      readonly qty: number;
    }
  | {
      readonly kind: 'CONSUMABLE';
      readonly consumableId: string;
      readonly qty: number;
    };

export type RecipeCategory = 'EQUIPMENT' | 'SMELTING' | 'CONSUMABLE';

export interface RecipeData {
  readonly id: string;
  readonly name: string;
  readonly category: RecipeCategory;
  readonly station: 'blacksmith';
  readonly craftFee: number;
  readonly ingredients: readonly RecipeIngredient[];
  readonly output: RecipeOutput;
}

export interface MarketRulesData {
  readonly shopSellRatio: number;
  readonly priceMultiplierMin: number;
  readonly priceMultiplierMax: number;
  readonly maxDailyPriceChangeRatio: number;
  readonly craftSellToBaseIngredientMaxRatio: number;
  readonly supplyFactor: {
    readonly baselineDensity: number;
    readonly slope: number;
    readonly minFactor: number;
    readonly maxFactor: number;
  };
  readonly blockadeEventMultiplier: number;
  readonly tavernRestCopperCost: number;
  readonly shopDailyStock: {
    readonly materials: readonly { readonly materialId: string; readonly dailyLimit: number }[];
    readonly consumables: readonly { readonly consumableId: string; readonly dailyLimit: number }[];
  };
}

export type FacilityId = 'guild' | 'blacksmith' | 'market' | 'tavern';
export type NodeType = 'TOWN' | 'TRAIL' | 'GATHER' | 'LAIR';
export type EdgeStatus = 'OPEN' | 'HAZARD' | 'BLOCKED';

export interface RegionData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly isWilderness: boolean;
  readonly description: string;
  readonly baseLeyDensity: number;
  readonly climateTags: readonly string[];
  readonly defaultEcology: {
    readonly prey: number;
    readonly predator: number;
    readonly apex: number;
    readonly lord: number;
  } | null;
  readonly monsterNiches: {
    readonly prey: readonly string[];
    readonly predator: readonly string[];
    readonly apex: readonly string[];
    readonly lord: readonly string[];
  };
}

export interface GatherSourceData {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly cycle: string;
}

export interface EncounterPoolEntry {
  readonly monsterId: string;
  readonly weight: number;
}

export interface NodeData {
  readonly id: string;
  readonly name: string;
  readonly regionId: string;
  readonly type: NodeType;
  readonly dangerLevel: number;
  readonly leyDensity: number;
  readonly description: string;
  readonly unlockedBy: string | null;
  readonly facilities: readonly FacilityId[];
  readonly encounterPool: readonly EncounterPoolEntry[];
  readonly gatherSources: readonly GatherSourceData[];
}

export interface EdgeData {
  readonly id: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly regionId: string;
  readonly travelHours: number;
  readonly supplyCost: number;
  readonly defaultStatus: EdgeStatus;
  readonly bidirectional: boolean;
}

export type FactionRankId = 'INITIATE' | 'BRONZE' | 'SILVER';

export interface FactionRankEntry {
  readonly rank: FactionRankId;
  readonly label: string;
  readonly minPoints: number;
  readonly title: string | null;
}

export interface FactionData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly tone: string;
  readonly description: string;
  readonly ranks: readonly FactionRankEntry[];
  readonly perks: Readonly<Record<string, number>>;
}

export type QuestStatus = 'LOCKED' | 'AVAILABLE' | 'ACTIVE' | 'READY' | 'COMPLETED' | 'EXPIRED';

export type QuestObjective =
  | {
      readonly type: 'DELIVER_MATERIAL';
      readonly materialId: string;
      readonly qty: number;
    }
  | {
      readonly type: 'KILL_MONSTER';
      readonly monsterId: string;
      readonly count: number;
    };

export interface QuestData {
  readonly id: string;
  readonly name: string;
  readonly factionId: string;
  readonly regionId: string;
  readonly category: 'ECOLOGY_CULL' | 'ROAD_CLEARANCE' | 'ELITE_HUNT' | 'FACTION_SPECIAL' | 'LORD_BOUNTY';
  readonly repeatable: boolean;
  readonly initialStatus: 'LOCKED' | 'AVAILABLE';
  readonly triggerCondition: {
    readonly type: 'EDGE_DISRUPTED';
    readonly edgeId: string;
  } | null;
  readonly description: string;
  readonly objectives: readonly QuestObjective[];
  readonly rewards: {
    readonly copper: number;
    readonly exp: number;
    readonly reputation: number;
  };
}

export interface ReverseIndexMonsterSource {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly niche: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly habitatNodeIds: readonly string[];
  readonly slot: 'A' | 'B' | 'C';
  readonly minQty: number;
  readonly maxQty: number;
  readonly dropRateDetail: string;
  readonly respawnCooldownDays: number;
}

export interface ReverseIndexGatherSource {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly cycle: string;
}

export interface ReverseIndexMaterialEntry {
  readonly id: string;
  readonly name: string;
  readonly rarity: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly basePrice: number;
  readonly originRegionId: string;
  readonly originRegionName: string;
  readonly sources: {
    readonly monsters: readonly ReverseIndexMonsterSource[];
    readonly gatherNodes: readonly ReverseIndexGatherSource[];
    readonly shop: {
      readonly available: boolean;
      readonly dailyLimit: number | null;
    };
    readonly recipes: readonly {
      readonly recipeId: string;
      readonly recipeName: string;
      readonly craftFee: number;
    }[];
  };
  readonly usages: {
    readonly recipes: readonly {
      readonly recipeId: string;
      readonly recipeName: string;
      readonly category: string;
      readonly outputName: string;
      readonly qtyRequired: number;
    }[];
    readonly quests: readonly {
      readonly questId: string;
      readonly questName: string;
      readonly factionId: string;
      readonly qtyRequired: number;
    }[];
    readonly promotions: readonly {
      readonly classId: string;
      readonly className: string;
      readonly qtyRequired: number;
    }[];
    readonly skills: readonly {
      readonly skillId: string;
      readonly skillName: string;
      readonly qtyRequired: number;
    }[];
    readonly tags: readonly string[];
  };
}

export interface ReverseIndexData {
  readonly schemaVersion: number;
  readonly generatedBy: string;
  readonly warning: string;
  readonly counts: {
    readonly materials: number;
    readonly consumables: number;
    readonly recipes: number;
    readonly monsters: number;
  };
  readonly materials: Readonly<Record<string, ReverseIndexMaterialEntry>>;
  readonly consumables: Readonly<Record<string, unknown>>;
}

export interface FallbackTemplatesData {
  readonly tavern_gossip: readonly string[];
  readonly tavern_gossip_bountiful: readonly string[];
  readonly quest_accept: readonly string[];
  readonly quest_complete: readonly string[];
  readonly blacksmith_craft: readonly string[];
  readonly combat_victory: readonly string[];
  readonly combat_defeat_rescue: readonly string[];
  readonly ecology_briefing: readonly string[];
  readonly npc_greeting: readonly string[];
  readonly boss_victory: readonly string[];
  readonly class_promotion: readonly string[];
}

export type TemplateCategory = keyof FallbackTemplatesData;

export interface NarrativeMemoryState {
  readonly lastTemplateIndices: Readonly<Record<string, number>>;
  readonly latestTavernGossip: string | null;
  readonly latestVictoryNarrative: string | null;
}

export interface NpcRelationEntry {
  readonly targetNpcId: string;
  readonly relationLabel: string;
  readonly detail: string;
}

export interface NpcBondTier {
  readonly minAffinity: number;
  readonly title: string;
  readonly secretNote: string;
}

export interface NpcProfileData {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly factionId: string;
  readonly location: string;
  readonly personality: string;
  readonly bio: string;
  readonly relations: readonly NpcRelationEntry[];
  readonly bondTiers: readonly NpcBondTier[];
}

export interface StoryChoiceData {
  readonly id: string;
  readonly label: string;
  readonly factionId: string;
  readonly reputationDelta: number;
  readonly npcId: string;
  readonly affinityDelta: number;
  readonly copperDelta: number;
  readonly outcomeText: string;
}

export interface StoryChapterData {
  readonly id: string;
  readonly actNumber: number;
  readonly title: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly prose: string;
  readonly unlockCondition: {
    readonly minLevel: number;
    readonly minDay: number;
    readonly defeatedMonsterId: string | null;
    readonly visitedNodeId: string | null;
    readonly requiredCompletedChapterId: string | null;
  };
  readonly choices: readonly StoryChoiceData[];
}

export interface WildEventChoiceData {
  readonly id: string;
  readonly label: string;
  readonly outcomeText: string;
  readonly copperDelta: number;
  readonly hpDelta: number;
  readonly etherDelta: number;
  readonly factionId: string | null;
  readonly reputationDelta: number;
  readonly npcId: string | null;
  readonly affinityDelta: number;
  readonly grantMaterialId: string | null;
  readonly grantMaterialQty: number;
  readonly grantEquipmentChest?: {
    readonly regionId: string;
    readonly minRarity: EquipmentRarity;
    readonly maxRarity: EquipmentRarity;
  };
  readonly triggerCombatMonsterId: string | null;
}

export interface WildEventData {
  readonly id: string;
  readonly title: string;
  readonly regionId: string;
  readonly description: string;
  readonly choices: readonly WildEventChoiceData[];
}

export interface CompanionData {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly hireCost: number;
  readonly durationDays: number;
  readonly role: string;
  readonly description: string;
  readonly assistEffect: {
    readonly shieldGain: number;
    readonly healHp: number;
    readonly restoreEther: number;
    readonly bonusDamage: number;
    readonly armorBreak: number;
  };
}

export interface WorldCodexVolumeData {
  readonly id: string;
  readonly volume: string;
  readonly title: string;
  readonly subtitle: string;
  readonly epigraph: string;
  readonly sections: readonly {
    readonly heading: string;
    readonly body: string;
  }[];
}

export interface NpcBondProgress {
  readonly affinity: number;
  readonly unlockedSecretIndices: readonly number[];
}

export interface StoryProgressState {
  readonly unlockedChapterIds: readonly string[];
  readonly completedChapterIds: readonly string[];
  readonly choicesMade: Readonly<Record<string, string>>;
}

export interface ActiveCompanionState {
  readonly companionId: string;
  readonly remainingDays: number;
  readonly hiredOnDay: number;
}

export interface PendingWildEventState {
  readonly eventId: string;
  readonly nodeId: string;
  readonly triggeredDay: number;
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
  readonly equippedInstances: readonly EquipmentInstance[];
  readonly affixIds: readonly string[];
  readonly rolledModifiers: CombatRolledModifiers;
  readonly passives: readonly ClassPassive[];
}

export interface EquippedSlots {
  readonly WEAPON: string | null;
  readonly ARMOR: string | null;
  readonly ACCESSORY: string | null;
}

export interface PlayerInventory {
  readonly materials: Readonly<Record<string, number>>;
  readonly consumables: Readonly<Record<string, number>>;
  readonly equipment: Readonly<Record<string, number>>;
}

export interface PlayerState {
  readonly name: string;
  readonly classId: string;
  readonly promotedFromClassId: string | null;
  readonly promotedOnDay: number | null;
  readonly level: number;
  readonly exp: number;
  readonly hp: number;
  readonly ether: number;
  readonly stamina?: number;
  readonly maxStamina?: number;
  readonly copper: number;
  readonly forgeDust: number;
  readonly nextEquipmentSeq: number;
  readonly equipped: EquippedSlots;
  readonly equippedInstances: EquippedSlots;
  readonly equipmentInstances: Readonly<Record<string, EquipmentInstance>>;
  readonly bagEquipmentInstanceIds: readonly string[];
  readonly unlockedAspects: Readonly<Record<string, number>>;
  readonly inventory: PlayerInventory;
}

export interface ShopDailyPurchaseRecord {
  readonly day: number;
  readonly materials: Readonly<Record<string, number>>;
  readonly consumables: Readonly<Record<string, number>>;
}

export interface WorldState {
  readonly day: number;
  readonly hour: number;
  readonly currentNodeId: string;
  readonly edgeStatuses: Readonly<Record<string, EdgeStatus>>;
  readonly shopDailyPurchased: ShopDailyPurchaseRecord;
  readonly nodeDailyGatherCounts?: Readonly<Record<string, number>>;
  readonly dailyWildChestClaimedCount?: number;
}

export interface QuestProgressState {
  readonly questId: string;
  readonly status: QuestStatus;
  readonly killProgress: Readonly<Record<string, number>>;
  readonly completedCount: number;
}

export interface MonsterCodexProgress {
  readonly monsterId: string;
  readonly encountered: boolean;
  readonly encounters: number;
  readonly kills: number;
  readonly samplesSubmitted: number;
}

export interface GameLogEntry {
  readonly id: number;
  readonly day: number;
  readonly hour: number;
  readonly type: FactEventType;
  readonly actor: FactEventActor;
  readonly message: string;
}

export interface GameState {
  readonly schemaVersion: number;
  readonly player: PlayerState;
  readonly world: WorldState;
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly market: MarketState;
  readonly dailyBriefings: readonly EcologyBriefingItem[];
  readonly narrative: NarrativeMemoryState;
  readonly quests: Readonly<Record<string, QuestProgressState>>;
  readonly reputation: Readonly<Record<string, number>>;
  readonly codex: Readonly<Record<string, MonsterCodexProgress>>;
  readonly pityTracker: PityTracker;
  readonly rng: RngState;
  readonly activeCombat: CombatState | null;
  readonly lastCombatLoot: LootResult | null;
  readonly npcBonds: Readonly<Record<string, NpcBondProgress>>;
  readonly story: StoryProgressState;
  readonly activeCompanion: ActiveCompanionState | null;
  readonly pendingWildEvent: PendingWildEventState | null;
  readonly visitedNodeIds: readonly string[];
  readonly nextLogId: number;
  readonly logs: readonly GameLogEntry[];
}

export interface EngineActionOutcome<TMeta = undefined> {
  readonly ok: boolean;
  readonly reason?: string;
  readonly state: GameState;
  readonly events: readonly FactEvent[];
  readonly meta?: TMeta;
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
  | 'CONSTRUCT_DEPLOYED'
  | 'CONSTRUCT_FIRED'
  | 'CONSTRUCT_EXPIRED'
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
  | 'LOOT_RESOLVED'
  | 'GAME_STARTED'
  | 'CRAFT_COMPLETED'
  | 'EQUIP_CHANGED'
  | 'MARKET_BUY'
  | 'MARKET_SELL'
  | 'QUEST_ACCEPTED'
  | 'QUEST_PROGRESS_UPDATED'
  | 'QUEST_READY'
  | 'QUEST_COMPLETED'
  | 'TRAVEL_MOVED'
  | 'GATHER_EXECUTED'
  | 'ENCOUNTER_TRIGGERED'
  | 'TAVERN_RESTED'
  | 'PLAYER_LEVELED_UP'
  | 'EXPLORATION_CONSUMABLE_USED'
  | 'CODEX_UPDATED'
  | 'WORLD_DAY_ADVANCED'
  | 'ECOLOGY_SHIFTED'
  | 'ECOLOGY_EVENT_TRIGGERED'
  | 'ECOLOGY_EVENT_RESOLVED'
  | 'ROAD_STATUS_CHANGED'
  | 'MARKET_PRICES_UPDATED'
  | 'EMERGENCY_QUEST_UNLOCKED'
  | 'DAILY_BRIEFING_GENERATED'
  | 'FACTION_RANK_UP'
  | 'CLASS_PROMOTED'
  | 'TAVERN_GOSSIP_HEARD'
  | 'BOSS_DEFEATED'
  | 'STORY_CHAPTER_UNLOCKED'
  | 'STORY_CHOICE_MADE'
  | 'NPC_BOND_UP'
  | 'COMPANION_HIRED'
  | 'COMPANION_EXPIRED'
  | 'COMPANION_ASSIST'
  | 'WILD_EVENT_TRIGGERED'
  | 'WILD_EVENT_RESOLVED'
  | 'EQUIPMENT_DROPPED'
  | 'EQUIPMENT_SALVAGED'
  | 'EQUIPMENT_LOCK_TOGGLED'
  | 'MYSTERY_BOX_OPENED'
  | 'DEBUG_ACTION';

export interface FactEvent {
  readonly turn: number;
  readonly type: FactEventType;
  readonly actor: FactEventActor;
  readonly message: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
