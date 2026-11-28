import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import {
  acceptQuest,
  craftRecipe,
  createCombatState,
  createNewGameState,
  CURRENT_SCHEMA_VERSION,
  equipItem,
  travelToNode,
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
