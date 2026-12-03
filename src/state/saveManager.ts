import { z } from 'zod';
import {
  buildEnemyIntentPreview,
  CLASSES_DATA,
  COMPANIONS_DATA,
  computePlayerStats,
  CONSUMABLES_DATA,
  createFixedEquipmentInstance,
  createInitialEcologyState,
  createInitialMarketState,
  createInitialNarrativeMemory,
  createInitialNpcBonds,
  createInitialStoryState,
  createRngState,
  CURRENT_SCHEMA_VERSION,
  createInitialQuestStates,
  EDGES_DATA,
  EQUIPMENT_AFFIXES_DATA,
  FACTIONS_DATA,
  generateDailyEcologyBriefings,
  generateDailyShopEquipmentOffers,
  getClassById,
  getClassGrowthTable,
  getEquippedInstanceList,
  getEquipmentById,
  hasEquipment,
  makeEquipmentInstanceId,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  MONSTERS_DATA,
  NODES_DATA,
  NPCS_DATA,
  QUESTS_DATA,
  RARITY_RULES_DATA,
  REGIONS_DATA,
  resolveUnlockedEquipmentTier,
  SKILLS_DATA,
  STORY_CHAPTERS_DATA,
  syncPlayerEquipmentMirrors,
  syncStoryUnlocks,
  WILD_EVENTS_DATA,
  type CombatState,
  type EquipmentInstance,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import type { KalainDatabase, SaveSlotRecord } from './db.ts';

const NonNegInt = z.number().int().min(0);

const RngStateSchema = z.object({
  seed: z.number().int().min(0),
  state: z.number().int().min(0),
  calls: NonNegInt,
});

const EquippedSlotsSchema = z.object({
  WEAPON: z.string().nullable(),
  ARMOR: z.string().nullable(),
  ACCESSORY: z.string().nullable(),
});

const PlayerInventorySchema = z.object({
  materials: z.record(z.string(), NonNegInt),
  consumables: z.record(z.string(), NonNegInt),
  equipment: z.record(z.string(), NonNegInt),
});

const PlayerStateV2Schema = z.object({
  name: z.string().min(1),
  classId: z.string().min(1),
  level: z.number().int().min(1),
  exp: NonNegInt,
  hp: NonNegInt,
  ether: NonNegInt,
  copper: NonNegInt,
  equipped: EquippedSlotsSchema,
  inventory: PlayerInventorySchema,
});

const PlayerStateV3Schema = PlayerStateV2Schema.extend({
  promotedFromClassId: z.string().nullable(),
  promotedOnDay: z.number().int().min(1).nullable(),
  stamina: NonNegInt.optional(),
  maxStamina: z.number().int().min(1).optional(),
});

const EquipmentRaritySchema = z.enum(['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY', 'RELIC']);

const RolledEquipmentAffixSchema = z.object({
  affixId: z.string().min(1),
  name: z.string().min(1),
  statKey: z.string().min(1),
  valueType: z.enum(['FLAT', 'RATIO']),
  value: z.number(),
  isGreater: z.boolean(),
  description: z.string().min(1),
});

const EquipmentInstanceSchema = z.object({
  instanceId: z.string().min(1),
  templateId: z.string().min(1),
  rarity: EquipmentRaritySchema,
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  rolledAffixes: z.array(RolledEquipmentAffixSchema),
  locked: z.boolean(),
  source: z.enum(['STARTER', 'CRAFT', 'DROP', 'SHOP', 'MYSTERY_BOX', 'CHEST', 'FACTION', 'MIGRATED']),
  forgingPotential: NonNegInt,
  maxForgingPotential: NonNegInt,
  aspectId: z.string().nullable(),
  aspectValue: z.number().nullable(),
  maxSockets: NonNegInt,
  socketedCrystalIds: z.array(z.string()),
  legendaryPotential: NonNegInt,
  relicId: z.string().nullable(),
});

const ShopEquipmentOfferSchema = z.object({
  offerId: z.string().min(1),
  price: z.number().int().positive(),
  sold: z.boolean(),
  instance: EquipmentInstanceSchema,
});

const PlayerStateV5Schema = PlayerStateV3Schema.extend({
  forgeDust: NonNegInt,
  nextEquipmentSeq: z.number().int().min(1),
  equippedInstances: EquippedSlotsSchema,
  equipmentInstances: z.record(z.string(), EquipmentInstanceSchema),
  bagEquipmentInstanceIds: z.array(z.string().min(1)),
  unlockedAspects: z.record(z.string(), z.number()),
});

const NarrativeMemoryStateSchema = z.object({
  lastTemplateIndices: z.record(z.string(), NonNegInt),
  latestTavernGossip: z.string().nullable(),
  latestVictoryNarrative: z.string().nullable(),
});

const WorldStateSchema = z.object({
  day: z.number().int().min(1),
  hour: z.number().int().min(0).max(23),
  currentNodeId: z.string().min(1),
  edgeStatuses: z.record(z.string(), z.enum(['OPEN', 'HAZARD', 'BLOCKED'])),
  shopDailyPurchased: z.object({
    day: z.number().int().min(1),
    materials: z.record(z.string(), NonNegInt),
    consumables: z.record(z.string(), NonNegInt),
  }),
  nodeDailyGatherCounts: z.record(z.string(), NonNegInt).optional(),
  dailyWildChestClaimedCount: NonNegInt.optional(),
});

const QuestProgressStateSchema = z.object({
  questId: z.string().min(1),
  status: z.enum(['LOCKED', 'AVAILABLE', 'ACTIVE', 'READY', 'COMPLETED', 'EXPIRED']),
  killProgress: z.record(z.string(), NonNegInt),
  completedCount: NonNegInt,
});

const MonsterCodexProgressSchema = z.object({
  monsterId: z.string().min(1),
  encountered: z.boolean(),
  encounters: NonNegInt,
  kills: NonNegInt,
  samplesSubmitted: NonNegInt,
});

const GameLogEntrySchema = z.object({
  id: NonNegInt,
  day: z.number().int().min(1),
  hour: z.number().int().min(0).max(23),
  type: z.string().min(1),
  actor: z.enum(['PLAYER', 'ENEMY', 'DOMAIN', 'SYSTEM']),
  message: z.string(),
});

const EcologyDensitySchema = z.object({
  prey: z.number().min(0).max(100),
  predator: z.number().min(0).max(100),
  apex: z.number().min(0).max(100),
  lord: z.number().min(0).max(100),
});

const RegionActiveEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['ROAD_BLOCKADE', 'PREDATOR_SPILLOVER', 'APEX_AWAKENING', 'BOUNTIFUL_HARVEST']),
  regionId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  startedDay: z.number().int().min(1),
  affectedEdgeId: z.string().nullable(),
  roadStatus: z.enum(['OPEN', 'HAZARD', 'BLOCKED']).nullable(),
  priority: z.number().int().min(0),
  remainingDays: z.number().int().min(0).nullable(),
  spilloverDays: NonNegInt,
  clearedKills: NonNegInt,
  clearTargetKills: NonNegInt,
});

const RegionEcologyStateSchema = z.object({
  regionId: z.string().min(1),
  density: EcologyDensitySchema,
  activeEvent: RegionActiveEventSchema.nullable(),
  queuedEvents: z.array(RegionActiveEventSchema),
  eliteRespawnDaysLeft: z.record(z.string(), NonNegInt),
  roadRecoveryDaysLeft: NonNegInt,
  bountifulDaysLeft: NonNegInt,
});

const MaterialMarketStateSchema = z.object({
  materialId: z.string().min(1),
  currentPrice: z.number().int().min(1),
  previousPrice: z.number().int().min(1),
  multiplier: z.number().positive(),
  supplyFactor: z.number().positive(),
  eventMultiplier: z.number().positive(),
  trend: z.enum(['UP', 'DOWN', 'FLAT']),
  changeFromBasePct: z.number(),
  changeFromYesterdayPct: z.number(),
  blockaded: z.boolean(),
  hazard: z.boolean(),
});

const MarketStateSchema = z.object({
  lastUpdatedDay: z.number().int().min(1),
  materials: z.record(z.string(), MaterialMarketStateSchema),
  materialStock: z.record(z.string(), NonNegInt),
  consumableStock: z.record(z.string(), NonNegInt),
  dailyEquipmentOffers: z.array(ShopEquipmentOfferSchema).optional(),
  mysteryBoxRemaining: NonNegInt.optional(),
});

const LegacyMarketStateSchema = MarketStateSchema.extend({
  materialStock: MarketStateSchema.shape.materialStock.optional(),
  consumableStock: MarketStateSchema.shape.consumableStock.optional(),
});

const EcologyBriefingItemSchema = z.object({
  id: z.string().min(1),
  day: z.number().int().min(1),
  regionId: z.string().min(1),
  regionName: z.string().min(1),
  severity: z.enum(['INFO', 'WARN', 'DANGER', 'BOUNTY']),
  tag: z.string().min(1),
  text: z.string().min(1),
});

export const GameStateV1Schema = z.object({
  schemaVersion: z.literal(1),
  player: PlayerStateV2Schema,
  world: WorldStateSchema,
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const GameStateV2Schema = z.object({
  schemaVersion: z.literal(2),
  player: PlayerStateV2Schema,
  world: WorldStateSchema,
  ecology: z.record(z.string(), RegionEcologyStateSchema),
  market: LegacyMarketStateSchema,
  dailyBriefings: z.array(EcologyBriefingItemSchema),
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const GameStateV3Schema = z.object({
  schemaVersion: z.literal(3),
  player: PlayerStateV3Schema,
  world: WorldStateSchema,
  ecology: z.record(z.string(), RegionEcologyStateSchema),
  market: LegacyMarketStateSchema,
  dailyBriefings: z.array(EcologyBriefingItemSchema),
  narrative: NarrativeMemoryStateSchema,
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const NpcBondProgressSchema = z.object({
  affinity: NonNegInt,
  unlockedSecretIndices: z.array(NonNegInt),
});

export const StoryProgressStateSchema = z.object({
  unlockedChapterIds: z.array(z.string().min(1)),
  completedChapterIds: z.array(z.string().min(1)),
  choicesMade: z.record(z.string(), z.string().min(1)),
});

export const ActiveCompanionStateSchema = z.object({
  companionId: z.string().min(1),
  remainingDays: NonNegInt,
  hiredOnDay: z.number().int().min(1),
});

export const PendingWildEventStateSchema = z.object({
  eventId: z.string().min(1),
  nodeId: z.string().min(1),
  triggeredDay: z.number().int().min(1),
});

const CombatEnchantEffectSchema = z.object({
  basicAttackArmorBreak: NonNegInt.optional(),
  applyDotDamage: NonNegInt.optional(),
  applyDotTurns: NonNegInt.optional(),
  basicAttackEtherRestore: NonNegInt.optional(),
});

const ActiveChantSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
});

const ActiveEnchantSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  effect: CombatEnchantEffectSchema,
  justApplied: z.boolean(),
});

const ActiveCounterStanceSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  damageReduction: z.number().min(0).max(1),
  counterMultiplier: z.number().min(0),
});

const ActiveDomainSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  effect: z.object({
    enemyActionFixedDamage: z.number().min(0).optional(),
    turnStartShieldGain: z.number().min(0).optional(),
  }),
});

const ActiveConstructSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  damageMultiplier: z.number().min(0),
});

const ActiveDotSchema = z.object({
  sourceSkillId: z.string().min(1),
  sourceName: z.string().min(1),
  damagePerTurn: z.number().min(0),
  remainingTurns: NonNegInt,
});

const CombatRolledModifiersSchema = z.object({
  critChanceBonus: z.number(),
  critDamageBonus: z.number(),
  armorBreakBonus: z.number(),
  lifestealRatio: z.number(),
  damageReductionRatio: z.number(),
  shieldPowerRatio: z.number(),
  brokenDamageBonus: z.number(),
});

const PlayerCombatStateSchema = z.object({
  classId: z.string().min(1),
  className: z.string().min(1),
  level: z.number().int().min(1),
  hp: NonNegInt,
  maxHp: z.number().int().min(1),
  ether: NonNegInt,
  maxEther: z.number().int().min(1),
  shield: NonNegInt,
  atk: z.number().min(0),
  matk: z.number().min(0),
  def: z.number().min(0),
  spd: z.number().min(0),
  etherRegenPerTurn: z.number(),
  copper: NonNegInt,
  equippedIds: z.array(z.string()),
  affixIds: z.array(z.string()),
  rolledModifiers: CombatRolledModifiersSchema.optional(),
  passives: z.array(z.record(z.string(), z.unknown())),
  consumables: z.record(z.string(), NonNegInt),
  reagents: z.record(z.string(), NonNegInt),
  chanting: ActiveChantSchema.nullable(),
  enchant: ActiveEnchantSchema.nullable(),
  counterStance: ActiveCounterStanceSchema.nullable(),
  corrodedTurns: NonNegInt,
  corrodedJustApplied: z.boolean(),
  acidResistCharges: NonNegInt,
  openingCritAvailable: z.boolean(),
  rescueCostDiscountRatio: z.number().min(0).max(1).optional(),
});

const EnemyCombatStateSchema = z.object({
  monsterId: z.string().min(1),
  name: z.string().min(1),
  nicheLabel: z.string().min(1),
  hp: NonNegInt,
  maxHp: z.number().int().min(1),
  atk: z.number().min(0),
  def: z.number().min(0),
  spd: z.number().min(0),
  armorStacks: NonNegInt,
  initialArmorStacks: NonNegInt,
  brokenTurns: NonNegInt,
  brokenJustApplied: z.boolean(),
  burrowed: z.boolean(),
  isCharged: z.boolean(),
  chargedInterruptible: z.boolean(),
  dot: ActiveDotSchema.nullable(),
  intentIndex: NonNegInt,
  intentUseCounts: z.record(z.string(), NonNegInt).optional(),
  intentCooldowns: z.record(z.string(), NonNegInt).optional(),
  fled: z.boolean().optional(),
  wasBreakKilled: z.boolean().optional(),
});

const EnemyIntentPreviewSchema = z.object({
  intentId: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['ATTACK', 'HEAVY_ATTACK', 'DEBUFF_ATTACK', 'CHARGE', 'HEAL', 'BUFF_ARMOR', 'BURROW']),
  estimatedDamage: z.number().nullable(),
  isPhysical: z.boolean(),
  armorGain: z.number().nullable(),
  healAmount: z.number().nullable(),
  debuff: z.string().nullable(),
  interruptible: z.boolean(),
  fleeWarning: z.boolean(),
  summaryText: z.string(),
});

const DefeatRescueOutcomeSchema = z.object({
  rescueFactionId: z.string().min(1),
  returnNodeId: z.string().min(1),
  copperBefore: NonNegInt,
  copperLost: NonNegInt,
  copperAfter: NonNegInt,
  restoredHp: NonNegInt,
  restoredEther: NonNegInt,
  lostEquipment: z.literal(false),
  lostInventoryMaterials: z.literal(false),
  summary: z.string(),
});

const CombatFactEventSchema = z.object({
  turn: NonNegInt,
  type: z.string().min(1),
  actor: z.enum(['PLAYER', 'ENEMY', 'DOMAIN', 'SYSTEM']),
  message: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export const CombatStateSchema = z.object({
  turn: z.number().int().min(1),
  status: z.enum(['ONGOING', 'VICTORY', 'DEFEAT', 'ENEMY_FLED']),
  player: PlayerCombatStateSchema,
  enemy: EnemyCombatStateSchema,
  enemies: z.array(EnemyCombatStateSchema).min(1).optional(),
  nextEnemyIntent: EnemyIntentPreviewSchema.nullable(),
  nextEnemyIntents: z.array(EnemyIntentPreviewSchema.nullable()).optional(),
  selectedTargetIndex: NonNegInt.optional(),
  companionId: z.string().min(1).nullable().optional(),
  activeDomain: ActiveDomainSchema.nullable(),
  activeConstruct: ActiveConstructSchema.nullable().optional(),
  triggeredBreakKill: z.boolean(),
  totalBreaksTriggered: NonNegInt,
  defeatRescue: DefeatRescueOutcomeSchema.nullable(),
  isNightAmbush: z.boolean().optional(),
  log: z.array(CombatFactEventSchema),
});

export const GameStateV4Schema = GameStateV3Schema.extend({
  schemaVersion: z.literal(4),
  npcBonds: z.record(z.string(), NpcBondProgressSchema),
  story: StoryProgressStateSchema,
  activeCompanion: ActiveCompanionStateSchema.nullable(),
  pendingWildEvent: PendingWildEventStateSchema.nullable(),
  visitedNodeIds: z.array(z.string().min(1)),
});

export const GameStateV5Schema = GameStateV4Schema.extend({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  player: PlayerStateV5Schema,
  market: MarketStateSchema,
  activeCombat: CombatStateSchema.nullable(),
});

type GameStateV1 = z.infer<typeof GameStateV1Schema>;
type GameStateV2 = z.infer<typeof GameStateV2Schema>;
type GameStateV3 = z.infer<typeof GameStateV3Schema>;
type GameStateV4 = z.infer<typeof GameStateV4Schema>;

/**
 * 将 M3 旧存档（v1）安全迁移至 M4（v2）：
 * - 补齐两片野外区域的默认生态状态表
 * - 补齐当前日动态行市状态并保留当日已购限额扣减后的剩余库存
 * - 生成当日初始《每日生态简报》
 */
export function migrateV1toV2(v1: GameStateV1): GameStateV2 {
  const ecology = createInitialEcologyState();
  const baseMarket = createInitialMarketState(v1.world.day);

  const materialStock: Record<string, number> = { ...baseMarket.materialStock };
  const consumableStock: Record<string, number> = { ...baseMarket.consumableStock };

  if (v1.world.shopDailyPurchased.day === v1.world.day) {
    for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
      const bought = Math.max(0, Math.floor(v1.world.shopDailyPurchased.materials[entry.materialId] ?? 0));
      materialStock[entry.materialId] = Math.max(0, entry.dailyLimit - bought);
    }
    for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
      const bought = Math.max(
        0,
        Math.floor(v1.world.shopDailyPurchased.consumables[entry.consumableId] ?? 0),
      );
      consumableStock[entry.consumableId] = Math.max(0, entry.dailyLimit - bought);
    }
  }

  const market = {
    ...baseMarket,
    materialStock,
    consumableStock,
  };

  const dailyBriefings = generateDailyEcologyBriefings({
    world: v1.world,
    ecology,
    market,
  });

  return {
    ...v1,
    schemaVersion: 2,
    ecology: ecology as unknown as GameStateV2['ecology'],
    market: market as unknown as GameStateV2['market'],
    dailyBriefings: dailyBriefings as unknown as GameStateV2['dailyBriefings'],
  };
}

/**
 * 将 M4 旧存档（v2）无损迁移至 M5（v3）：
 * - 补齐角色二转记录字段（promotedFromClassId / promotedOnDay）
 * - 补齐本地模板防重复记忆与酒馆/胜利叙事缓存（narrative）
 * - 完整保留既有生态丰饶期、商路、行市、声望、图鉴与委托进度
 */
export function migrateV2toV3(v2: GameStateV2): GameStateV3 {
  let inferredParent: string | null = null;
  try {
    const cls = getClassById(v2.player.classId);
    if (cls.tier === 2 && cls.parentClassId) {
      inferredParent = cls.parentClassId;
    }
  } catch {
    inferredParent = null;
  }

  return {
    ...(v2 as unknown as Omit<GameStateV3, 'schemaVersion' | 'player' | 'narrative'>),
    schemaVersion: 3,
    player: {
      ...v2.player,
      promotedFromClassId: inferredParent,
      promotedOnDay: null,
    },
    narrative: createInitialNarrativeMemory(),
  };
}

/**
 * 将 M6 旧存档（v3）无损迁移至 Froststar E1（v4）：
 * - 补齐 6 位核心 NPC 羁绊进度（npcBonds）
 * - 补齐 5 幕主线编年史进度（story）及已造访节点记录（visitedNodeIds）
 * - 补齐酒馆同行佣兵与野外事件挂起字段（activeCompanion / pendingWildEvent）
 */
export function migrateV3toV4(v3: GameStateV3): GameStateV4 {
  const visitedNodeIds = Array.from(new Set(['town_greythorn', v3.world.currentNodeId]));
  const baseV4 = {
    ...(v3 as unknown as Omit<
      GameStateV4,
      | 'schemaVersion'
      | 'npcBonds'
      | 'story'
      | 'activeCompanion'
      | 'pendingWildEvent'
      | 'visitedNodeIds'
    >),
    schemaVersion: 4 as const,
    npcBonds: createInitialNpcBonds(),
    story: createInitialStoryState(),
    activeCompanion: null,
    pendingWildEvent: null,
    visitedNodeIds,
  };
  return syncStoryUnlocks(baseV4 as unknown as GameState, { appendToLogs: false })
    .state as unknown as GameStateV4;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function migrateLegacyCombat(raw: unknown): CombatState | null {
  const snapshot = asRecord(raw);
  const player = asRecord(snapshot?.player);
  const enemy = asRecord(snapshot?.enemy);
  if (!snapshot || !player || !enemy) return null;

  const withEnemyDefaults = (value: unknown) => {
    const foe = asRecord(value);
    return foe ? { brokenJustApplied: false, ...foe } : value;
  };
  const parsed = CombatStateSchema.safeParse({
    nextEnemyIntent: null,
    activeDomain: null,
    triggeredBreakKill: false,
    totalBreaksTriggered: 0,
    defeatRescue: null,
    ...snapshot,
    player: { passives: [], acidResistCharges: 0, openingCritAvailable: false, corrodedJustApplied: false, ...player },
    enemy: withEnemyDefaults(enemy),
    enemies: Array.isArray(snapshot.enemies)
      ? snapshot.enemies.map(withEnemyDefaults)
      : snapshot.enemies === undefined ? [withEnemyDefaults(enemy)] : snapshot.enemies,
  });
  if (!parsed.success) return null;

  const combat = parsed.data as unknown as CombatState;
  try {
    validateCombatSemantics(combat);
  } catch {
    return null;
  }
  const enemies = combat.enemies ?? [combat.enemy];
  if (combat.status === 'ONGOING' && (combat.player.hp <= 0 || !enemies.some((foe) => foe.hp > 0 && !foe.fled))) {
    return null;
  }
  const nextEnemyIntents = combat.nextEnemyIntents ?? enemies.map((foe) =>
    combat.status === 'ONGOING' && foe.hp > 0 && !foe.fled
      ? buildEnemyIntentPreview(combat.player, foe, MONSTERS_BY_ID.get(foe.monsterId)!)
      : null,
  );
  return {
    ...combat,
    nextEnemyIntents,
    nextEnemyIntent: snapshot.nextEnemyIntent === undefined
      ? (nextEnemyIntents[combat.selectedTargetIndex ?? 0] ?? null)
      : combat.nextEnemyIntent,
  };
}

/**
 * 将 v4 旧存档无损迁移至 v5（独立装备实例 + 品阶词条 + 锻造星尘 + 商行每日精选货架）：
 * - 将旧版 player.equipped 与 player.inventory.equipment 全部转换为标准 COMMON 实例
 * - 初始化 forgeDust、unlockedAspects 与每日精选货架/盲盒，零丢失任何旧装备或进度
 */
export function migrateV4toV5(v4: GameStateV4): GameState {
  let seq = 1;
  const instances: Record<string, EquipmentInstance> = {};
  const equippedInstances: { WEAPON: string | null; ARMOR: string | null; ACCESSORY: string | null } = {
    WEAPON: null,
    ARMOR: null,
    ACCESSORY: null,
  };
  const bagIds: string[] = [];

  for (const slot of ['WEAPON', 'ARMOR', 'ACCESSORY'] as const) {
    const tplId = v4.player.equipped[slot];
    if (tplId && hasEquipment(tplId)) {
      const instId = makeEquipmentInstanceId(seq);
      seq += 1;
      instances[instId] = createFixedEquipmentInstance({
        instanceId: instId,
        templateId: tplId,
        rarity: 'COMMON',
        source: 'MIGRATED',
      });
      equippedInstances[slot] = instId;
    }
  }

  for (const [tplId, rawQty] of Object.entries(v4.player.inventory.equipment)) {
    const qty = Math.max(0, Math.floor(rawQty));
    if (qty <= 0 || !hasEquipment(tplId)) continue;
    for (let i = 0; i < qty; i += 1) {
      const instId = makeEquipmentInstanceId(seq);
      seq += 1;
      instances[instId] = createFixedEquipmentInstance({
        instanceId: instId,
        templateId: tplId,
        rarity: 'COMMON',
        source: 'MIGRATED',
      });
      bagIds.push(instId);
    }
  }

  const migratedPlayer = syncPlayerEquipmentMirrors({
    ...(v4.player as unknown as GameState['player']),
    forgeDust: 0,
    nextEquipmentSeq: seq,
    equippedInstances,
    equipmentInstances: instances,
    bagEquipmentInstanceIds: bagIds,
    unlockedAspects: {},
  });

  const existingOffers = v4.market.dailyEquipmentOffers;
  const maxTier = resolveUnlockedEquipmentTier({
    player: migratedPlayer,
    visitedNodeIds: v4.visitedNodeIds,
  });
  const [generatedOffers] = existingOffers !== undefined
    ? [existingOffers]
    : generateDailyShopEquipmentOffers(
        v4.world.day,
        maxTier,
        migratedPlayer.classId,
        createRngState(`kalain-migrate-shop-d${v4.world.day}-${migratedPlayer.classId}`),
      );

  const baseMarket = createInitialMarketState(v4.world.day);
  // 仅补缺失库存；若旧档已有当日购买记录，扣除后再计算缺失商品的库存。
  const purchased = v4.world.shopDailyPurchased.day === v4.world.day ? v4.world.shopDailyPurchased : null;
  const withMissingStock = (
    defaults: Readonly<Record<string, number>>,
    bought: Readonly<Record<string, number>> | undefined,
    stock: Readonly<Record<string, number>> | undefined,
  ) => ({
    ...Object.fromEntries(Object.entries(defaults).map(([id, limit]) => [id, Math.max(0, limit - (bought?.[id] ?? 0))])),
    ...stock,
  });
  const migratedMarket = {
    ...v4.market,
    materials: { ...baseMarket.materials, ...v4.market.materials },
    materialStock: withMissingStock(baseMarket.materialStock, purchased?.materials, v4.market.materialStock),
    consumableStock: withMissingStock(baseMarket.consumableStock, purchased?.consumables, v4.market.consumableStock),
    dailyEquipmentOffers: generatedOffers,
    mysteryBoxRemaining:
      v4.market.mysteryBoxRemaining ?? RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
  };

  const activeCombat = v4.pendingWildEvent ? null : migrateLegacyCombat(v4.activeCombat);
  return {
    ...(v4 as unknown as Omit<GameState, 'schemaVersion' | 'player' | 'market'>),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    player: activeCombat === null && migratedPlayer.hp === 0 ? { ...migratedPlayer, hp: 1 } : migratedPlayer,
    activeCombat,
    ecology: { ...createInitialEcologyState(), ...v4.ecology },
    world: {
      ...v4.world,
      edgeStatuses: { ...Object.fromEntries(EDGES_DATA.map((edge) => [edge.id, edge.defaultStatus])), ...v4.world.edgeStatuses },
    },
    reputation: { ...Object.fromEntries(FACTIONS_DATA.map((faction) => [faction.id, 0])), ...v4.reputation },
    quests: { ...createInitialQuestStates(), ...v4.quests },
    market: migratedMarket as unknown as GameState['market'],
  };
}

export const SaveExportEnvelopeSchema = z.object({
  format: z.literal('kalain-rpg-save'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/i, '无效的 SHA-256 校验和格式'),
  state: z.unknown(),
});

export type SaveExportEnvelope = z.infer<typeof SaveExportEnvelopeSchema>;

// SHA-256 的 64 个轮常量（FIPS 180-4，§4.2.2）。
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Fallback(bytes: Uint8Array): string {
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const blocks = new DataView(padded.buffer);
  blocks.setBigUint64(padded.length - 8, BigInt(bytes.length) * 8n);

  const hash = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const words = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = blocks.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const x = words[i - 15];
      const y = words[i - 2];
      const sigma0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
      const sigma1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
      words[i] = words[i - 16] + sigma0 + words[i - 7] + sigma1;
    }

    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choice = (e & f) ^ (~e & g);
      const t1 = (h + sum1 + choice + SHA256_K[i] + words[i]) >>> 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (sum0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((word, i) => { hash[i] += word; });
  }
  return Array.from(hash, (word) => word.toString(16).padStart(8, '0')).join('');
}

/** 计算 UTF-8 内容的 SHA-256；非安全上下文没有 Web Crypto 时使用等价实现。 */
export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return sha256Fallback(bytes);
  const hashBuffer = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * 存档版本迁移器入口：
 * 支持 v1 -> v2 -> v3 -> v4 -> v5 链式安全无损迁移，并通过 v5 Zod Schema 强校验。
 */
const VALID_CLASS_IDS = new Set(CLASSES_DATA.map((c) => c.id));
const VALID_NODE_IDS = new Set(NODES_DATA.map((n) => n.id));
const VALID_REGION_IDS = new Set(REGIONS_DATA.map((region) => region.id));
const VALID_EDGE_IDS = new Set(EDGES_DATA.map((edge) => edge.id));
const VALID_NPC_IDS = new Set(NPCS_DATA.map((npc) => npc.id));
const AFFIXES_BY_ID = new Map(EQUIPMENT_AFFIXES_DATA.map((affix) => [affix.id, affix]));
const EQUIPMENT_SLOTS = ['WEAPON', 'ARMOR', 'ACCESSORY'] as const;
const MAX_PERSISTED_FACT_LOGS = 500;
const VALID_MATERIAL_IDS = new Set(MATERIALS_DATA.map((m) => m.id));
const VALID_CONSUMABLE_IDS = new Set(CONSUMABLES_DATA.map((c) => c.id));
const MONSTERS_BY_ID = new Map(MONSTERS_DATA.map((monster) => [monster.id, monster]));
const VALID_QUEST_IDS = new Set(QUESTS_DATA.map((q) => q.id));
const VALID_WILD_EVENT_IDS = new Set(WILD_EVENTS_DATA.map((e) => e.id));
const VALID_COMPANION_IDS = new Set(COMPANIONS_DATA.map((c) => c.id));
const VALID_STORY_CHAPTER_IDS = new Set(STORY_CHAPTERS_DATA.map((ch) => ch.id));
const VALID_SKILL_IDS = new Set(SKILLS_DATA.map((s) => s.id));
const VALID_COMBAT_STATUSES = new Set(['ONGOING', 'VICTORY', 'DEFEAT', 'ENEMY_FLED']);
const MAX_SAFE_COPPER = 100_000_000;

/**
 * 存档语义与数据真源引用完整性校验：
 * 拦截手改/版本漂移导致的幽灵 ID、越界属性、损坏战斗快照与孤儿装备实例，防止渲染层白屏崩溃。
 */
function validateRecordKeys(record: Readonly<Record<string, unknown>>, ids: ReadonlySet<string> | ReadonlyMap<string, unknown>, path: string): void {
  for (const id of Object.keys(record)) {
    if (!ids.has(id)) throw new Error(`存档语义校验失败（${path}.${id}）：未知 ID「${id}」。`);
  }
}

function validateEquipmentInstance(instance: EquipmentInstance, path: string): void {
  if (!hasEquipment(instance.templateId)) {
    throw new Error(`存档语义校验失败（${path}）：未知装备模板「${instance.templateId}」。`);
  }
  for (const [i, affix] of instance.rolledAffixes.entries()) {
    const definition = AFFIXES_BY_ID.get(affix.affixId);
    if (!definition || definition.statKey !== affix.statKey || !Number.isFinite(affix.value) || affix.value <= 0) {
      throw new Error(`存档语义校验失败（${path}.rolledAffixes.${i}）：非法装备词缀「${affix.affixId}」。`);
    }
  }
}

function validateGameStateSemantics(state: GameState): void {
  const { player, world } = state;

  if (!VALID_CLASS_IDS.has(player.classId)) {
    throw new Error(`存档语义校验失败（player.classId）：未知职业 ID「${player.classId}」。`);
  }
  if (player.promotedFromClassId !== null && !VALID_CLASS_IDS.has(player.promotedFromClassId)) {
    throw new Error(`存档语义校验失败（player.promotedFromClassId）：未知原职业 ID「${player.promotedFromClassId}」。`);
  }

  const growthTable = getClassGrowthTable(player.classId);
  const maxLevel = growthTable[growthTable.length - 1]?.level ?? 10;
  if (player.level < 1 || player.level > maxLevel) {
    throw new Error(`存档语义校验失败（player.level）：等级 ${player.level} 超出合法区间 [1, ${maxLevel}]。`);
  }

  if (!Number.isSafeInteger(player.copper) || player.copper < 0 || player.copper > MAX_SAFE_COPPER) {
    throw new Error(`存档语义校验失败（player.copper）：铜币数值 ${player.copper} 超出合法上限。`);
  }

  if (!VALID_NODE_IDS.has(world.currentNodeId)) {
    throw new Error(`存档语义校验失败（world.currentNodeId）：未知节点 ID「${world.currentNodeId}」。`);
  }
  for (const nodeId of state.visitedNodeIds) {
    if (!VALID_NODE_IDS.has(nodeId)) {
      throw new Error(`存档语义校验失败（visitedNodeIds）：包含未知节点 ID「${nodeId}」。`);
    }
  }

  for (const matId of Object.keys(player.inventory.materials)) {
    if (!VALID_MATERIAL_IDS.has(matId)) {
      throw new Error(`存档语义校验失败（player.inventory.materials）：未知材料 ID「${matId}」。`);
    }
  }
  for (const consId of Object.keys(player.inventory.consumables)) {
    if (!VALID_CONSUMABLE_IDS.has(consId)) {
      throw new Error(`存档语义校验失败（player.inventory.consumables）：未知消耗品 ID「${consId}」。`);
    }
  }

  for (const templateId of Object.keys(player.inventory.equipment)) {
    if (!hasEquipment(templateId)) {
      throw new Error(`存档语义校验失败（player.inventory.equipment.${templateId}）：未知装备模板。`);
    }
  }
  for (const [i, offer] of (state.market.dailyEquipmentOffers ?? []).entries()) {
    validateEquipmentInstance(offer.instance, `market.dailyEquipmentOffers.${i}.instance`);
  }

  const instances = player.equipmentInstances ?? {};
  for (const [instId, inst] of Object.entries(instances)) {
    if (inst.instanceId !== instId) {
      throw new Error(`存档语义校验失败（player.equipmentInstances）：键「${instId}」与实例 ID 不一致。`);
    }
    validateEquipmentInstance(inst, `player.equipmentInstances.${instId}`);
  }

  const seenBag = new Set<string>();
  for (const bagId of player.bagEquipmentInstanceIds ?? []) {
    if (seenBag.has(bagId)) {
      throw new Error(`存档语义校验失败（player.bagEquipmentInstanceIds）：存在重复实例「${bagId}」。`);
    }
    if (!instances[bagId]) {
      throw new Error(`存档语义校验失败（player.bagEquipmentInstanceIds）：指向不存在的装备实例「${bagId}」。`);
    }
    seenBag.add(bagId);
  }
  const seenEquipped = new Set<string>();
  for (const slot of EQUIPMENT_SLOTS) {
    const eqInstId = player.equippedInstances[slot];
    const path = `player.equippedInstances.${slot}`;
    if (eqInstId === null) {
      if (player.equipped[slot] !== null) {
        throw new Error(`存档语义校验失败（${path}）：装备模板镜像与空槽不一致。`);
      }
      continue;
    }
    const instance = instances[eqInstId];
    if (!instance) {
      throw new Error(`存档语义校验失败（${path}）：指向不存在的装备实例「${eqInstId}」。`);
    }
    if (seenEquipped.has(eqInstId)) {
      throw new Error(`存档语义校验失败（${path}）：实例「${eqInstId}」已穿戴在另一槽位。`);
    }
    if (getEquipmentById(instance.templateId).slot !== slot) {
      throw new Error(`存档语义校验失败（${path}）：实例「${eqInstId}」的装备槽位不匹配。`);
    }
    if (player.equipped[slot] !== instance.templateId) {
      throw new Error(`存档语义校验失败（${path}）：装备模板镜像与实例不一致。`);
    }
    if (seenBag.has(eqInstId)) {
      throw new Error(`存档语义校验失败（${path}）：实例「${eqInstId}」同时出现在背包与已穿戴槽位。`);
    }
    seenEquipped.add(eqInstId);
  }

  const computedStats = computePlayerStats(player.classId, player.level, getEquippedInstanceList(player));
  if (player.hp > computedStats.maxHp) {
    throw new Error(`存档语义校验失败（player.hp）：当前生命 ${player.hp} 超过角色上限 ${computedStats.maxHp}。`);
  }
  if (player.ether > computedStats.maxEther) {
    throw new Error(`存档语义校验失败（player.ether）：当前星素 ${player.ether} 超过角色上限 ${computedStats.maxEther}。`);
  }
  if (player.stamina !== undefined && player.maxStamina !== undefined && player.stamina > player.maxStamina) {
    throw new Error(`存档语义校验失败（player.stamina）：当前精力 ${player.stamina} 超过上限 ${player.maxStamina}。`);
  }

  validateRecordKeys(state.ecology, VALID_REGION_IDS, 'ecology');
  validateRecordKeys(world.edgeStatuses, VALID_EDGE_IDS, 'world.edgeStatuses');
  validateRecordKeys(state.codex, MONSTERS_BY_ID, 'codex');
  validateRecordKeys(state.npcBonds, VALID_NPC_IDS, 'npcBonds');
  for (const [regionId, region] of Object.entries(state.ecology)) {
    for (const monsterId of Object.keys(region.eliteRespawnDaysLeft)) {
      const monster = MONSTERS_BY_ID.get(monsterId);
      const path = `ecology.${regionId}.eliteRespawnDaysLeft.${monsterId}`;
      if (!monster) {
        throw new Error(`存档语义校验失败（${path}）：未知魔物「${monsterId}」。`);
      }
      if (monster.regionId !== regionId || monster.regionId !== region.regionId) {
        throw new Error(`存档语义校验失败（${path}）：魔物「${monsterId}」属于区域「${monster.regionId}」，与存档区域「${regionId}」/「${region.regionId}」不符。`);
      }
      if (monster.respawnCooldownDays <= 0 && monster.niche !== 'APEX' && monster.niche !== 'LORD') {
        throw new Error(`存档语义校验失败（${path}）：魔物「${monsterId}」不具备重生冷却资格。`);
      }
    }
  }

  for (const questId of Object.keys(state.quests)) {
    if (!VALID_QUEST_IDS.has(questId)) {
      throw new Error(`存档语义校验失败（quests）：未知委托 ID「${questId}」。`);
    }
  }

  if (state.pendingWildEvent) {
    if (!VALID_WILD_EVENT_IDS.has(state.pendingWildEvent.eventId)) {
      throw new Error(`存档语义校验失败（pendingWildEvent.eventId）：未知奇遇 ID「${state.pendingWildEvent.eventId}」。`);
    }
    if (!VALID_NODE_IDS.has(state.pendingWildEvent.nodeId)) {
      throw new Error(`存档语义校验失败（pendingWildEvent.nodeId）：未知节点 ID「${state.pendingWildEvent.nodeId}」。`);
    }
  }

  if (state.activeCompanion && !VALID_COMPANION_IDS.has(state.activeCompanion.companionId)) {
    throw new Error(`存档语义校验失败（activeCompanion.companionId）：未知同伴 ID「${state.activeCompanion.companionId}」。`);
  }

  for (const chId of [
    ...state.story.unlockedChapterIds,
    ...state.story.completedChapterIds,
    ...Object.keys(state.story.choicesMade),
  ]) {
    if (!VALID_STORY_CHAPTER_IDS.has(chId)) {
      throw new Error(`存档语义校验失败（story）：未知主线章节 ID「${chId}」。`);
    }
  }

  if (state.activeCombat !== null) {
    if (state.pendingWildEvent !== null) {
      throw new Error('存档语义校验失败（activeCombat / pendingWildEvent）：战斗与待决奇遇不能同时存在。');
    }
    validateCombatSemantics(state.activeCombat);
  } else if (player.hp < 1) {
    throw new Error('存档语义校验失败（player.hp）：非战斗状态的生命必须至少为 1。');
  }
}

function validateCombatSemantics(c: CombatState): void {
  validateRecordKeys(c.player.consumables, VALID_CONSUMABLE_IDS, 'activeCombat.player.consumables');
  validateRecordKeys(c.player.reagents, VALID_MATERIAL_IDS, 'activeCombat.player.reagents');
  if (!VALID_COMBAT_STATUSES.has(c.status) || !Number.isInteger(c.turn) || c.turn < 1) {
    throw new Error('存档语义校验失败（activeCombat）：战斗状态或回合数不合法。');
  }
  if (!VALID_CLASS_IDS.has(c.player.classId)) {
    throw new Error(`存档语义校验失败（activeCombat.player.classId）：未知职业 ID「${c.player.classId}」。`);
  }
  if (c.player.hp > c.player.maxHp || c.player.ether > c.player.maxEther) {
    throw new Error('存档语义校验失败（activeCombat.player）：战斗内生命或星素超过上限。');
  }
  if (c.player.chanting && !VALID_SKILL_IDS.has(c.player.chanting.skillId)) {
    throw new Error(`存档语义校验失败（activeCombat.player.chanting）：未知技能「${c.player.chanting.skillId}」。`);
  }
  if (c.player.enchant && !VALID_SKILL_IDS.has(c.player.enchant.skillId)) {
    throw new Error(`存档语义校验失败（activeCombat.player.enchant）：未知技能「${c.player.enchant.skillId}」。`);
  }
  if (c.player.counterStance && !VALID_SKILL_IDS.has(c.player.counterStance.skillId)) {
    throw new Error(`存档语义校验失败（activeCombat.player.counterStance）：未知技能「${c.player.counterStance.skillId}」。`);
  }
  if (!MONSTERS_BY_ID.has(c.enemy.monsterId) || c.enemy.hp > c.enemy.maxHp) {
    throw new Error(`存档语义校验失败（activeCombat.enemy）：魔物「${c.enemy.monsterId}」异常或血量越界。`);
  }
  if (c.enemies !== undefined) {
    if (c.enemies.length === 0) {
      throw new Error('存档语义校验失败（activeCombat.enemies）：敌方列表不可为空数组。');
    }
    for (const foe of c.enemies) {
      if (!MONSTERS_BY_ID.has(foe.monsterId) || foe.hp > foe.maxHp) {
        throw new Error(`存档语义校验失败（activeCombat.enemies）：魔物「${foe.monsterId}」异常或血量越界。`);
      }
    }
    if (c.selectedTargetIndex !== undefined && c.selectedTargetIndex >= c.enemies.length) {
      throw new Error('存档语义校验失败（activeCombat.selectedTargetIndex）：选中目标索引越界。');
    }
    if (c.nextEnemyIntents !== undefined && c.nextEnemyIntents.length !== c.enemies.length) {
      throw new Error('存档语义校验失败（activeCombat.nextEnemyIntents）：意图数组长度与敌人数量不一致。');
    }
  }
  if (c.activeDomain && !VALID_SKILL_IDS.has(c.activeDomain.skillId)) {
    throw new Error(`存档语义校验失败（activeCombat.activeDomain）：未知领域技能「${c.activeDomain.skillId}」。`);
  }
  if (c.activeConstruct && !VALID_SKILL_IDS.has(c.activeConstruct.skillId)) {
    throw new Error(`存档语义校验失败（activeCombat.activeConstruct）：未知构装技能「${c.activeConstruct.skillId}」。`);
  }
  if (c.companionId && !VALID_COMPANION_IDS.has(c.companionId)) {
    throw new Error(`存档语义校验失败（activeCombat.companionId）：未知同伴 ID「${c.companionId}」。`);
  }
  if (c.defeatRescue && !VALID_NODE_IDS.has(c.defeatRescue.returnNodeId)) {
    throw new Error(`存档语义校验失败（activeCombat.defeatRescue）：未知返回节点「${c.defeatRescue.returnNodeId}」。`);
  }
}

export function migrateAndValidateGameState(raw: unknown): GameState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('存档内容必须是合法 JSON 对象。');
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;

  let candidate: unknown = raw;
  if (version === 1) {
    const parsedV1 = GameStateV1Schema.safeParse(raw);
    if (!parsedV1.success) {
      const firstIssue = parsedV1.error.issues[0];
      throw new Error(
        `旧存档 v1 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(migrateV2toV3(migrateV1toV2(parsedV1.data))));
  } else if (version === 2) {
    const parsedV2 = GameStateV2Schema.safeParse(raw);
    if (!parsedV2.success) {
      const firstIssue = parsedV2.error.issues[0];
      throw new Error(
        `旧存档 v2 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(migrateV2toV3(parsedV2.data)));
  } else if (version === 3) {
    const parsedV3 = GameStateV3Schema.safeParse(raw);
    if (!parsedV3.success) {
      const firstIssue = parsedV3.error.issues[0];
      throw new Error(
        `旧存档 v3 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(parsedV3.data));
  } else if (version === 4) {
    const parsedV4 = GameStateV4Schema.safeParse(raw);
    if (!parsedV4.success) {
      const firstIssue = parsedV4.error.issues[0];
      throw new Error(
        `旧存档 v4 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(parsedV4.data);
  } else if (version !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `不支持的存档 schemaVersion: ${String(version)}（当前支持 v1/v2/v3/v4 迁移及 v${CURRENT_SCHEMA_VERSION}）。`,
    );
  }

  const parsedV5 = GameStateV5Schema.safeParse(candidate);
  if (!parsedV5.success) {
    const firstIssue = parsedV5.error.issues[0];
    throw new Error(
      `存档 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
    );
  }
  const validated = parsedV5.data as unknown as GameState;
  validateGameStateSemantics(validated);
  return validated;
}

export interface DualSlotSaveResult {
  readonly ok: boolean;
  readonly checksum: string;
  readonly savedAt: string;
  readonly schemaVersion: number;
}

export type DualSlotLoadResult =
  | {
      readonly status: 'LOADED_ACTIVE';
      readonly state: GameState;
      readonly savedAt: string;
      readonly checksum: string;
    }
  | {
      readonly status: 'RECOVERED_FROM_BACKUP';
      readonly state: GameState;
      readonly savedAt: string;
      readonly checksum: string;
      readonly warning: string;
    }
  | {
      readonly status: 'EMPTY';
      readonly state: null;
    }
  | {
      readonly status: 'CORRUPTED';
      readonly state: null;
      readonly error: string;
    };

async function verifyAndDecodeSlotRecord(
  record: SaveSlotRecord | undefined,
): Promise<{ readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly reason: string }> {
  if (!record) {
    return { ok: false, reason: '槽位为空' };
  }
  if (typeof record.payload !== 'string' || typeof record.checksum !== 'string') {
    return { ok: false, reason: '槽位缺少 payload 或 checksum 字段' };
  }

  const computed = await computeSha256Hex(record.payload);
  if (computed !== record.checksum) {
    return { ok: false, reason: `SHA-256 校验和不匹配（期望 ${record.checksum}，实算 ${computed}）` };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(record.payload);
  } catch {
    return { ok: false, reason: 'payload JSON 解析失败' };
  }

  try {
    const rawVersion = (parsedJson as { schemaVersion?: unknown })?.schemaVersion;
    if (record.schemaVersion !== rawVersion) {
      return { ok: false, reason: '槽位头 schemaVersion 与状态内 schemaVersion 不一致' };
    }
    const state = migrateAndValidateGameState(parsedJson);
    return { ok: true, state };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * 原子双槽写入：
 * 1. 先计算 SHA-256 校验和并写入 backup_slot
 * 2. 回读 backup_slot 复核 SHA-256 与载荷完全一致
 * 3. 校验通过后再覆写 active_slot，并记录事实事件日志
 */
export async function saveGameDualSlot(
  db: KalainDatabase,
  state: GameState,
  recentEvents: readonly FactEvent[] = [],
): Promise<DualSlotSaveResult> {
  // 先在内存中确认待写状态完全符合 Schema，防止将坏状态写入磁盘
  migrateAndValidateGameState(state);

  const payload = JSON.stringify(state);
  const checksum = await computeSha256Hex(payload);
  const savedAt = new Date().toISOString();

  const backupRecord: SaveSlotRecord = {
    slot: 'backup_slot',
    schemaVersion: state.schemaVersion,
    savedAt,
    checksum,
    payload,
  };

  // 第一步：写入 backup_slot
  await db.saves.put(backupRecord);

  // 第二步：回读并复核 backup_slot 完整性
  const persistedBackup = await db.saves.get('backup_slot');
  const verified = await verifyAndDecodeSlotRecord(persistedBackup);
  if (!verified.ok || persistedBackup?.checksum !== checksum) {
    throw new Error(
      `备份槽写入校验失败，已中止覆写主槽：${verified.ok ? '校验和不一致' : verified.reason}`,
    );
  }

  // 第三步：校验通过后覆写 active_slot
  const activeRecord: SaveSlotRecord = {
    slot: 'active_slot',
    schemaVersion: state.schemaVersion,
    savedAt,
    checksum,
    payload,
  };
  await db.saves.put(activeRecord);

  // 主槽已保存，事实日志只做尽力追加与有界保留。
  try {
    const logRows = recentEvents.slice(-MAX_PERSISTED_FACT_LOGS).map((ev) => ({
      savedAt,
      day: state.world.day,
      hour: state.world.hour,
      type: ev.type,
      actor: ev.actor,
      message: ev.message,
    }));
    await db.transaction('rw', db.factLogs, async () => {
      if (logRows.length > 0) await db.factLogs.bulkAdd(logRows);
      const expired = await db.factLogs.orderBy(':id').reverse().offset(MAX_PERSISTED_FACT_LOGS).primaryKeys();
      if (expired.length > 0) await db.factLogs.bulkDelete(expired);
    });
  } catch {
    // 日志存储故障不能改变双槽已保存的结果。
  }

  return {
    ok: true,
    checksum,
    savedAt,
    schemaVersion: state.schemaVersion,
  };
}

/**
 * 读取本地双槽存档：
 * - 优先校验并读取 active_slot
 * - 若 active_slot 损坏（JSON 破坏 / 校验和不匹配 / Schema 失败），自动回滚读取 backup_slot 并修复 active_slot
 */
export async function loadGameDualSlot(db: KalainDatabase): Promise<DualSlotLoadResult> {
  const activeRecord = await db.saves.get('active_slot');
  const backupRecord = await db.saves.get('backup_slot');

  if (!activeRecord && !backupRecord) {
    return { status: 'EMPTY', state: null };
  }

  const activeCheck = await verifyAndDecodeSlotRecord(activeRecord);
  if (activeCheck.ok && activeRecord) {
    return {
      status: 'LOADED_ACTIVE',
      state: activeCheck.state,
      savedAt: activeRecord.savedAt,
      checksum: activeRecord.checksum,
    };
  }

  // 主槽缺失或损坏 -> 回滚尝试 backup_slot
  const backupCheck = await verifyAndDecodeSlotRecord(backupRecord);
  if (backupCheck.ok && backupRecord) {
    let recoveryNote = '已从备份槽完整恢复并修复主槽。';
    try {
      await db.saves.put({ ...backupRecord, slot: 'active_slot' });
    } catch {
      recoveryNote = '已从备份槽完整恢复，但主槽自动回写失败。';
    }
    return {
      status: 'RECOVERED_FROM_BACKUP',
      state: backupCheck.state,
      savedAt: backupRecord.savedAt,
      checksum: backupRecord.checksum,
      warning: `检测到主槽存档异常（${activeCheck.ok ? '未知原因' : activeCheck.reason}），${recoveryNote}`,
    };
  }

  return {
    status: 'CORRUPTED',
    state: null,
    error: `主槽与备份槽均校验失败（主槽：${activeCheck.ok ? 'OK' : activeCheck.reason}；备份槽：${backupCheck.ok ? 'OK' : backupCheck.reason}）。`,
  };
}

/**
 * 导出带 schemaVersion 与 SHA-256 校验和的标准 JSON 存档文件文本。
 */
export async function exportSaveToJson(state: GameState): Promise<string> {
  migrateAndValidateGameState(state);
  const canonicalPayload = JSON.stringify(state);
  const checksum = await computeSha256Hex(canonicalPayload);
  const envelope: SaveExportEnvelope = {
    format: 'kalain-rpg-save',
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    checksum,
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * 校验并导入 JSON 存档文本，校验通过后通过原子双槽写入本地 IndexedDB。
 */
export async function importSaveFromJson(
  db: KalainDatabase,
  rawJson: string,
): Promise<
  | { readonly ok: true; readonly state: GameState; readonly checksum: string; readonly savedAt: string }
  | { readonly ok: false; readonly error: string }
> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: '导入失败：文件内容不是合法的 JSON。' };
  }

  const envelopeCheck = SaveExportEnvelopeSchema.safeParse(parsed);
  if (!envelopeCheck.success) {
    const issue = envelopeCheck.error.issues[0];
    return {
      ok: false,
      error: `导入失败：存档信封格式不正确（${issue?.path.join('.') || 'root'}：${issue?.message ?? '格式错误'}）。`,
    };
  }

  const envelope = envelopeCheck.data;
  if (asRecord(envelope.state)?.schemaVersion !== envelope.schemaVersion) {
    return { ok: false, error: '导入失败：存档信封与状态的 schemaVersion 不一致。' };
  }
  const canonicalPayload = JSON.stringify(envelope.state);
  const computedChecksum = await computeSha256Hex(canonicalPayload);
  if (computedChecksum !== envelope.checksum) {
    return {
      ok: false,
      error: '导入失败：存档 SHA-256 校验和不匹配，文件可能已被篡改或截断。',
    };
  }

  let validatedState: GameState;
  try {
    validatedState = migrateAndValidateGameState(envelope.state);
  } catch (err) {
    return {
      ok: false,
      error: `导入失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const saved = await saveGameDualSlot(db, validatedState);
  return {
    ok: true,
    state: validatedState,
    checksum: saved.checksum,
    savedAt: saved.savedAt,
  };
}

export async function clearAllSaves(db: KalainDatabase): Promise<void> {
  await db.saves.clear();
  await db.factLogs.clear();
}
