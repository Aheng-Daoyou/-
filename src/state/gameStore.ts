import { create } from 'zustand';
import {
  aiNarrator,
  buildEliteOrBossVictoryRequest,
  buildKeyQuestHandinRequest,
  buildMajorEcologyEventRequest,
  buildTavernGossipRequest,
  type AiBreakerSnapshot,
  type AiFaultSimulationMode,
  type AiKeyNodeIntent,
  type AiNarrationMood,
  type AiNarrationRequest,
} from '../ai/index.ts';
import {
  acceptQuest,
  advanceWorldDay,
  advanceWorldDays,
  buyConsumableFromShop,
  buyMaterialFromShop,
  completeQuest,
  craftRecipe,
  createNewGameState,
  debugPreparePromotionExam,
  debugSimulatePredatorClearance,
  debugSimulatePredatorSurge,
  debugSimulatePreyCull,
  debugStartBossEncounter,
  dismissFinishedCombat,
  dispatchCombatAction,
  engageRoadBlockade,
  equipItem,
  exploreEncounter,
  gatherAtCurrentNode,
  getMonsterById,
  hireTavernCompanion,
  listenTavernGossip,
  promotePlayerClass,
  resolveStoryChoice,
  resolveWildEventChoice,
  restAtTavern,
  sellConsumableToShop,
  sellEquipmentToShop,
  sellMaterialToShop,
  travelShortestPathToTown,
  travelToNode,
  unequipSlot,
  useExplorationConsumable,
  type CombatAction,
  type EngineActionOutcome,
  type EquipmentSlot,
  type FacilityId,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import { kalainDb } from './db.ts';
import {
  clearAllSaves,
  exportSaveToJson,
  importSaveFromJson,
  loadGameDualSlot,
  saveGameDualSlot,
} from './saveManager.ts';

export interface UiNotice {
  readonly type: 'info' | 'success' | 'warning' | 'error';
  readonly text: string;
}

export interface SaveMetaState {
  readonly status: 'IDLE' | 'SAVING' | 'SAVED' | 'RECOVERED' | 'ERROR';
  readonly savedAt: string | null;
  readonly checksum: string | null;
  readonly message: string | null;
}

export interface AiNarrativeSlot {
  readonly intent: AiKeyNodeIntent;
  readonly source: 'DEEPSEEK' | 'LOCAL_FALLBACK' | 'PENDING';
  readonly speaker: string;
  readonly narrative: string;
  readonly mood: AiNarrationMood;
  readonly latencyMs: number;
  readonly fallbackReason?: string;
  readonly day: number;
}

export interface AiRuntimeSettings {
  readonly enabled: boolean;
  readonly apiKey: string;
  readonly simulateFault: AiFaultSimulationMode;
}

export interface AiNarrativeFeedState {
  readonly pendingIntent: AiKeyNodeIntent | null;
  readonly tavernGossip: AiNarrativeSlot | null;
  readonly questHandin: AiNarrativeSlot | null;
  readonly victoryNarrative: AiNarrativeSlot | null;
  readonly ecologyEvent: AiNarrativeSlot | null;
  readonly breaker: AiBreakerSnapshot;
}

const AI_CONFIG_STORAGE_KEY = 'kalain_m6_ai_config_v1';

function getSafeLocalStorage(): { getItem(k: string): string | null; setItem(k: string, v: string): void } | null {
  const g = globalThis as { localStorage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
  return g.localStorage ?? null;
}

function readInitialAiSettings(): AiRuntimeSettings {
  const fallback: AiRuntimeSettings = {
    enabled: true,
    apiKey: '',
    simulateFault: 'NONE',
  };
  const storage = getSafeLocalStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiRuntimeSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      simulateFault: 'NONE',
    };
  } catch {
    return fallback;
  }
}

function persistAiSettings(cfg: AiRuntimeSettings): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({ enabled: cfg.enabled, apiKey: cfg.apiKey }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function createInitialAiFeed(): AiNarrativeFeedState {
  return {
    pendingIntent: null,
    tavernGossip: null,
    questHandin: null,
    victoryNarrative: null,
    ecologyEvent: null,
    breaker: aiNarrator.breaker.getSnapshot(),
  };
}

export interface GameStoreState {
  readonly hydrated: boolean;
  readonly gameState: GameState | null;
  readonly activeFacility: FacilityId;
  readonly showTrialArena: boolean;
  readonly showDebugDrawer: boolean;
  readonly notice: UiNotice | null;
  readonly saveMeta: SaveMetaState;
  readonly aiSettings: AiRuntimeSettings;
  readonly aiNarrative: AiNarrativeFeedState;

  hydrateFromStorage: () => Promise<void>;
  startNewGame: (playerName: string, classId: string, seed?: string) => Promise<void>;
  setActiveFacility: (facility: FacilityId) => void;
  setShowTrialArena: (show: boolean) => void;
  setShowDebugDrawer: (show: boolean) => void;
  clearNotice: () => void;

  // M6 DeepSeek 关键节点控制与熔断管理（绝不修改任何游戏数值）
  setAiEnabled: (enabled: boolean) => void;
  setDeepseekApiKey: (apiKey: string) => void;
  setAiSimulateFault: (mode: AiFaultSimulationMode) => void;
  resetAiBreaker: () => void;

  travel: (targetNodeId: string) => void;
  returnToTown: () => void;
  engageRoadBlockade: (edgeId: string) => void;
  gather: () => void;
  explore: () => void;
  combatAction: (action: CombatAction) => void;
  dismissCombat: () => void;
  craft: (recipeId: string) => void;
  equip: (equipmentId: string) => void;
  unequip: (slot: EquipmentSlot) => void;
  buyMaterial: (materialId: string, qty: number) => void;
  buyConsumable: (consumableId: string, qty: number) => void;
  sellMaterial: (materialId: string, qty: number) => void;
  sellConsumable: (consumableId: string, qty: number) => void;
  sellEquipment: (equipmentId: string, qty?: number) => void;
  acceptQuest: (questId: string) => void;
  completeQuest: (questId: string) => void;
  useConsumable: (consumableId: string) => void;
  restAtTavern: () => void;
  listenGossip: () => void;
  promoteClass: (targetClassId: string) => void;
  chooseStoryBranch: (chapterId: string, choiceId: string) => void;
  hireCompanion: (companionId: string) => void;
  resolveWildEvent: (choiceId: string) => void;

  // M4/M5/M6 世界日推进与制作人验收调试指令（纯引擎驱动）
  advanceDay: () => void;
  advanceDays: (days: number) => void;
  debugCullPrey: (regionId: string, kills?: number) => void;
  debugSurgePredator: (regionId: string) => void;
  debugClearPredators: (regionId: string, kills?: number) => void;
  debugPreparePromotion: () => void;
  debugStartBoss: () => void;

  exportSaveJson: () => Promise<string | null>;
  importSaveJson: (rawJson: string) => Promise<boolean>;
  resetSaveToNewGame: () => Promise<void>;
}

// 串行化持久化队列，避免高频连续点击时双槽写入竞态
let persistQueue: Promise<void> = Promise.resolve();
// 递增序列号防止乱序响应覆盖最新叙事
let aiRequestSeq = 0;

function enqueuePersist(
  nextState: GameState,
  events: readonly FactEvent[],
  set: (partial: Partial<GameStoreState>) => void,
): Promise<void> {
  set({
    saveMeta: {
      status: 'SAVING',
      savedAt: null,
      checksum: null,
      message: '正在写入双槽存档…',
    },
  });

  const task = persistQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        const res = await saveGameDualSlot(kalainDb, nextState, events);
        set({
          saveMeta: {
            status: 'SAVED',
            savedAt: res.savedAt,
            checksum: res.checksum,
            message: `已自动双槽存档（校验 ${res.checksum.slice(0, 8)}）`,
          },
        });
      } catch (err) {
        set({
          saveMeta: {
            status: 'ERROR',
            savedAt: null,
            checksum: null,
            message: `自动存档失败：${err instanceof Error ? err.message : String(err)}`,
          },
        });
      }
    });

  persistQueue = task;
  return task;
}

type AiSlotKey = 'tavernGossip' | 'questHandin' | 'victoryNarrative' | 'ecologyEvent';

export const useGameStore = create<GameStoreState>((set, get) => {
  const triggerKeyNodeNarration = (
    slotKey: AiSlotKey,
    req: AiNarrationRequest,
    day: number,
  ) => {
    const seq = ++aiRequestSeq;
    const settings = get().aiSettings;

    // 事实先行：先立即展示本地模板占位，保持 UI 零阻塞
    const pendingSlot: AiNarrativeSlot = {
      intent: req.intent,
      source: settings.enabled ? 'PENDING' : 'LOCAL_FALLBACK',
      speaker: req.fallbackSpeaker,
      narrative: req.fallbackText,
      mood: 'CALM',
      latencyMs: 0,
      day,
    };

    set((prev) => ({
      aiNarrative: {
        ...prev.aiNarrative,
        pendingIntent: settings.enabled ? req.intent : null,
        [slotKey]: pendingSlot,
        breaker: aiNarrator.breaker.getSnapshot(),
      },
    }));

    void aiNarrator
      .narrate(req, {
        enabled: settings.enabled,
        apiKey: settings.apiKey,
        simulateFault: settings.simulateFault,
      })
      .then((res) => {
        if (seq !== aiRequestSeq && get().aiNarrative[slotKey]?.intent !== req.intent) {
          return;
        }
        const settledSlot: AiNarrativeSlot = {
          intent: res.intent,
          source: res.source,
          speaker: res.speaker,
          narrative: res.narrative,
          mood: res.mood,
          latencyMs: res.latencyMs,
          fallbackReason: res.fallbackReason,
          day,
        };
        set((prev) => ({
          aiNarrative: {
            ...prev.aiNarrative,
            pendingIntent: prev.aiNarrative.pendingIntent === req.intent ? null : prev.aiNarrative.pendingIntent,
            [slotKey]: settledSlot,
            breaker: res.breaker,
          },
        }));
      });
  };

  const maybeTriggerEcologyNarration = (state: GameState, events: readonly FactEvent[]) => {
    const major = events.find(
      (e) =>
        e.type === 'ECOLOGY_EVENT_TRIGGERED' ||
        e.type === 'EMERGENCY_QUEST_UNLOCKED' ||
        (e.type === 'ROAD_STATUS_CHANGED' &&
          (e.payload.to === 'HAZARD' || e.payload.to === 'BLOCKED')),
    );
    if (!major) return;
    const fallbackText = state.dailyBriefings[0]?.text ?? major.message;
    triggerKeyNodeNarration(
      'ecologyEvent',
      buildMajorEcologyEventRequest(state, events, fallbackText),
      state.world.day,
    );
  };

  const applyEngineAction = <TMeta,>(
    runner: (state: GameState) => EngineActionOutcome<TMeta>,
    successNotice?: (outcome: EngineActionOutcome<TMeta>) => string | null,
    onCommitted?: (outcome: EngineActionOutcome<TMeta>, prev: GameState) => void,
  ) => {
    const current = get().gameState;
    if (!current) {
      return;
    }
    const outcome = runner(current);
    if (!outcome.ok) {
      set({
        notice: {
          type: 'error',
          text: outcome.reason ?? '操作无法执行。',
        },
      });
      return;
    }

    const noticeText = successNotice ? successNotice(outcome) : null;
    set({
      gameState: outcome.state,
      notice: noticeText ? { type: 'success', text: noticeText } : null,
    });
    void enqueuePersist(outcome.state, outcome.events, set);
    if (onCommitted) {
      onCommitted(outcome, current);
    }
  };

  return {
    hydrated: false,
    gameState: null,
    activeFacility: 'guild',
    showTrialArena: false,
    showDebugDrawer: false,
    notice: null,
    saveMeta: {
      status: 'IDLE',
      savedAt: null,
      checksum: null,
      message: null,
    },
    aiSettings: readInitialAiSettings(),
    aiNarrative: createInitialAiFeed(),

    hydrateFromStorage: async () => {
      try {
        const loaded = await loadGameDualSlot(kalainDb);
        if (loaded.status === 'LOADED_ACTIVE') {
          set({
            hydrated: true,
            gameState: loaded.state,
            saveMeta: {
              status: 'SAVED',
              savedAt: loaded.savedAt,
              checksum: loaded.checksum,
              message: `已从本地主槽恢复存档（校验 ${loaded.checksum.slice(0, 8)}）`,
            },
          });
        } else if (loaded.status === 'RECOVERED_FROM_BACKUP') {
          set({
            hydrated: true,
            gameState: loaded.state,
            notice: {
              type: 'warning',
              text: loaded.warning,
            },
            saveMeta: {
              status: 'RECOVERED',
              savedAt: loaded.savedAt,
              checksum: loaded.checksum,
              message: loaded.warning,
            },
          });
        } else if (loaded.status === 'CORRUPTED') {
          set({
            hydrated: true,
            gameState: null,
            notice: {
              type: 'error',
              text: `${loaded.error} 你可以导入 JSON 备份或新建冒险。`,
            },
            saveMeta: {
              status: 'ERROR',
              savedAt: null,
              checksum: null,
              message: loaded.error,
            },
          });
        } else {
          set({
            hydrated: true,
            gameState: null,
          });
        }
      } catch (err) {
        set({
          hydrated: true,
          gameState: null,
          notice: {
            type: 'error',
            text: `读取本地存档异常：${err instanceof Error ? err.message : String(err)}`,
          },
        });
      }
    },

    startNewGame: async (playerName, classId, seed) => {
      const nextState = createNewGameState({
        playerName,
        classId,
        seed: seed || `${playerName}-${classId}-${Date.now()}`,
      });
      set({
        gameState: nextState,
        activeFacility: 'guild',
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'success',
          text: `冒险启程！已创建角色「${nextState.player.name}」并写入本地双槽存档。`,
        },
      });
      await enqueuePersist(nextState, [], set);
    },

    setActiveFacility: (facility) => set({ activeFacility: facility }),
    setShowTrialArena: (show) => set({ showTrialArena: show }),
    setShowDebugDrawer: (show) => set({ showDebugDrawer: show }),
    clearNotice: () => set({ notice: null }),

    setAiEnabled: (enabled) => {
      const next = { ...get().aiSettings, enabled };
      persistAiSettings(next);
      set({ aiSettings: next });
    },
    setDeepseekApiKey: (apiKey) => {
      const next = { ...get().aiSettings, apiKey };
      persistAiSettings(next);
      set({ aiSettings: next });
    },
    setAiSimulateFault: (simulateFault) => {
      set({ aiSettings: { ...get().aiSettings, simulateFault } });
    },
    resetAiBreaker: () => {
      aiNarrator.breaker.reset();
      set((prev) => ({
        aiNarrative: {
          ...prev.aiNarrative,
          breaker: aiNarrator.breaker.getSnapshot(),
        },
      }));
    },

    travel: (targetNodeId) =>
      applyEngineAction(
        (s) => travelToNode(s, targetNodeId),
        (out) => out.events[out.events.length - 1]?.message ?? out.events[0]?.message ?? null,
      ),

    returnToTown: () =>
      applyEngineAction(
        (s) => travelShortestPathToTown(s),
        (out) => out.events[out.events.length - 1]?.message ?? out.events[0]?.message ?? null,
      ),

    engageRoadBlockade: (edgeId) =>
      applyEngineAction(
        (s) => engageRoadBlockade(s, edgeId),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    gather: () =>
      applyEngineAction(
        (s) => gatherAtCurrentNode(s),
        (out) => out.events[0]?.message ?? null,
      ),

    explore: () =>
      applyEngineAction(
        (s) => exploreEncounter(s),
        (out) => out.events[0]?.message ?? null,
      ),

    combatAction: (action) =>
      applyEngineAction(
        (s) => dispatchCombatAction(s, action),
        undefined,
        (out, prev) => {
          // 节点 3：仅在击败精英(APEX)或区域领主(LORD)时触发 DeepSeek 战记演绎
          const prevStatus = prev.activeCombat?.status;
          const nextCombat = out.state.activeCombat;
          if (prevStatus === 'ONGOING' && nextCombat?.status === 'VICTORY') {
            const mon = getMonsterById(nextCombat.enemy.monsterId);
            if (mon.niche === 'APEX' || mon.niche === 'LORD') {
              const fallbackText =
                out.state.narrative.latestVictoryNarrative ??
                out.events[out.events.length - 1]?.message ??
                `讨伐「${mon.name}」凯旋。`;
              triggerKeyNodeNarration(
                'victoryNarrative',
                buildEliteOrBossVictoryRequest(out.state, mon.id, fallbackText),
                out.state.world.day,
              );
            }
          }
        },
      ),

    dismissCombat: () => {
      const prev = get().gameState;
      const prevCombat = prev?.activeCombat;
      const prevLoot = prev?.lastCombatLoot;
      let summaryText: string | null = null;
      if (prevCombat?.status === 'VICTORY') {
        const dropText =
          prevLoot && prevLoot.drops.length > 0
            ? ` · 战利品：${prevLoot.drops.map((d) => `${d.materialName}×${d.qty}`).join('、')}`
            : '';
        summaryText = prevLoot
          ? `讨伐「${prevCombat.enemy.name}」凯旋：经验 +${prevLoot.expReward} · 铜币 +${prevLoot.copperReward}${dropText}`
          : `已讨伐「${prevCombat.enemy.name}」，继续探索北境。`;
      } else if (prevCombat?.status === 'DEFEAT' && prevCombat.defeatRescue) {
        summaryText = `星环救援队已将你护送回灰棘堡（支付救援费 ${prevCombat.defeatRescue.copperLost} 铜，装备与材料零损失）。`;
      } else if (prevCombat?.status === 'ENEMY_FLED') {
        summaryText = `「${prevCombat.enemy.name}」遁入荒野，未结算掉落。`;
      }
      applyEngineAction(
        (s) => dismissFinishedCombat(s),
        () => summaryText,
        () => {
          set((p) => ({
            aiNarrative: { ...p.aiNarrative, victoryNarrative: null },
          }));
        },
      );
    },

    craft: (recipeId) =>
      applyEngineAction(
        (s) => craftRecipe(s, recipeId),
        (out) => out.events[0]?.message ?? null,
      ),

    equip: (equipmentId) =>
      applyEngineAction(
        (s) => equipItem(s, equipmentId),
        (out) => out.events[0]?.message ?? null,
      ),

    unequip: (slot) =>
      applyEngineAction(
        (s) => unequipSlot(s, slot),
        (out) => out.events[0]?.message ?? null,
      ),

    buyMaterial: (materialId, qty) =>
      applyEngineAction(
        (s) => buyMaterialFromShop(s, materialId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    buyConsumable: (consumableId, qty) =>
      applyEngineAction(
        (s) => buyConsumableFromShop(s, consumableId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    sellMaterial: (materialId, qty) =>
      applyEngineAction(
        (s) => sellMaterialToShop(s, materialId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    sellConsumable: (consumableId, qty) =>
      applyEngineAction(
        (s) => sellConsumableToShop(s, consumableId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    sellEquipment: (equipmentId, qty = 1) =>
      applyEngineAction(
        (s) => sellEquipmentToShop(s, equipmentId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    acceptQuest: (questId) =>
      applyEngineAction(
        (s) => acceptQuest(s, questId),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 2：重要委托交接（接取）
          const fallbackText = out.events[0]?.message ?? '委托已正式立档。';
          triggerKeyNodeNarration(
            'questHandin',
            buildKeyQuestHandinRequest(out.state, questId, 'ACCEPT', fallbackText),
            out.state.world.day,
          );
        },
      ),

    completeQuest: (questId) =>
      applyEngineAction(
        (s) => completeQuest(s, questId),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 2：重要委托交接（结算交付）
          const fallbackText = out.events[0]?.message ?? '委托已结算交付。';
          triggerKeyNodeNarration(
            'questHandin',
            buildKeyQuestHandinRequest(out.state, questId, 'COMPLETE', fallbackText),
            out.state.world.day,
          );
        },
      ),

    useConsumable: (consumableId) =>
      applyEngineAction(
        (s) => useExplorationConsumable(s, consumableId),
        (out) => out.events[0]?.message ?? null,
      ),

    restAtTavern: () =>
      applyEngineAction(
        (s) => restAtTavern(s),
        (out) => out.events[0]?.message ?? null,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      ),

    listenGossip: () =>
      applyEngineAction(
        (s) => listenTavernGossip(s),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 1：酒馆闲聊（米拉）
          const fallbackText =
            out.state.narrative.latestTavernGossip ??
            out.events[0]?.message ??
            '米拉擦着酒杯聊起了灰棘堡外头的最新风声。';
          triggerKeyNodeNarration(
            'tavernGossip',
            buildTavernGossipRequest(out.state, fallbackText),
            out.state.world.day,
          );
        },
      ),

    promoteClass: (targetClassId) =>
      applyEngineAction(
        (s) => promotePlayerClass(s, targetClassId),
        (out) => out.meta?.narrativeText ?? out.events[0]?.message ?? null,
      ),

    chooseStoryBranch: (chapterId, choiceId) =>
      applyEngineAction(
        (s) => resolveStoryChoice(s, chapterId, choiceId),
        (out) => out.meta?.choice.outcomeText ?? out.events[0]?.message ?? null,
      ),

    hireCompanion: (companionId) =>
      applyEngineAction(
        (s) => hireTavernCompanion(s, companionId),
        (out) => out.events[0]?.message ?? null,
      ),

    resolveWildEvent: (choiceId) =>
      applyEngineAction(
        (s) => resolveWildEventChoice(s, choiceId),
        (out) => out.events[0]?.message ?? null,
      ),

    advanceDay: () =>
      applyEngineAction(
        (s) => advanceWorldDay(s),
        (out) => {
          const notable = out.events.find(
            (e) =>
              e.type === 'ROAD_STATUS_CHANGED' ||
              e.type === 'EMERGENCY_QUEST_UNLOCKED' ||
              e.type === 'ECOLOGY_EVENT_TRIGGERED',
          );
          return notable?.message ?? out.events[0]?.message ?? null;
        },
        (out) => {
          // 节点 4：区域重大生态事件爆发
          maybeTriggerEcologyNarration(out.state, out.events);
        },
      ),

    advanceDays: (days) =>
      applyEngineAction(
        (s) => advanceWorldDays(s, days),
        (out) => `已连续推进 ${out.meta?.daysAdvanced ?? days} 个游戏日，当前为第 ${out.state.world.day} 日 08:00。`,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      ),

    debugCullPrey: (regionId, kills = 5) =>
      applyEngineAction(
        (s) => debugSimulatePreyCull(s, regionId, kills),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    debugSurgePredator: (regionId) =>
      applyEngineAction(
        (s) => debugSimulatePredatorSurge(s, regionId),
        (out) => out.events[out.events.length - 1]?.message ?? null,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      ),

    debugClearPredators: (regionId, kills = 4) =>
      applyEngineAction(
        (s) => debugSimulatePredatorClearance(s, regionId, kills),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    debugPreparePromotion: () =>
      applyEngineAction(
        (s) => debugPreparePromotionExam(s),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    debugStartBoss: () =>
      applyEngineAction(
        (s) => debugStartBossEncounter(s),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    exportSaveJson: async () => {
      const current = get().gameState;
      if (!current) {
        return null;
      }
      const json = await exportSaveToJson(current);
      set({
        notice: {
          type: 'success',
          text: '已生成带 SHA-256 校验和的 JSON 存档文件。',
        },
      });
      return json;
    },

    importSaveJson: async (rawJson) => {
      const res = await importSaveFromJson(kalainDb, rawJson);
      if (!res.ok) {
        set({
          notice: {
            type: 'error',
            text: res.error,
          },
        });
        return false;
      }
      set({
        gameState: res.state,
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'success',
          text: `导入存档成功！欢迎回来，${res.state.player.name}（Lv.${res.state.player.level}）。`,
        },
        saveMeta: {
          status: 'SAVED',
          savedAt: res.savedAt,
          checksum: res.checksum,
          message: `已导入并写入双槽存档（校验 ${res.checksum.slice(0, 8)}）`,
        },
      });
      return true;
    },

    resetSaveToNewGame: async () => {
      await persistQueue.catch(() => undefined);
      await clearAllSaves(kalainDb);
      set({
        gameState: null,
        activeFacility: 'guild',
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'info',
          text: '已清空本地存档，请创建新的开拓者开启冒险。',
        },
        saveMeta: {
          status: 'IDLE',
          savedAt: null,
          checksum: null,
          message: null,
        },
      });
    },
  };
});
