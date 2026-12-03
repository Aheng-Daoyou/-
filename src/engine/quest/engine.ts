import {
  getFactionById,
  getMaterialById,
  getMonsterById,
  getQuestById,
  getRegionById,
  QUESTS_DATA,
} from '../data.ts';
import { resolveRegionRoadDisruption } from '../ecology/engine.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { addNpcAffinity, renderTemplateFromState, syncStoryUnlocks } from '../narrative/index.ts';
import { addFactionReputation, applyExpAndLevelUp } from '../progression/index.ts';
import type {
  EngineActionOutcome,
  FactEvent,
  GameState,
  QuestData,
  QuestProgressState,
} from '../types.ts';
import type { QuestObjectiveProgressView, QuestView } from './types.ts';

export function createInitialQuestStates(): Readonly<Record<string, QuestProgressState>> {
  const map: Record<string, QuestProgressState> = {};
  for (const quest of QUESTS_DATA) {
    map[quest.id] = {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };
  }
  return map;
}

export function getQuestObjectiveProgress(
  quest: QuestData,
  progress: QuestProgressState,
  inventoryMaterials: Readonly<Record<string, number>>,
): readonly QuestObjectiveProgressView[] {
  return quest.objectives.map((objective) => {
    if (objective.type === 'DELIVER_MATERIAL') {
      const material = getMaterialById(objective.materialId);
      const owned = Math.max(0, Math.floor(inventoryMaterials[objective.materialId] ?? 0));
      return {
        objective,
        label: `交付 ${material.name}`,
        current: Math.min(owned, objective.qty),
        required: objective.qty,
        satisfied: owned >= objective.qty,
      };
    }

    const monster = getMonsterById(objective.monsterId);
    const killed = Math.max(0, Math.floor(progress.killProgress[objective.monsterId] ?? 0));
    return {
      objective,
      label: `击杀 ${monster.name}`,
      current: Math.min(killed, objective.count),
      required: objective.count,
      satisfied: killed >= objective.count,
    };
  });
}

export function isQuestSatisfied(
  quest: QuestData,
  progress: QuestProgressState,
  inventoryMaterials: Readonly<Record<string, number>>,
): boolean {
  return getQuestObjectiveProgress(quest, progress, inventoryMaterials).every((o) => o.satisfied);
}

/**
 * 同步所有 ACTIVE / READY 委托的就绪状态（例如采集、掉落、锻造或买卖导致材料变化后调用）。
 */
export function syncQuestReadiness(state: GameState): {
  readonly state: GameState;
  readonly events: readonly FactEvent[];
} {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    const progress = state.quests[quest.id];
    if (!progress) {
      continue;
    }
    if (progress.status !== 'ACTIVE' && progress.status !== 'READY') {
      continue;
    }

    const satisfied = isQuestSatisfied(quest, progress, state.player.inventory.materials);
    if (progress.status === 'ACTIVE' && satisfied) {
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'READY',
      };
      events.push({
        turn: 0,
        type: 'QUEST_READY',
        actor: 'SYSTEM',
        message: `委托「${quest.name}」目标已达成，可返回星环公会提交领取报酬！`,
        payload: { questId: quest.id },
      });
    } else if (progress.status === 'READY' && !satisfied) {
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'ACTIVE',
      };
    }
  }

  if (!changed) {
    return { state, events: [] };
  }

  const updatedState = appendFactLogs(
    {
      ...state,
      quests: nextQuests,
    },
    events,
  );
  return { state: updatedState, events };
}

/**
 * 显式 FSM 接取委托：
 * AVAILABLE -> ACTIVE（若材料目标已满足则自动再流转为 READY）；
 * 可重复委托在 COMPLETED 后亦可再次接取。
 */
export function acceptQuest(state: GameState, questId: string): EngineActionOutcome {
  let quest: QuestData;
  try {
    quest = getQuestById(questId);
  } catch {
    return { ok: false, reason: `未知委托：${questId}`, state, events: [] };
  }

  const current: QuestProgressState = state.quests[questId] ?? {
    questId: quest.id,
    status: quest.initialStatus,
    killProgress: {},
    completedCount: 0,
  };

  const isTriggerSatisfied =
    !quest.triggerCondition ||
    (quest.triggerCondition.type === 'EDGE_DISRUPTED' &&
      (state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN') !== 'OPEN');

  const canAccept =
    (current.status === 'AVAILABLE' || (current.status === 'COMPLETED' && quest.repeatable)) &&
    isTriggerSatisfied;

  if (!canAccept) {
    return {
      ok: false,
      reason:
        current.status === 'LOCKED'
          ? '该委托当前尚未解锁。'
          : current.status === 'ACTIVE' || current.status === 'READY'
            ? '该委托已在进行中。'
            : '该委托已完成且不可重复接取。',
      state,
      events: [],
    };
  }

  const renderedAccept = renderTemplateFromState(state, 'quest_accept', {
    questName: quest.name,
    playerName: state.player.name,
  });

  const acceptEvent: FactEvent = {
    turn: 0,
    type: 'QUEST_ACCEPTED',
    actor: 'PLAYER',
    message: renderedAccept.text,
    payload: {
      questId: quest.id,
      factionId: quest.factionId,
      templateIndex: renderedAccept.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedAccept.rng,
    narrative: renderedAccept.narrative,
    quests: {
      ...state.quests,
      [quest.id]: {
        ...current,
        status: 'ACTIVE',
        killProgress: {},
      },
    },
  };
  nextState = appendFactLogs(nextState, [acceptEvent]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [acceptEvent, ...synced.events],
  };
}

/**
 * 战斗击杀魔物后，自动更新所有进行中委托的击杀计数并推进状态机。
 */
export function recordQuestMonsterKill(
  state: GameState,
  monsterId: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    const progress = state.quests[quest.id];
    if (!progress || (progress.status !== 'ACTIVE' && progress.status !== 'READY')) {
      continue;
    }

    const matchingObjective = quest.objectives.find(
      (obj) => obj.type === 'KILL_MONSTER' && obj.monsterId === monsterId,
    );
    if (!matchingObjective || matchingObjective.type !== 'KILL_MONSTER') {
      continue;
    }

    const prevCount = progress.killProgress[monsterId] ?? 0;
    const nextCount = prevCount + 1;
    changed = true;
    nextQuests[quest.id] = {
      ...progress,
      killProgress: {
        ...progress.killProgress,
        [monsterId]: nextCount,
      },
    };

    const monster = getMonsterById(monsterId);
    events.push({
      turn: 0,
      type: 'QUEST_PROGRESS_UPDATED',
      actor: 'SYSTEM',
      message: `委托「${quest.name}」进度更新：击杀 ${monster.name}（${Math.min(nextCount, matchingObjective.count)}/${matchingObjective.count}）。`,
      payload: {
        questId: quest.id,
        monsterId,
        current: Math.min(nextCount, matchingObjective.count),
        required: matchingObjective.count,
      },
    });
  }

  let workingState = state;
  if (changed) {
    workingState = appendFactLogs(
      {
        ...state,
        quests: nextQuests,
      },
      events,
    );
  }

  const synced = syncQuestReadiness(workingState);
  return {
    state: synced.state,
    events: [...events, ...synced.events],
  };
}

/**
 * 提交已就绪的委托（READY -> COMPLETED），扣除交付材料并发放铜币、经验与声望。
 */
export function completeQuest(state: GameState, questId: string): EngineActionOutcome {
  let quest: QuestData;
  try {
    quest = getQuestById(questId);
  } catch {
    return { ok: false, reason: `未知委托：${questId}`, state, events: [] };
  }

  const current = state.quests[questId];
  if (!current || current.status !== 'READY') {
    return { ok: false, reason: '该委托尚未满足提交条件。', state, events: [] };
  }

  if (!isQuestSatisfied(quest, current, state.player.inventory.materials)) {
    const synced = syncQuestReadiness(state);
    return {
      ok: false,
      reason: '交付所需材料不足，委托状态已回退为进行中。',
      state: synced.state,
      events: synced.events,
    };
  }

  let nextMaterials = state.player.inventory.materials;
  for (const objective of quest.objectives) {
    if (objective.type === 'DELIVER_MATERIAL') {
      nextMaterials = adjustRecordCount(nextMaterials, objective.materialId, -objective.qty);
    }
  }

  const playerAfterDeliver = {
    ...state.player,
    copper: state.player.copper + quest.rewards.copper,
    inventory: {
      ...state.player.inventory,
      materials: nextMaterials,
    },
  };

  const levelResult = applyExpAndLevelUp(playerAfterDeliver, quest.rewards.exp);
  const faction = getFactionById(quest.factionId);
  const region = getRegionById(quest.regionId);
  const prevRep = state.reputation[quest.factionId] ?? 0;
  const nextRep = prevRep + quest.rewards.reputation;

  const renderedComplete = renderTemplateFromState(state, 'quest_complete', {
    questName: quest.name,
    playerName: state.player.name,
    regionName: region.name,
    rewardCopper: quest.rewards.copper,
    rewardReputation: quest.rewards.reputation,
  });

  const completeEvent: FactEvent = {
    turn: 0,
    type: 'QUEST_COMPLETED',
    actor: 'PLAYER',
    message: renderedComplete.text,
    payload: {
      questId: quest.id,
      factionId: quest.factionId,
      factionName: faction.name,
      rewardCopper: quest.rewards.copper,
      rewardExp: quest.rewards.exp,
      rewardReputation: quest.rewards.reputation,
      reputationAfter: nextRep,
      templateIndex: renderedComplete.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedComplete.rng,
    narrative: renderedComplete.narrative,
    player: levelResult.player,
    quests: {
      ...state.quests,
      [quest.id]: {
        ...current,
        status: 'COMPLETED',
        killProgress: {},
        completedCount: current.completedCount + 1,
      },
    },
  };

  const repResult = addFactionReputation(nextState, quest.factionId, quest.rewards.reputation, {
    appendToLogs: false,
  });
  nextState = repResult.state;

  const allEvents: FactEvent[] = [completeEvent, ...levelResult.events, ...repResult.events];
  const FACTION_LEAD_NPC: Readonly<Record<string, string>> = {
    faction_astral_ring: 'npc_erin',
    faction_anvil_hearth: 'npc_holger',
    faction_golden_scales: 'npc_liana',
    faction_emerald_vigil: 'npc_aldor',
    faction_astral_dawn: 'npc_selina',
    faction_verdant_root: 'npc_aldor',
  };
  const leadNpcId = FACTION_LEAD_NPC[quest.factionId];
  if (leadNpcId) {
    const bondRes = addNpcAffinity(nextState, leadNpcId, 10, { appendToLogs: false });
    nextState = bondRes.state;
    allEvents.push(...bondRes.events);
  }

  nextState = appendFactLogs(nextState, allEvents);

  // 若为疏通商路紧急委托，交付完成后立刻解除区域封锁/外溢并恢复道路为 OPEN（3 游戏日物价回落）
  if (quest.category === 'ROAD_CLEARANCE') {
    const roadCleared = resolveRegionRoadDisruption(
      nextState,
      quest.regionId,
      `完成紧急委托「${quest.name}」`,
    );
    nextState = roadCleared.state;
    allEvents.push(...roadCleared.events);
  }

  // 交付材料可能影响其它待提交的交付型委托
  const synced = syncQuestReadiness(nextState);
  const storySynced = syncStoryUnlocks(synced.state, { appendToLogs: true });
  return {
    ok: true,
    state: storySynced.state,
    events: [...allEvents, ...synced.events, ...storySynced.events],
  };
}

/**
 * 每日推进 Step 4：依据最新道路状态同步解锁/回收「疏通商路」紧急委托。
 */
export function syncTriggeredEmergencyQuests(
  state: GameState,
  options: { readonly appendToLogs?: boolean } = {},
): {
  readonly state: GameState;
  readonly events: readonly FactEvent[];
} {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    if (!quest.triggerCondition || quest.triggerCondition.type !== 'EDGE_DISRUPTED') {
      continue;
    }
    const progress = state.quests[quest.id] ?? {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };

    const edgeStatus = state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN';
    const isDisrupted = edgeStatus === 'HAZARD' || edgeStatus === 'BLOCKED';

    if (isDisrupted) {
      if (progress.status === 'LOCKED' || (progress.status === 'COMPLETED' && quest.repeatable)) {
        changed = true;
        nextQuests[quest.id] = {
          ...progress,
          status: 'AVAILABLE',
          killProgress: {},
        };
        events.push({
          turn: 0,
          type: 'EMERGENCY_QUEST_UNLOCKED',
          actor: 'SYSTEM',
          message: `【星环公会紧急委托】因商路受阻（${edgeStatus}），公会已挂出紧急悬赏「${quest.name}」！`,
          payload: {
            questId: quest.id,
            edgeId: quest.triggerCondition.edgeId,
            edgeStatus,
          },
        });
      }
    } else if (progress.status === 'AVAILABLE') {
      // 道路已自然恢复畅通，尚未接取的紧急疏通委托重新收起
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'LOCKED',
        killProgress: {},
      };
    }
  }

  if (!changed) {
    return { state, events: [] };
  }

  let updatedState: GameState = {
    ...state,
    quests: nextQuests,
  };
  if (options.appendToLogs !== false && events.length > 0) {
    updatedState = appendFactLogs(updatedState, events);
  }
  return { state: updatedState, events };
}

export function buildQuestViews(state: GameState): readonly QuestView[] {
  return QUESTS_DATA.map((quest) => {
    const progress: QuestProgressState = state.quests[quest.id] ?? {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };
    const faction = getFactionById(quest.factionId);
    const region = getRegionById(quest.regionId);
    const objectives = getQuestObjectiveProgress(
      quest,
      progress,
      state.player.inventory.materials,
    );
    const isTriggerSatisfied =
      !quest.triggerCondition ||
      (quest.triggerCondition.type === 'EDGE_DISRUPTED' &&
        (state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN') !== 'OPEN');
    const canAccept =
      (progress.status === 'AVAILABLE' || (progress.status === 'COMPLETED' && quest.repeatable)) &&
      isTriggerSatisfied;
    const canComplete = progress.status === 'READY' && objectives.every((o) => o.satisfied);

    return {
      questId: quest.id,
      name: quest.name,
      category: quest.category,
      triggerEdgeId: quest.triggerCondition?.edgeId ?? null,
      factionId: quest.factionId,
      factionName: faction.name,
      regionId: quest.regionId,
      regionName: region.name,
      description: quest.description,
      repeatable: quest.repeatable,
      status: progress.status,
      completedCount: progress.completedCount,
      objectives,
      rewards: quest.rewards,
      canAccept,
      canComplete,
    };
  });
}
