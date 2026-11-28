import { z } from 'zod';

export const EcologyDensitySchema = z.object({
  prey: z.number().min(0).max(100),
  predator: z.number().min(0).max(100),
  apex: z.number().min(0).max(100),
  lord: z.number().min(0).max(100),
});

export const RegionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  isWilderness: z.boolean(),
  description: z.string().min(1),
  baseLeyDensity: z.number().min(0).max(100),
  climateTags: z.array(z.string().min(1)),
  defaultEcology: EcologyDensitySchema.nullable(),
  monsterNiches: z.object({
    prey: z.array(z.string().min(1)),
    predator: z.array(z.string().min(1)),
    apex: z.array(z.string().min(1)),
    lord: z.array(z.string().min(1)),
  }),
});

export const GatherSourceSchema = z.object({
  materialId: z.string().min(1),
  minQty: z.number().int().min(1),
  maxQty: z.number().int().min(1),
  baseChance: z.number().gt(0).lte(1),
  cycle: z.string().min(1),
});

export const NodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  regionId: z.string().min(1),
  type: z.enum(['TOWN', 'TRAIL', 'GATHER', 'LAIR']),
  dangerLevel: z.number().int().min(0).max(10),
  leyDensity: z.number().min(0).max(100),
  description: z.string().min(1),
  unlockedBy: z.string().min(1).nullable(),
  facilities: z.array(z.enum(['guild', 'blacksmith', 'market', 'tavern'])),
  encounterPool: z.array(
    z.object({
      monsterId: z.string().min(1),
      weight: z.number().int().positive(),
    }),
  ),
  gatherSources: z.array(GatherSourceSchema),
});

export const EdgeSchema = z.object({
  id: z.string().min(1),
  fromNodeId: z.string().min(1),
  toNodeId: z.string().min(1),
  regionId: z.string().min(1),
  travelHours: z.number().int().positive(),
  supplyCost: z.number().int().min(0),
  defaultStatus: z.enum(['OPEN', 'HAZARD', 'BLOCKED']),
  bidirectional: z.boolean(),
});

export const MonsterIntentSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['ATTACK', 'HEAVY_ATTACK', 'DEBUFF_ATTACK', 'CHARGE', 'HEAL', 'BUFF_ARMOR', 'BURROW']),
  label: z.string().min(1),
  damageMultiplier: z.number().positive().optional(),
  armorGain: z.number().int().positive().optional(),
  healAmount: z.number().int().positive().optional(),
  interruptible: z.boolean().optional(),
  debuff: z.string().min(1).optional(),
  maxUses: z.number().int().positive().optional(),
  cooldownTurns: z.number().int().positive().optional(),
  hpBelowRatio: z.number().gt(0).lte(1).optional(),
  maxArmorStacks: z.number().int().positive().optional(),
  fallbackIntentId: z.string().min(1).optional(),
});

export const MonsterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  niche: z.enum(['PREY', 'PREDATOR', 'APEX', 'LORD']),
  nicheLabel: z.string().min(1),
  regionId: z.string().min(1),
  habitatNodeIds: z.array(z.string().min(1)).min(1),
  recommendedLevel: z.number().int().min(1).max(20).optional(),
  description: z.string().min(1),
  stats: z.object({
    hp: z.number().int().positive(),
    atk: z.number().int().positive(),
    def: z.number().int().min(0),
    spd: z.number().int().positive(),
  }),
  initialArmorStacks: z.number().int().min(0),
  traits: z.array(z.string().min(1)),
  fleeThresholdHpRatio: z.number().gt(0).lt(1).optional(),
  mechanicSummary: z.string().min(1),
  respawnCooldownDays: z.number().int().min(0),
  expReward: z.number().int().positive(),
  copperReward: z.object({
    min: z.number().int().min(0),
    max: z.number().int().min(0),
  }),
  intentPattern: z.array(MonsterIntentSchema).min(1),
  loot: z.object({
    slotA: z
      .array(
        z.object({
          materialId: z.string().min(1),
          minQty: z.number().int().min(1),
          maxQty: z.number().int().min(1),
        }),
      )
      .min(1),
    slotB: z.object({
      emptyWeight: z.number().int().min(0),
      entries: z.array(
        z.object({
          materialId: z.string().min(1),
          minQty: z.number().int().min(1),
          maxQty: z.number().int().min(1),
          weight: z.number().int().positive(),
        }),
      ),
    }),
    slotC: z.array(
      z.object({
        materialId: z.string().min(1),
        minQty: z.number().int().min(1),
        maxQty: z.number().int().min(1),
        baseChance: z.number().gt(0).lte(1),
        pityThreshold: z.number().int().min(1),
      }),
    ),
  }),
});

export const SkillTagSchema = z.enum([
  'ARMOR_BREAK',
  'CHANT',
  'ENCHANT',
  'COUNTER',
  'CONSTRUCT',
  'DOMAIN',
]);

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  classId: z.string().min(1),
  tags: z.array(SkillTagSchema),
  damageType: z.enum(['PHYSICAL', 'MAGICAL', 'TRUE', 'NONE']),
  etherCost: z.number().int().min(0),
  etherGain: z.number().int().min(0),
  powerMultiplier: z.number().positive().optional(),
  hitCount: z.number().int().positive().optional(),
  armorBreak: z.number().int().positive().optional(),
  brokenTargetBonusRatio: z.number().positive().optional(),
  stanceDamageReduction: z.number().gt(0).lt(1).optional(),
  ignoreDefRatio: z.number().gt(0).lte(1).optional(),
  ignoresPhysicalArmor: z.boolean().optional(),
  guaranteedHitLowArmor: z.boolean().optional(),
  chantTurns: z.number().int().positive().optional(),
  aoe: z.boolean().optional(),
  enchantDurationTurns: z.number().int().positive().optional(),
  optionalReagent: z
    .object({
      materialId: z.string().min(1),
      qty: z.number().int().positive(),
    })
    .optional(),
  enchantEffect: z
    .object({
      basicAttackArmorBreak: z.number().int().positive().optional(),
      applyDotDamage: z.number().int().positive().optional(),
      applyDotTurns: z.number().int().positive().optional(),
      basicAttackEtherRestore: z.number().int().positive().optional(),
    })
    .optional(),
  domainDurationTurns: z.number().int().positive().optional(),
  domainEffect: z
    .object({
      enemyActionFixedDamage: z.number().int().positive().optional(),
      turnStartShieldGain: z.number().int().positive().optional(),
    })
    .optional(),
  constructDurationTurns: z.number().int().positive().optional(),
  constructDamageMultiplier: z.number().positive().optional(),
  constructDeployShield: z.number().int().min(0).optional(),
  consumesShieldAsTrueDamage: z.boolean().optional(),
  selfShieldDefRatio: z.number().positive().optional(),
  selfShieldMin: z.number().int().min(0).optional(),
  onBreakEtherGain: z.number().int().positive().optional(),
  constructSynergyBonusRatio: z.number().positive().optional(),
  constructExtendTurns: z.number().int().positive().optional(),
  executeCritThresholdRatio: z.number().gt(0).lte(1).optional(),
  directDotDamage: z.number().int().positive().optional(),
  directDotTurns: z.number().int().positive().optional(),
  domainDeployArmorBreak: z.number().int().positive().optional(),
  description: z.string().min(1),
});

export const LevelGrowthEntrySchema = z.object({
  level: z.number().int().min(1).max(20),
  expRequired: z.number().int().min(0),
  maxHp: z.number().int().positive(),
  maxEther: z.number().int().positive(),
  atk: z.number().int().positive(),
  matk: z.number().int().positive(),
  def: z.number().int().min(0),
  spd: z.number().int().positive(),
});

export const CharacterClassSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  tier: z.union([z.literal(1), z.literal(2)]),
  parentClassId: z.string().min(1).nullable(),
  role: z.string().min(1),
  description: z.string().min(1),
  skillIds: z.array(z.string().min(1)).min(1),
  levelGrowth: z.array(LevelGrowthEntrySchema),
  promotionRequirements: z
    .object({
      minLevel: z.number().int().min(1),
      factionId: z.string().min(1),
      minReputationRank: z.enum(['INITIATE', 'BRONZE', 'SILVER']),
      requiredKills: z.array(
        z.object({
          monsterId: z.string().min(1),
          count: z.number().int().positive(),
        }),
      ),
      requiredMaterials: z.array(
        z.object({
          materialId: z.string().min(1),
          qty: z.number().int().positive(),
        }),
      ),
    })
    .nullable(),
  promotionBonus: z
    .object({
      maxHp: z.number().int().min(0),
      maxEther: z.number().int().min(0),
      atk: z.number().int().min(0),
      matk: z.number().int().min(0),
      def: z.number().int().min(0),
      spd: z.number().int().min(0),
    })
    .nullable(),
  passives: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      trigger: z.string().min(1),
      armorBreakBonus: z.number().int().positive().optional(),
      etherRegenBonus: z.number().int().positive().optional(),
      shieldedDamageBonusRatio: z.number().positive().optional(),
      shieldedDamageReductionRatio: z.number().gt(0).lt(1).optional(),
      lifestealRatio: z.number().gt(0).lte(1).optional(),
      executeThresholdRatio: z.number().gt(0).lte(1).optional(),
      executeBonusDamageRatio: z.number().positive().optional(),
      flatCritBonus: z.number().gt(0).lte(1).optional(),
      ignoreDefBonusRatio: z.number().gt(0).lte(1).optional(),
      dotBonusDamage: z.number().int().positive().optional(),
      dotEnemyAtkReductionRatio: z.number().gt(0).lt(1).optional(),
      domainDamageBonusRatio: z.number().positive().optional(),
      domainTurnShieldGain: z.number().int().positive().optional(),
      constructTurnShieldGain: z.number().int().positive().optional(),
      constructBonusTurns: z.number().int().positive().optional(),
      chantInterruptImmune: z.boolean().optional(),
      critEtherRestore: z.number().int().positive().optional(),
      chantShieldBonus: z.number().int().positive().optional(),
      magicBurstBonusRatio: z.number().positive().optional(),
      magicBurstArmorBreakBonus: z.number().int().positive().optional(),
      description: z.string().min(1),
    }),
  ),
});

export const CombatRulesSchema = z.object({
  combatMode: z.literal('TURN_BASED_WITH_INTENT_PREVIEW'),
  armorBreak: z.object({
    brokenBonusDamageRatio: z.number().gt(0).lte(1),
    brokenDurationTurns: z.number().int().positive(),
    interruptsEnemyCharge: z.boolean(),
  }),
  chant: z.object({
    interruptChanceOnHeavyHit: z.number().min(0).lte(1),
    priorityOnRelease: z.boolean(),
  }),
  enchant: z.object({
    defaultDurationTurns: z.number().int().positive(),
  }),
  domain: z.object({
    defaultDurationTurns: z.number().int().positive(),
    maxActiveDomains: z.number().int().positive(),
  }),
  defeatPenalty: z.object({
    rescueFactionId: z.string().min(1),
    returnNodeId: z.string().min(1),
    copperLossRatio: z.number().min(0).lte(0.5),
    copperLossRounding: z.enum(['FLOOR', 'ROUND']),
    loseEquipment: z.literal(false),
    loseInventoryMaterials: z.literal(false),
    restoreHpRatio: z.number().gt(0).lte(1),
    restoreEtherRatio: z.number().gt(0).lte(1),
    summary: z.string().min(1),
  }),
});

export const MaterialSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE', 'RELIC']),
  rarityLabel: z.string().min(1),
  cycle: z.string().min(1),
  basePrice: z.number().positive(),
  originRegionId: z.string().min(1),
  tradeGood: z.boolean(),
  enchantReagent: z.boolean(),
  description: z.string().min(1),
});

export const ConsumableSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE']),
  rarityLabel: z.string().min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().positive(),
  usableInCombat: z.boolean(),
  usableInExploration: z.boolean(),
  effect: z.object({
    type: z.enum(['HEAL_HP', 'RESTORE_ETHER']),
    amount: z.number().int().positive(),
  }),
  description: z.string().min(1),
});

export const StarterEquipmentSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().min(1),
  slot: z.enum(['WEAPON', 'ARMOR', 'ACCESSORY']),
  allowedClasses: z.array(z.string().min(1)).min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().min(0),
  stats: z.object({
    atk: z.number().int().optional(),
    matk: z.number().int().optional(),
    def: z.number().int().optional(),
    spd: z.number().int().optional(),
    maxHp: z.number().int().optional(),
    etherRegenPerTurn: z.number().int().optional(),
  }),
  affix: z.object({
    id: z.string().min(1),
    description: z.string().min(1),
  }),
});

export const EquipmentOutputSchema = z.object({
  kind: z.literal('EQUIPMENT'),
  itemId: z.string().min(1),
  name: z.string().min(1),
  qty: z.number().int().positive(),
  slot: z.enum(['WEAPON', 'ARMOR', 'ACCESSORY']),
  allowedClasses: z.array(z.string().min(1)).min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().positive(),
  stats: z.object({
    atk: z.number().int().optional(),
    matk: z.number().int().optional(),
    def: z.number().int().optional(),
    spd: z.number().int().optional(),
    maxHp: z.number().int().optional(),
    etherRegenPerTurn: z.number().int().optional(),
  }),
  affix: z.object({
    id: z.string().min(1),
    description: z.string().min(1),
  }),
});

export const MaterialOutputSchema = z.object({
  kind: z.literal('MATERIAL'),
  materialId: z.string().min(1),
  qty: z.number().int().positive(),
});

export const ConsumableOutputSchema = z.object({
  kind: z.literal('CONSUMABLE'),
  consumableId: z.string().min(1),
  qty: z.number().int().positive(),
});

export const RecipeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['EQUIPMENT', 'SMELTING', 'CONSUMABLE']),
  station: z.enum(['blacksmith']),
  craftFee: z.number().min(0),
  ingredients: z
    .array(
      z.object({
        materialId: z.string().min(1),
        qty: z.number().int().positive(),
      }),
    )
    .min(1),
  output: z.discriminatedUnion('kind', [
    EquipmentOutputSchema,
    MaterialOutputSchema,
    ConsumableOutputSchema,
  ]),
});

export const MarketRulesSchema = z.object({
  shopSellRatio: z.number().gt(0).lt(1),
  priceMultiplierMin: z.number().gt(0).lt(1),
  priceMultiplierMax: z.number().gt(1),
  maxDailyPriceChangeRatio: z.number().gt(0).lte(0.5),
  craftSellToBaseIngredientMaxRatio: z.number().gt(0).lte(1),
  supplyFactor: z.object({
    baselineDensity: z.number().min(0).max(100),
    slope: z.number().positive(),
    minFactor: z.number().gt(0),
    maxFactor: z.number().gt(1),
  }),
  blockadeEventMultiplier: z.number().gt(1),
  tavernRestCopperCost: z.number().int().min(0),
  shopDailyStock: z.object({
    materials: z.array(
      z.object({
        materialId: z.string().min(1),
        dailyLimit: z.number().int().positive(),
      }),
    ),
    consumables: z.array(
      z.object({
        consumableId: z.string().min(1),
        dailyLimit: z.number().int().positive(),
      }),
    ),
  }),
});

export const FactionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  tone: z.string().min(1),
  description: z.string().min(1),
  ranks: z
    .array(
      z.object({
        rank: z.enum(['INITIATE', 'BRONZE', 'SILVER']),
        label: z.string().min(1),
        minPoints: z.number().int().min(0),
        title: z.string().min(1).nullable(),
      }),
    )
    .min(1),
  perks: z.record(z.string(), z.number()),
});

export const QuestObjectiveSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('DELIVER_MATERIAL'),
    materialId: z.string().min(1),
    qty: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('KILL_MONSTER'),
    monsterId: z.string().min(1),
    count: z.number().int().positive(),
  }),
]);

export const QuestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  factionId: z.string().min(1),
  regionId: z.string().min(1),
  category: z.enum(['ECOLOGY_CULL', 'ROAD_CLEARANCE', 'ELITE_HUNT', 'FACTION_SPECIAL', 'LORD_BOUNTY']),
  repeatable: z.boolean(),
  initialStatus: z.enum(['LOCKED', 'AVAILABLE']),
  triggerCondition: z
    .object({
      type: z.literal('EDGE_DISRUPTED'),
      edgeId: z.string().min(1),
    })
    .nullable(),
  description: z.string().min(1),
  objectives: z.array(QuestObjectiveSchema).min(1),
  rewards: z.object({
    copper: z.number().int().min(0),
    exp: z.number().int().min(0),
    reputation: z.number().int().min(0),
  }),
});

export const FallbackTemplatesSchema = z.object({
  tavern_gossip: z.array(z.string().min(1)).min(5),
  tavern_gossip_bountiful: z.array(z.string().min(1)).min(5),
  quest_accept: z.array(z.string().min(1)).min(5),
  quest_complete: z.array(z.string().min(1)).min(5),
  blacksmith_craft: z.array(z.string().min(1)).min(5),
  combat_victory: z.array(z.string().min(1)).min(5),
  combat_defeat_rescue: z.array(z.string().min(1)).min(5),
  ecology_briefing: z.array(z.string().min(1)).min(5),
  npc_greeting: z.array(z.string().min(1)).min(5),
  boss_victory: z.array(z.string().min(1)).min(5),
  class_promotion: z.array(z.string().min(1)).min(5),
});

export const NpcRelationSchema = z.object({
  targetNpcId: z.string().min(1),
  relationLabel: z.string().min(1),
  detail: z.string().min(1),
});

export const NpcBondTierSchema = z.object({
  minAffinity: z.number().int().min(0),
  title: z.string().min(1),
  secretNote: z.string().min(1),
});

export const NpcProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  factionId: z.string().min(1),
  location: z.string().min(1),
  personality: z.string().min(1),
  bio: z.string().min(1),
  relations: z.array(NpcRelationSchema),
  bondTiers: z.array(NpcBondTierSchema).min(1),
});

export const StoryChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  factionId: z.string().min(1),
  reputationDelta: z.number().int().min(0),
  npcId: z.string().min(1),
  affinityDelta: z.number().int().min(0),
  copperDelta: z.number().int().min(0),
  outcomeText: z.string().min(1),
});

export const StoryChapterSchema = z.object({
  id: z.string().min(1),
  actNumber: z.number().int().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  summary: z.string().min(1),
  prose: z.string().min(1),
  unlockCondition: z.object({
    minLevel: z.number().int().min(1),
    minDay: z.number().int().min(1),
    defeatedMonsterId: z.string().min(1).nullable(),
    visitedNodeId: z.string().min(1).nullable(),
    requiredCompletedChapterId: z.string().min(1).nullable(),
  }),
  choices: z.array(StoryChoiceSchema).min(1),
});

export const EquipmentRaritySchema = z.enum(['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY', 'RELIC']);

export const EquipmentAffixStatKeySchema = z.enum([
  'atk',
  'matk',
  'def',
  'maxHp',
  'spd',
  'maxEther',
  'etherRegenPerTurn',
  'critChanceBonus',
  'critDamageBonus',
  'armorBreakBonus',
  'lifestealRatio',
  'damageReductionRatio',
  'shieldPowerRatio',
  'brokenDamageBonus',
]);

export const EquipmentAffixSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  statKey: EquipmentAffixStatKeySchema,
  valueType: z.enum(['FLAT', 'RATIO']),
  allowedSlots: z.array(z.enum(['WEAPON', 'ARMOR', 'ACCESSORY'])).min(1),
  weight: z.number().int().positive(),
  tiers: z.object({
    '1': z.tuple([z.number().positive(), z.number().positive()]),
    '2': z.tuple([z.number().positive(), z.number().positive()]),
    '3': z.tuple([z.number().positive(), z.number().positive()]),
  }),
  descriptionTemplate: z.string().min(1),
});

const RarityTierConfigSchema = z.object({
  label: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  statMultiplier: z.number().positive(),
  affixCount: z.number().int().min(0).max(5),
  socketCount: z.number().int().min(0).max(3),
  forgingPotential: z.number().int().min(0),
  greaterAffixChance: z.number().min(0).lte(1),
  salvageDust: z.number().int().min(1),
  shopPriceMultiplier: z.number().positive(),
});

const RarityWeightRecordSchema = z.record(EquipmentRaritySchema, z.number().min(0));

export const RarityRulesSchema = z.object({
  tiers: z.object({
    COMMON: RarityTierConfigSchema,
    UNCOMMON: RarityTierConfigSchema,
    RARE: RarityTierConfigSchema,
    LEGENDARY: RarityTierConfigSchema,
    RELIC: RarityTierConfigSchema,
  }),
  greaterAffixMultiplier: z.number().gt(1),
  craftBaseWeights: RarityWeightRecordSchema,
  dropChanceByNiche: z.object({
    PREY: z.number().min(0).lte(1),
    PREDATOR: z.number().min(0).lte(1),
    APEX: z.number().min(0).lte(1),
    LORD: z.number().min(0).lte(1),
  }),
  dropRarityWeightsByNiche: z.object({
    PREY: RarityWeightRecordSchema,
    PREDATOR: RarityWeightRecordSchema,
    APEX: RarityWeightRecordSchema,
    LORD: RarityWeightRecordSchema,
  }),
  nightDropChanceBonus: z.number().min(0).lte(0.5),
  shopDailyFeaturedCount: z.number().int().min(1).max(6),
  shopMysteryBoxPriceByTier: z.object({
    '1': z.number().int().positive(),
    '2': z.number().int().positive(),
    '3': z.number().int().positive(),
  }),
  shopMysteryBoxDailyLimit: z.number().int().min(1).max(10),
  shopMysteryBoxWeights: RarityWeightRecordSchema,
});

export const WildEventChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  outcomeText: z.string().min(1),
  copperDelta: z.number().int(),
  hpDelta: z.number().int(),
  etherDelta: z.number().int(),
  factionId: z.string().min(1).nullable(),
  reputationDelta: z.number().int(),
  npcId: z.string().min(1).nullable(),
  affinityDelta: z.number().int(),
  grantMaterialId: z.string().min(1).nullable(),
  grantMaterialQty: z.number().int().min(0),
  grantEquipmentChest: z
    .object({
      regionId: z.string().min(1),
      minRarity: EquipmentRaritySchema,
      maxRarity: EquipmentRaritySchema,
    })
    .optional(),
  triggerCombatMonsterId: z.string().min(1).nullable(),
});

export const WildEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  regionId: z.string().min(1),
  description: z.string().min(1),
  choices: z.array(WildEventChoiceSchema).min(1),
});

export const CompanionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  hireCost: z.number().int().positive(),
  durationDays: z.number().int().positive(),
  role: z.string().min(1),
  description: z.string().min(1),
  assistEffect: z.object({
    shieldGain: z.number().int().min(0),
    healHp: z.number().int().min(0),
    restoreEther: z.number().int().min(0),
    bonusDamage: z.number().int().min(0),
    armorBreak: z.number().int().min(0),
  }),
});

export const WorldCodexVolumeSchema = z.object({
  id: z.string().min(1),
  volume: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  epigraph: z.string().min(1),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1),
        body: z.string().min(1),
      }),
    )
    .min(1),
});

export type RegionData = z.infer<typeof RegionSchema>;
export type NodeData = z.infer<typeof NodeSchema>;
export type EdgeData = z.infer<typeof EdgeSchema>;
export type MonsterData = z.infer<typeof MonsterSchema>;
export type SkillData = z.infer<typeof SkillSchema>;
export type CharacterClassData = z.infer<typeof CharacterClassSchema>;
export type CombatRulesData = z.infer<typeof CombatRulesSchema>;
export type MaterialData = z.infer<typeof MaterialSchema>;
export type ConsumableData = z.infer<typeof ConsumableSchema>;
export type StarterEquipmentData = z.infer<typeof StarterEquipmentSchema>;
export type EquipmentAffixData = z.infer<typeof EquipmentAffixSchema>;
export type RarityRulesData = z.infer<typeof RarityRulesSchema>;
export type RecipeData = z.infer<typeof RecipeSchema>;
export type MarketRulesData = z.infer<typeof MarketRulesSchema>;
export type FactionData = z.infer<typeof FactionSchema>;
export type QuestData = z.infer<typeof QuestSchema>;
export type FallbackTemplatesData = z.infer<typeof FallbackTemplatesSchema>;
export type NpcProfileData = z.infer<typeof NpcProfileSchema>;
export type StoryChapterData = z.infer<typeof StoryChapterSchema>;
export type WildEventData = z.infer<typeof WildEventSchema>;
export type CompanionData = z.infer<typeof CompanionSchema>;
export type WorldCodexVolumeData = z.infer<typeof WorldCodexVolumeSchema>;

export interface RawDataBundle {
  regions: unknown;
  nodes: unknown;
  edges: unknown;
  monsters: unknown;
  skills: unknown;
  classes: unknown;
  combatRules: unknown;
  materials: unknown;
  consumables: unknown;
  starterEquipment?: unknown;
  equipmentAffixes?: unknown;
  rarityRules?: unknown;
  recipes: unknown;
  marketRules: unknown;
  factions: unknown;
  quests: unknown;
  fallbackTemplates: unknown;
  npcs: unknown;
  storyChapters: unknown;
  wildEvents: unknown;
  companions: unknown;
  worldCodex: unknown;
}

export interface ValidatedDataBundle {
  regions: RegionData[];
  nodes: NodeData[];
  edges: EdgeData[];
  monsters: MonsterData[];
  skills: SkillData[];
  classes: CharacterClassData[];
  combatRules: CombatRulesData;
  materials: MaterialData[];
  consumables: ConsumableData[];
  starterEquipment: StarterEquipmentData[];
  equipmentAffixes?: EquipmentAffixData[];
  rarityRules?: RarityRulesData;
  recipes: RecipeData[];
  marketRules: MarketRulesData;
  factions: FactionData[];
  quests: QuestData[];
  fallbackTemplates: FallbackTemplatesData;
  npcs: NpcProfileData[];
  storyChapters: StoryChapterData[];
  wildEvents: WildEventData[];
  companions: CompanionData[];
  worldCodex: WorldCodexVolumeData[];
}
