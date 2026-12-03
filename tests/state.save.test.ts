import { createHash } from 'node:crypto';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  acceptQuest,
  advanceWorldDay,
  craftRecipe,
  createCombatState,
  createNewGameState,
  CURRENT_SCHEMA_VERSION,
  equipItem,
  getCurrentEnemyIntent,
  getMonsterById,
  resolveCombatTurn,
  travelToNode,
  type FactEvent,
  type GameState,
} from '../src/engine/index.ts';
import {
  clearAllSaves,
  computeSha256Hex,
  createKalainDatabase,
  exportSaveToJson,
  importSaveFromJson,
  loadGameDualSlot,
  migrateAndValidateGameState,
  saveGameDualSlot,
  type KalainDatabase,
} from '../src/state/index.ts';

const openDbs: KalainDatabase[] = [];

function createTestDb(suffix: string): KalainDatabase {
  const db = createKalainDatabase(`KalainTestDB_${suffix}_${Date.now()}_${Math.random()}`, {
    indexedDB,
    IDBKeyRange,
  });
  openDbs.push(db);
  return db;
}

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop()!;
    await db.delete();
  }
});

function buildProgressedState(): GameState {
  let state = createNewGameState({
    playerName: '存档守护者',
    classId: 'class_squire',
    seed: 'save-test-seed',
  });

  // 注入足够材料并实际走完：接委托 -> 锻造赤铁长剑 -> 装备 -> 移动到青苔林道
  state = {
    ...state,
    player: {
      ...state.player,
      copper: 300,
      inventory: {
        ...state.player.inventory,
        materials: {
          mat_refined_iron_ingot: 2,
          mat_raw_red_iron: 2,
          mat_grey_jackal_fang: 2,
        },
      },
    },
  };

  state = acceptQuest(state, 'quest_moss_jackal_cull').state;
  state = craftRecipe(state, 'recipe_red_iron_longsword').state;
  state = equipItem(state, 'equip_red_iron_longsword').state;
  state = travelToNode(state, 'moss_camp').state;
  return state;
}

describe('M3 本地双槽原子存档与导入导出（src/state/db & saveManager）', () => {
  it('原子双槽写入同时落盘 backup_slot 与 active_slot，并写入一致的 SHA-256 校验和与 schemaVersion', async () => {
    const db = createTestDb('dual-write');
    const state = buildProgressedState();

    const saveResult = await saveGameDualSlot(db, state);
    expect(saveResult.ok).toBe(true);
    expect(saveResult.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(saveResult.checksum).toMatch(/^[a-f0-9]{64}$/);

    const active = await db.saves.get('active_slot');
    const backup = await db.saves.get('backup_slot');
    expect(active).toBeDefined();
    expect(backup).toBeDefined();
    expect(active!.checksum).toBe(saveResult.checksum);
    expect(backup!.checksum).toBe(saveResult.checksum);
    expect(active!.payload).toBe(backup!.payload);
    expect(await computeSha256Hex(active!.payload)).toBe(active!.checksum);

    const loaded = await loadGameDualSlot(db);
    expect(loaded.status).toBe('LOADED_ACTIVE');
    expect(loaded.state).toEqual(state);
  });

  it('模拟主槽 active_slot JSON 截断损坏时，自动回滚至 backup_slot 并修复主槽', async () => {
    const db = createTestDb('corrupt-json');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state);

    // 人为破坏 active_slot 的 payload（模拟断电/崩溃写入半截 JSON）
    const active = (await db.saves.get('active_slot'))!;
    await db.saves.put({
      ...active,
      payload: '{"schemaVersion":1,"player":{"name":"已截断',
    });

    const loaded = await loadGameDualSlot(db);
    expect(loaded.status).toBe('RECOVERED_FROM_BACKUP');
    if (loaded.status === 'RECOVERED_FROM_BACKUP') {
      expect(loaded.state).toEqual(state);
      expect(loaded.warning).toContain('备份槽');
    }

    // 确认自动回滚后已顺带修复了 active_slot，下一次读取恢复正常主槽命中
    const reloadAfterRepair = await loadGameDualSlot(db);
    expect(reloadAfterRepair.status).toBe('LOADED_ACTIVE');
    expect(reloadAfterRepair.state).toEqual(state);
  });

  it('模拟主槽 active_slot 遭篡改（JSON 合法但 SHA-256 校验和不匹配）时，自动回滚备份槽', async () => {
    const db = createTestDb('tampered-checksum');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state);

    const tamperedState: GameState = {
      ...state,
      player: {
        ...state.player,
        copper: 999999,
      },
    };
    const active = (await db.saves.get('active_slot'))!;
    await db.saves.put({
      ...active,
      payload: JSON.stringify(tamperedState), // 未更新 checksum，触发 SHA-256 报警
    });

    const loaded = await loadGameDualSlot(db);
    expect(loaded.status).toBe('RECOVERED_FROM_BACKUP');
    expect(loaded.state?.player.copper).toBe(state.player.copper);
    expect(loaded.state?.player.copper).not.toBe(999999);
  });

  it('主槽与备份槽双双损坏时安全返回 CORRUPTED 而不崩溃', async () => {
    const db = createTestDb('both-corrupt');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state);

    const active = (await db.saves.get('active_slot'))!;
    const backup = (await db.saves.get('backup_slot'))!;
    await db.saves.put({ ...active, payload: 'broken-1' });
    await db.saves.put({ ...backup, payload: 'broken-2' });

    const loaded = await loadGameDualSlot(db);
    expect(loaded.status).toBe('CORRUPTED');
    expect(loaded.state).toBeNull();
  });

  it('JSON 导出 -> 清空数据库 -> JSON 导入后完整恢复全部角色装备、背包、委托、位置与 RNG 状态', async () => {
    const db = createTestDb('export-import');
    const originalState = buildProgressedState();
    await saveGameDualSlot(db, originalState);

    const exportedJson = await exportSaveToJson(originalState);
    const parsedEnvelope = JSON.parse(exportedJson) as {
      format: string;
      schemaVersion: number;
      checksum: string;
    };
    expect(parsedEnvelope.format).toBe('kalain-rpg-save');
    expect(parsedEnvelope.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(parsedEnvelope.checksum).toMatch(/^[a-f0-9]{64}$/);

    // 清空本地双槽存档，验证当前为 EMPTY
    await clearAllSaves(db);
    const emptyCheck = await loadGameDualSlot(db);
    expect(emptyCheck.status).toBe('EMPTY');

    // 重新导入 JSON 存档
    const importRes = await importSaveFromJson(db, exportedJson);
    expect(importRes.ok).toBe(true);
    if (importRes.ok) {
      expect(importRes.state).toEqual(originalState);
    }

    // 导入后应同步写入双槽，读取结果与原状态分毫不差
    const reloaded = await loadGameDualSlot(db);
    expect(reloaded.status).toBe('LOADED_ACTIVE');
    expect(reloaded.state).toEqual(originalState);
  });

  it('导入被篡改校验和的 JSON 存档应被安全拒绝且不污染现有数据库', async () => {
    const db = createTestDb('reject-tampered-import');
    const originalState = buildProgressedState();
    await saveGameDualSlot(db, originalState);

    const exportedJson = await exportSaveToJson(originalState);
    const tampered = exportedJson.replace(
      `"copper": ${originalState.player.copper}`,
      '"copper": 888888',
    );

    const importRes = await importSaveFromJson(db, tampered);
    expect(importRes.ok).toBe(false);
    if (!importRes.ok) {
      expect(importRes.error).toContain('校验和');
    }

    // 现有存档毫发无损
    const stillIntact = await loadGameDualSlot(db);
    expect(stillIntact.status).toBe('LOADED_ACTIVE');
    expect(stillIntact.state).toEqual(originalState);
  });

  it.each([
    { monsterId: 'mon_invalid_removed', reason: '未知魔物' },
    { monsterId: 'mon_ironclad_bear', reason: '属于区域「region_red_iron_gorge」' },
    { monsterId: 'mon_grey_jackal', reason: '不具备重生冷却资格' },
  ])('【P0-02】拒绝非法冷却 ID $monsterId，直接保存与导入均不覆写任何槽位', async ({ monsterId, reason }) => {
    const db = createTestDb(`reject-cooldown-${monsterId}`);
    const original = buildProgressedState();
    await saveGameDualSlot(db, original);
    const slotIds = ['active_slot', 'backup_slot'] as const;
    const slotsBefore = await db.saves.bulkGet([...slotIds]);
    const regionId = 'region_moss_trail';
    const invalid: GameState = {
      ...original,
      ecology: {
        ...original.ecology,
        [regionId]: { ...original.ecology[regionId]!, eliteRespawnDaysLeft: { [monsterId]: 1 } },
      },
    };
    const message = `存档语义校验失败（ecology.${regionId}.eliteRespawnDaysLeft.${monsterId}）`;
    expect(() => migrateAndValidateGameState(invalid)).toThrow(message);
    await expect(saveGameDualSlot(db, invalid)).rejects.toThrow(message);
    expect(await db.saves.bulkGet([...slotIds])).toEqual(slotsBefore);

    const raw = JSON.stringify({
      format: 'kalain-rpg-save',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: '2026-01-01T00:00:00.000Z',
      checksum: await computeSha256Hex(JSON.stringify(invalid)),
      state: invalid,
    });
    const result = await importSaveFromJson(db, raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain(message);
      expect(result.error).toContain(reason);
    }
    expect(await db.saves.bulkGet([...slotIds])).toEqual(slotsBefore);
  });

  it('【P0-02】合法的本区精英和领主冷却可迁移校验，并在跨日正常到期', () => {
    const original = buildProgressedState();
    const validated = migrateAndValidateGameState({
      ...original,
      ecology: {
        ...original.ecology,
        region_moss_trail: { ...original.ecology.region_moss_trail, eliteRespawnDaysLeft: { mon_thorn_stag: 1 } },
        region_red_iron_gorge: { ...original.ecology.region_red_iron_gorge, eliteRespawnDaysLeft: { mon_ironclad_bear: 1 } },
      },
    });
    const result = advanceWorldDay(validated);
    expect(result.ok).toBe(true);
    expect(result.state.ecology.region_moss_trail?.eliteRespawnDaysLeft).toEqual({});
    expect(result.state.ecology.region_red_iron_gorge?.eliteRespawnDaysLeft).toEqual({});
  });

  it('M4/M5 存档迁移：M3 旧版 v1 存档（无 ecology/market/dailyBriefings/narrative 字段）在本地读档与 JSON 导入时均安全链式升级至 v3', async () => {
    const db = createTestDb('migrate-v1-to-v3');
    const v3Sample = buildProgressedState();

    // 构造标准 M3 v1 存档对象（剔除 M4/M5 新增字段并设 schemaVersion = 1，同时带当日已购限额）
    const {
      ecology: _e,
      market: _m,
      dailyBriefings: _b,
      narrative: _n,
      player: v3Player,
      ...v1Base
    } = v3Sample;
    const {
      promotedFromClassId: _pf,
      promotedOnDay: _pd,
      ...v1Player
    } = v3Player;
    const rawV1 = {
      ...v1Base,
      schemaVersion: 1 as const,
      player: v1Player,
      world: {
        ...v1Base.world,
        shopDailyPurchased: {
          day: v1Base.world.day,
          materials: { mat_refined_iron_ingot: 1 },
          consumables: { cons_hemostatic_salve: 2 },
        },
      },
    };

    // 1. 纯迁移器校验（v1 -> v2 -> v3）
    const migrated = migrateAndValidateGameState(rawV1);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.player.name).toBe(rawV1.player.name);
    expect(migrated.player.promotedFromClassId).toBeNull();
    expect(migrated.player.promotedOnDay).toBeNull();
    expect(migrated.narrative.lastTemplateIndices).toEqual({});
    expect(migrated.ecology['region_moss_trail'].density.prey).toBe(55);
    expect(migrated.ecology['region_red_iron_gorge'].density.predator).toBe(50);
    expect(migrated.market.materialStock['mat_refined_iron_ingot']).toBe(2); // 3 - 1
    expect(migrated.market.consumableStock['cons_hemostatic_salve']).toBe(3); // 5 - 2
    expect(migrated.dailyBriefings.length).toBeGreaterThanOrEqual(2);

    // 2. 模拟浏览器 IndexedDB 中已有旧版 v1 记录，loadGameDualSlot 必须无报错安全迁移打开
    const v1Payload = JSON.stringify(rawV1);
    const v1Checksum = await computeSha256Hex(v1Payload);
    await db.saves.put({
      slot: 'active_slot',
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      checksum: v1Checksum,
      payload: v1Payload,
    });
    const loadedFromDb = await loadGameDualSlot(db);
    expect(loadedFromDb.status).toBe('LOADED_ACTIVE');
    expect(loadedFromDb.state?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(loadedFromDb.state?.player.name).toBe(rawV1.player.name);

    // 3. 模拟导入旧版 v1 导出的 JSON 存档信封，应自动升级并双槽落盘为当前版本 v3
    const v1Envelope = JSON.stringify({
      format: 'kalain-rpg-save',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      checksum: v1Checksum,
      state: rawV1,
    });
    await clearAllSaves(db);
    const importRes = await importSaveFromJson(db, v1Envelope);
    expect(importRes.ok).toBe(true);
    if (importRes.ok) {
      expect(importRes.state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(importRes.state.market.materialStock['mat_refined_iron_ingot']).toBe(2);
    }
  });

  it('M5 存档迁移：M4 旧版 v2 存档（含 14 日丰饶期与声望）无损升级至 v3 并保留全部生态与进度字段', async () => {
    const db = createTestDb('migrate-v2-to-v3');
    const v3Sample = buildProgressedState();
    const { narrative: _n, player: v3Player, ...v2Base } = v3Sample;
    const { promotedFromClassId: _pf, promotedOnDay: _pd, ...v2Player } = v3Player;

    const rawV2 = {
      ...v2Base,
      schemaVersion: 2 as const,
      player: v2Player,
      reputation: {
        ...v2Base.reputation,
        faction_astral_ring: 140,
      },
      ecology: {
        ...v2Base.ecology,
        region_red_iron_gorge: {
          ...v2Base.ecology['region_red_iron_gorge'],
          bountifulDaysLeft: 14,
        },
      },
    };

    const migrated = migrateAndValidateGameState(rawV2);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.player.promotedFromClassId).toBeNull();
    expect(migrated.player.promotedOnDay).toBeNull();
    expect(migrated.narrative).toEqual({
      lastTemplateIndices: {},
      latestTavernGossip: null,
      latestVictoryNarrative: null,
    });
    expect(migrated.reputation['faction_astral_ring']).toBe(140);
    expect(migrated.ecology['region_red_iron_gorge'].bountifulDaysLeft).toBe(14);
    expect(migrated.story.unlockedChapterIds).toContain('ch1_greythorn_arrival');
    expect(Object.keys(migrated.npcBonds)).toHaveLength(6);

    // 通过 JSON 导入验证双槽落盘升级
    const v2Payload = JSON.stringify(rawV2);
    const v2Checksum = await computeSha256Hex(v2Payload);
    const v2Envelope = JSON.stringify({
      format: 'kalain-rpg-save',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      checksum: v2Checksum,
      state: rawV2,
    });
    const imported = await importSaveFromJson(db, v2Envelope);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(imported.state.ecology['region_red_iron_gorge'].bountifulDaysLeft).toBe(14);
    }

    // 额外验证 v3 -> v4 直接无损迁移
    const baseV4 = createNewGameState({ playerName: '艾琳', classId: 'class_squire', seed: 'v3-mig' });
    const { npcBonds: _b, story: _s, activeCompanion: _c, pendingWildEvent: _p, visitedNodeIds: _v, ...restV3 } =
      baseV4;
    const rawV3 = { ...restV3, schemaVersion: 3 as const };
    const migratedV3 = migrateAndValidateGameState(rawV3);
    expect(migratedV3.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migratedV3.story.unlockedChapterIds).toContain('ch1_greythorn_arrival');
    expect(migratedV3.npcBonds['npc_erin'].affinity).toBe(0);
  });

  it('语义强校验：严格拦截幽灵 ID、越界等级/生命/铜币、孤儿装备引用与损坏战斗快照', () => {
    const base = buildProgressedState();
    const clone = () => JSON.parse(JSON.stringify(base)) as Record<string, any>;

    const badMutations: Array<[string, (s: Record<string, any>) => void]> = [
      ['未知材料 ID', (s) => (s.player.inventory.materials['mat_ghost'] = 3)],
      ['未知消耗品 ID', (s) => (s.player.inventory.consumables['cons_ghost'] = 2)],
      ['未知职业 ID', (s) => (s.player.classId = 'class_ghost')],
      ['等级越界 999', (s) => (s.player.level = 999)],
      ['生命超过上限 99999', (s) => (s.player.hp = 99999)],
      ['铜币越界 1e12', (s) => (s.player.copper = 1e12)],
      ['未知节点 ID', (s) => (s.world.currentNodeId = 'nowhere')],
      ['未知委托 ID', (s) => (s.quests['quest_ghost'] = { questId: 'quest_ghost', status: 'ACTIVE', killProgress: {}, completedCount: 0 })],
      ['已穿戴实例指向缺失', (s) => (s.player.equippedInstances.WEAPON = 'eq_99999')],
      [
        '装备实例模板不存在',
        (s) => {
          const firstId = Object.keys(s.player.equipmentInstances)[0]!;
          s.player.equipmentInstances[firstId].templateId = 'equip_ghost';
        },
      ],
      ['空战斗快照', (s) => (s.activeCombat = {})],
      ['未知荒野奇遇 ID', (s) => (s.pendingWildEvent = { eventId: 'evt_ghost', nodeId: 'moss_camp', triggeredDay: 1 })],
      ['未知主线章节 ID', (s) => s.story.completedChapterIds.push('ch_ghost')],
      ['未知酒馆同伴 ID', (s) => (s.activeCompanion = { companionId: 'comp_ghost', remainingDays: 3, hiredOnDay: 1 })],
      [
        '非法战斗状态值',
        (s) =>
          (s.activeCombat = {
            status: 'INVALID_STATUS',
            turn: 1,
            player: { hp: 50, maxHp: 100 },
            enemy: { monsterId: 'mon_rock_hare' },
          }),
      ],
    ];

    for (const [label, mutate] of badMutations) {
      const candidate = clone();
      mutate(candidate);
      expect(() => migrateAndValidateGameState(candidate), `应拦截：${label}`).toThrow(
        /存档(?: Schema |语义)校验失败/,
      );
    }

    // 针对 activeCombat 内部深层字段（反击/领域/构装/enemies[]/意图数组）进行篡改，必须全部拦截
    const realCombat = createCombatState({
      classId: base.player.classId,
      level: base.player.level,
      monsterId: 'mon_rock_hare',
      extraMonsterIds: ['mon_moss_beetle'],
      initialCopper: base.player.copper,
    });
    const combatMutations: Array<[string, (c: Record<string, any>) => void]> = [
      ['enemies[1] 缺失 hp', (c) => delete c.enemies[1].hp],
      ['activeDomain 结构残缺', (c) => (c.activeDomain = { skillId: 'skill_astral_domain' })],
      [
        'counterStance 未知技能',
        (c) =>
          (c.player.counterStance = {
            skillId: 'skill_ghost',
            skillName: '幽灵反击',
            damageReduction: 0.5,
            counterMultiplier: 1.2,
          }),
      ],
      ['selectedTargetIndex 越界', (c) => (c.selectedTargetIndex = 9)],
      ['nextEnemyIntents 长度不匹配', (c) => (c.nextEnemyIntents = [c.nextEnemyIntents[0]])],
      ['combat.player.classId 非法', (c) => (c.player.classId = 'class_ghost')],
    ];
    for (const [label, mutateCombat] of combatMutations) {
      const cand = clone();
      cand.activeCombat = JSON.parse(JSON.stringify(realCombat));
      mutateCombat(cand.activeCombat);
      expect(() => migrateAndValidateGameState(cand), `应拦截战斗快照缺陷：${label}`).toThrow(
        /存档(?: Schema |语义)校验失败/,
      );
    }

    // 确认完整的 ENEMY_FLED 战斗快照可通过 Schema 与语义校验
    const fledSave = clone();
    fledSave.activeCombat = {
      ...JSON.parse(JSON.stringify(realCombat)),
      status: 'ENEMY_FLED',
      turn: 3,
    };
    expect(() => migrateAndValidateGameState(fledSave)).not.toThrow();
  });
});


describe('存档迁移与恢复审计回归', () => {
  it.each([2, 3, 4])('v%s 旧档补全霜星、行市与阵营增量，并保留可恢复的战斗', (version) => {
    const base = buildProgressedState();
    const combat = createCombatState({ classId: base.player.classId, level: base.player.level, monsterId: 'mon_moss_beetle' });
    const { passives: _passives, acidResistCharges: _acid, openingCritAvailable: _crit,
      corrodedJustApplied: _corroded, ...oldPlayer } = { ...combat.player, hp: 49, ether: 6 };
    const { brokenJustApplied: _broken, ...oldEnemy } = { ...combat.enemy, hp: 20 };
    const { enemies: _foes, nextEnemyIntents: _intents, nextEnemyIntent: _intent, ...oldCombat } = combat;
    const { region_froststar_rift: _frost, ...ecology } = base.ecology;
    const { edge_gorge_to_frost: _frostRoad, ...edgeStatuses } = base.world.edgeStatuses;
    const { mat_froststar_shard: _shard, ...materials } = base.market.materials;
    const { faction_emerald_vigil: _vigil, faction_verdant_root: _root, ...reputation } = base.reputation;
    const { quest_froststar_warden_bounty: _warden, ...quests } = base.quests;
    const raw = {
      ...base, schemaVersion: version, ecology, quests,
      reputation: { ...reputation, faction_astral_ring: 75 },
      world: {
        ...base.world, edgeStatuses: { ...edgeStatuses, edge_greythorn_moss_camp: 'HAZARD' },
        shopDailyPurchased: { day: base.world.day, materials: { mat_refined_iron_ingot: 1 }, consumables: {} },
      },
      market: {
        ...base.market, materials,
        materialStock: undefined,
        consumableStock: { cons_hemostatic_salve: 2 },
      },
      activeCombat: { ...oldCombat, player: oldPlayer, enemy: oldEnemy, turn: 3 },
    };
    const snapshot = structuredClone(raw);
    const migrated = migrateAndValidateGameState(raw);
    expect(raw).toEqual(snapshot);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.ecology.region_froststar_rift).toMatchObject({ regionId: 'region_froststar_rift' });
    expect(migrated.ecology.region_moss_trail).toEqual(base.ecology.region_moss_trail);
    expect(migrated.world.edgeStatuses.edge_gorge_to_frost).toBe('OPEN');
    expect(migrated.world.edgeStatuses.edge_greythorn_moss_camp).toBe('HAZARD');
    expect(migrated.market.materials.mat_froststar_shard).toEqual(base.market.materials.mat_froststar_shard);
    expect(migrated.market.materialStock.mat_refined_iron_ingot).toBe(base.market.materialStock.mat_refined_iron_ingot - 1);
    expect(migrated.market.consumableStock).toMatchObject({ cons_hemostatic_salve: 2, cons_starmoss_vial: 4 });
    expect(migrated.reputation).toMatchObject({ faction_astral_ring: 75, faction_emerald_vigil: 0, faction_verdant_root: 0 });
    expect(migrated.quests.quest_froststar_warden_bounty).toEqual(base.quests.quest_froststar_warden_bounty);
    expect(migrated.quests.quest_moss_jackal_cull).toEqual(base.quests.quest_moss_jackal_cull);
    expect(migrated.rng).toEqual(base.rng);
    expect(migrated.activeCombat).toMatchObject({
      turn: 3,
      player: { hp: 49, ether: 6, passives: [], acidResistCharges: 0, openingCritAvailable: false, corrodedJustApplied: false },
      enemy: { hp: 20, brokenJustApplied: false },
      enemies: [{ hp: 20, brokenJustApplied: false }],
    });
    const resumed = migrated.activeCombat!;
    const intent = getCurrentEnemyIntent(resumed.enemy, getMonsterById('mon_moss_beetle'));
    expect(resumed.nextEnemyIntents?.[0]?.intentId).toBe(intent.id);
    expect(resumed.nextEnemyIntent).toEqual(resumed.nextEnemyIntents?.[0]);
    expect(resolveCombatTurn(resumed, { type: 'USE_SKILL', skillId: 'skill_diagonal_slash' }, migrated.rng).events.length).toBeGreaterThan(0);
  });

  it('不可恢复的 v4 战斗快照安全丢弃，非战斗生命至少为 1', () => {
    const base = buildProgressedState();
    const result = migrateAndValidateGameState({ ...base, schemaVersion: 4, player: { ...base.player, hp: 0 }, activeCombat: { turn: 1 } });
    expect(result.activeCombat).toBeNull();
    expect(result.player.hp).toBe(1);
    expect(result.player.inventory).toEqual(base.player.inventory);
    expect(result.player.copper).toBe(base.player.copper);
  });

  function fact(i: number): FactEvent {
    return { turn: 0, type: 'DEBUG_ACTION', actor: 'SYSTEM', message: `审计 ${i}`, payload: {} };
  }

  it('写事实日志失败时两槽仍可靠，返回成功', async () => {
    const db = createTestDb('fact-log-failure');
    const state = buildProgressedState();
    const failingLogs = vi.spyOn(db.factLogs, 'bulkAdd').mockRejectedValueOnce(new Error('日志配额不足'));
    try {
      const result = await saveGameDualSlot(db, state, [fact(0)]);
      expect(failingLogs).toHaveBeenCalledOnce();
      expect(result.ok).toBe(true);
      expect((await db.saves.get('backup_slot'))?.checksum).toBe(result.checksum);
      expect(await loadGameDualSlot(db)).toMatchObject({ status: 'LOADED_ACTIVE', state });
    } finally {
      failingLogs.mockRestore();
    }
  });

  it('事实日志保留最近 500 条，按自增主键删除最旧条目', async () => {
    const db = createTestDb('fact-log-trim');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state, Array.from({ length: 490 }, (_, i) => fact(i)));
    await saveGameDualSlot(db, state, Array.from({ length: 30 }, (_, i) => fact(i + 490)));
    const logs = await db.factLogs.orderBy(':id').toArray();
    expect(logs).toHaveLength(500);
    expect(logs[0]?.message).toBe('审计 20');
    expect(logs.at(-1)?.message).toBe('审计 519');
  });

  it('语义拒绝不合法的商行货架、装备镜像、外键和游玩状态', () => {
    const base = buildProgressedState();
    const [offer] = base.market.dailyEquipmentOffers!;
    const weapon = base.player.equippedInstances.WEAPON!;
    const armor = base.player.equippedInstances.ARMOR!;
    const instance = base.player.equipmentInstances[weapon]!;
    const combat = createCombatState({ classId: base.player.classId, level: base.player.level, monsterId: 'mon_moss_beetle' });
    const pending = { eventId: 'evt_abandoned_campfire', nodeId: 'moss_camp', triggeredDay: 1 };
    const affix = { affixId: 'mod_flat_atk', statKey: 'atk', valueType: 'FLAT', value: 2, name: '攻击', isGreater: false, description: '攻击+2' };
    const withPlayer = (player: Partial<GameState['player']>) => ({ ...base, player: { ...base.player, ...player } });
    const withOffer = (changes: Record<string, unknown>) => ({ ...base, market: { ...base.market, dailyEquipmentOffers: [{ ...offer, instance: { ...offer.instance, ...changes } }] } });
    const cases = [
      ['market.dailyEquipmentOffers.0.instance', withOffer({ templateId: 'equip_removed' })],
      ['market.dailyEquipmentOffers.0.instance.rolledAffixes', withOffer({ rolledAffixes: [{ ...affix, value: Infinity }] })],
      ['装备槽位不匹配', withPlayer({ equippedInstances: { WEAPON: armor, ARMOR: null, ACCESSORY: null } })],
      ['已穿戴在另一槽位', withPlayer({ equippedInstances: { ...base.player.equippedInstances, ARMOR: weapon } })],
      ['镜像与实例不一致', withPlayer({ equipped: { ...base.player.equipped, WEAPON: 'equip_starter_iron_blade' } })],
      ['player.inventory.equipment.equip_removed', withPlayer({ inventory: { ...base.player.inventory, equipment: { equip_removed: 1 } } })],
      ['rolledAffixes', { ...base, player: { ...base.player, equipmentInstances: { ...base.player.equipmentInstances, [weapon]: { ...instance, rolledAffixes: [{ ...affix, statKey: 'def' }] } } } }],
      ['rolledAffixes', withOffer({ rolledAffixes: [{ ...affix, affixId: 'mod_removed' }] })],
      ['rolledAffixes', withOffer({ rolledAffixes: [{ ...affix, value: 0 }] })],
      ['ecology.region_removed', { ...base, ecology: { ...base.ecology, region_removed: base.ecology.region_moss_trail } }],
      ['world.edgeStatuses.edge_removed', { ...base, world: { ...base.world, edgeStatuses: { ...base.world.edgeStatuses, edge_removed: 'OPEN' } } }],
      ['codex.mon_removed', { ...base, codex: { mon_removed: { monsterId: 'mon_removed', encountered: true, encounters: 1, kills: 0, samplesSubmitted: 0 } } }],
      ['npcBonds.npc_removed', { ...base, npcBonds: { ...base.npcBonds, npc_removed: Object.values(base.npcBonds)[0] } }],
      ['activeCombat.player.consumables.cons_removed', { ...base, activeCombat: { ...combat, player: { ...combat.player, consumables: { cons_removed: 1 } } } }],
      ['activeCombat.player.reagents.mat_removed', { ...base, activeCombat: { ...combat, player: { ...combat.player, reagents: { mat_removed: 1 } } } }],
      ['activeCombat / pendingWildEvent', { ...base, activeCombat: combat, pendingWildEvent: pending }],
      ['非战斗状态的生命必须至少为 1', withPlayer({ hp: 0 })],
    ] as const;
    for (const [reason, candidate] of cases) expect(() => migrateAndValidateGameState(candidate)).toThrow(reason);
    expect(() => migrateAndValidateGameState(base)).not.toThrow();
  });

  it('主槽自动回写失败时，已验证的备份仍可直接游玩', async () => {
    const db = createTestDb('backup-write-failure');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state);
    await db.saves.delete('active_slot');
    const before = await db.saves.get('backup_slot');
    const failWrite = vi.spyOn(db.saves, 'put').mockRejectedValueOnce(new Error('无法回写主槽'));
    try {
      const loaded = await loadGameDualSlot(db);
      expect(loaded).toMatchObject({ status: 'RECOVERED_FROM_BACKUP', state });
      expect(loaded.status === 'RECOVERED_FROM_BACKUP' && loaded.warning).toContain('主槽自动回写失败');
      expect(await db.saves.get('active_slot')).toBeUndefined();
      expect(await db.saves.get('backup_slot')).toEqual(before);
    } finally {
      failWrite.mockRestore();
    }
  });

  it('信封版本与快照版本不一致时拒绝导入，不覆写任一槽', async () => {
    const db = createTestDb('envelope-version');
    const state = buildProgressedState();
    await saveGameDualSlot(db, state);
    const before = await db.saves.toArray();
    const valid = JSON.parse(await exportSaveToJson(state));
    const imported = await importSaveFromJson(db, JSON.stringify({ ...valid, schemaVersion: 4 }));
    expect(imported).toEqual({ ok: false, error: '导入失败：存档信封与状态的 schemaVersion 不一致。' });
    expect(await db.saves.toArray()).toEqual(before);
  });

  it('没有 crypto.subtle 时 SHA-256 与标准向量及 UTF-8 Web Crypto 一致', async () => {
    const vectors = [
      ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      ['卡莱恩编年史·🌟'.repeat(13), null],
    ] as const;
    const expected = await Promise.all(vectors.map(async ([input, digest]) => {
      const webCrypto = await computeSha256Hex(input);
      expect(webCrypto).toBe(digest ?? createHash('sha256').update(input, 'utf8').digest('hex'));
      return webCrypto;
    }));
    vi.stubGlobal('crypto', {});
    try {
      for (const [i, [input]] of vectors.entries()) expect(await computeSha256Hex(input)).toBe(expected[i]);
      const db = createTestDb('fallback-digest');
      const state = buildProgressedState();
      const exported = await exportSaveToJson(state);
      expect(await importSaveFromJson(db, exported)).toMatchObject({ ok: true, state });
      expect(await loadGameDualSlot(db)).toMatchObject({ status: 'LOADED_ACTIVE', state });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
