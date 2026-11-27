import { z } from 'zod';
import {
  createInitialEcologyState,
  createInitialMarketState,
  createInitialNarrativeMemory,
  createInitialNpcBonds,
  createInitialStoryState,
  CURRENT_SCHEMA_VERSION,
  generateDailyEcologyBriefings,
  getClassById,
  MARKET_RULES_DATA,
  syncStoryUnlocks,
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
  market: MarketStateSchema,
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
  market: MarketStateSchema,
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

export const GameStateV4Schema = GameStateV3Schema.extend({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  npcBonds: z.record(z.string(), NpcBondProgressSchema),
  story: StoryProgressStateSchema,
  activeCompanion: ActiveCompanionStateSchema.nullable(),
  pendingWildEvent: PendingWildEventStateSchema.nullable(),
  visitedNodeIds: z.array(z.string().min(1)),
});

type GameStateV1 = z.infer<typeof GameStateV1Schema>;
type GameStateV2 = z.infer<typeof GameStateV2Schema>;
type GameStateV3 = z.infer<typeof GameStateV3Schema>;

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
export function migrateV3toV4(v3: GameStateV3): GameState {
  const visitedNodeIds = Array.from(new Set(['town_greythorn', v3.world.currentNodeId]));
  const baseV4: GameState = {
    ...(v3 as unknown as Omit<
      GameState,
      | 'schemaVersion'
      | 'npcBonds'
      | 'story'
      | 'activeCompanion'
      | 'pendingWildEvent'
      | 'visitedNodeIds'
    >),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    npcBonds: createInitialNpcBonds(),
    story: createInitialStoryState(),
    activeCompanion: null,
    pendingWildEvent: null,
    visitedNodeIds,
  };
  return syncStoryUnlocks(baseV4, { appendToLogs: false }).state;
}

export const SaveExportEnvelopeSchema = z.object({
  format: z.literal('kalain-rpg-save'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/i, '无效的 SHA-256 校验和格式'),
  state: z.unknown(),
});

export type SaveExportEnvelope = z.infer<typeof SaveExportEnvelopeSchema>;

/**
 * 使用 Web Crypto API 计算 UTF-8 字符串的 SHA-256 十六进制摘要。
 */
export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 存档版本迁移器入口：
 * 支持 v1 -> v2 -> v3 -> v4 链式安全无损迁移，并通过 v4 Zod Schema 强校验。
 */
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
    candidate = migrateV3toV4(migrateV2toV3(migrateV1toV2(parsedV1.data)));
  } else if (version === 2) {
    const parsedV2 = GameStateV2Schema.safeParse(raw);
    if (!parsedV2.success) {
      const firstIssue = parsedV2.error.issues[0];
      throw new Error(
        `旧存档 v2 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV3toV4(migrateV2toV3(parsedV2.data));
  } else if (version === 3) {
    const parsedV3 = GameStateV3Schema.safeParse(raw);
    if (!parsedV3.success) {
      const firstIssue = parsedV3.error.issues[0];
      throw new Error(
        `旧存档 v3 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV3toV4(parsedV3.data);
  } else if (version !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `不支持的存档 schemaVersion: ${String(version)}（当前支持 v1/v2/v3 迁移及 v${CURRENT_SCHEMA_VERSION}）。`,
    );
  }

  const parsedV4 = GameStateV4Schema.safeParse(candidate);
  if (!parsedV4.success) {
    const firstIssue = parsedV4.error.issues[0];
    throw new Error(
      `存档 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
    );
  }
  return parsedV4.data as unknown as GameState;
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

  // 追加持久化事实日志（失败不阻塞存档主流程）
  if (recentEvents.length > 0) {
    const logRows = recentEvents.map((ev) => ({
      savedAt,
      day: state.world.day,
      hour: state.world.hour,
      type: ev.type,
      actor: ev.actor,
      message: ev.message,
    }));
    await db.factLogs.bulkAdd(logRows);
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
    // 自动修复主槽
    await db.saves.put({
      ...backupRecord,
      slot: 'active_slot',
    });
    return {
      status: 'RECOVERED_FROM_BACKUP',
      state: backupCheck.state,
      savedAt: backupRecord.savedAt,
      checksum: backupRecord.checksum,
      warning: `检测到主槽存档异常（${activeCheck.ok ? '未知原因' : activeCheck.reason}），已自动从备份槽完整恢复并修复主槽！`,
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
