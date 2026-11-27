import {
  getFactionById,
  getNpcById,
  getStoryChapterById,
  NPCS_DATA,
  STORY_CHAPTERS_DATA,
} from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import { addFactionReputation } from '../progression/factions.ts';
import type {
  EngineActionOutcome,
  FactEvent,
  GameState,
  NpcBondProgress,
  NpcBondTier,
  NpcProfileData,
  StoryChapterData,
  StoryChoiceData,
  StoryProgressState,
} from '../types.ts';

export interface NpcBondUpdateResult {
  readonly state: GameState;
  readonly previousAffinity: number;
  readonly newAffinity: number;
  readonly unlockedNewTier: NpcBondTier | null;
  readonly events: readonly FactEvent[];
}

export interface StoryUnlockSyncResult {
  readonly state: GameState;
  readonly newlyUnlockedIds: readonly string[];
  readonly events: readonly FactEvent[];
}

export interface StoryChoiceResolutionMeta {
  readonly chapter: StoryChapterData;
  readonly choice: StoryChoiceData;
}

export interface NpcBondView {
  readonly npc: NpcProfileData;
  readonly factionName: string;
  readonly affinity: number;
  readonly maxAffinity: number;
  readonly currentTier: NpcBondTier | null;
  readonly nextTier: NpcBondTier | null;
  readonly progressPct: number;
  readonly unlockedSecretIndices: readonly number[];
}

export interface StoryChapterView {
  readonly chapter: StoryChapterData;
  readonly status: 'LOCKED' | 'AVAILABLE' | 'COMPLETED';
  readonly chosenId: string | null;
  readonly chosenOutcomeText: string | null;
}

export function createInitialNpcBonds(): Readonly<Record<string, NpcBondProgress>> {
  const bonds: Record<string, NpcBondProgress> = {};
  for (const npc of NPCS_DATA) {
    bonds[npc.id] = {
      affinity: 0,
      unlockedSecretIndices: [],
    };
  }
  return bonds;
}

export function createInitialStoryState(): StoryProgressState {
  return {
    unlockedChapterIds: [],
    completedChapterIds: [],
    choicesMade: {},
  };
}

export function getNpcBondTier(npc: NpcProfileData, affinity: number): NpcBondTier | null {
  let matched: NpcBondTier | null = null;
  for (const tier of npc.bondTiers) {
    if (affinity >= tier.minAffinity) {
      matched = tier;
    }
  }
  return matched;
}

/**
 * 为指定 NPC 累加羁绊好感度，并在跨过 bondTiers 阈值时解锁密辛与 NPC_BOND_UP 事实事件。
 */
export function addNpcAffinity(
  state: GameState,
  npcId: string,
  delta: number,
  options: { readonly appendToLogs?: boolean } = {},
): NpcBondUpdateResult {
  if (!Number.isFinite(delta) || delta === 0) {
    const cur = state.npcBonds[npcId]?.affinity ?? 0;
    return {
      state,
      previousAffinity: cur,
      newAffinity: cur,
      unlockedNewTier: null,
      events: [],
    };
  }

  const npc = getNpcById(npcId);
  const prev = state.npcBonds[npcId] ?? { affinity: 0, unlockedSecretIndices: [] };
  const previousAffinity = Math.max(0, Math.floor(prev.affinity));
  const newAffinity = Math.max(0, Math.floor(previousAffinity + delta));

  const unlockedSet = new Set<number>(prev.unlockedSecretIndices);
  const events: FactEvent[] = [];
  let unlockedNewTier: NpcBondTier | null = null;

  npc.bondTiers.forEach((tier, idx) => {
    if (newAffinity >= tier.minAffinity && !unlockedSet.has(idx)) {
      unlockedSet.add(idx);
      unlockedNewTier = tier;
      events.push({
        turn: 0,
        type: 'NPC_BOND_UP',
        actor: 'SYSTEM',
        message: `💞 「${npc.name}」羁绊升阶至「${tier.title}」（好感 ${newAffinity}），解锁密辛：「${tier.secretNote}」`,
        payload: {
          npcId: npc.id,
          npcName: npc.name,
          tierIndex: idx,
          tierTitle: tier.title,
          affinity: newAffinity,
        },
      });
    }
  });

  const unlockedSecretIndices = [...unlockedSet].sort((a, b) => a - b);
  let nextState: GameState = {
    ...state,
    npcBonds: {
      ...state.npcBonds,
      [npc.id]: {
        affinity: newAffinity,
        unlockedSecretIndices,
      },
    },
  };

  if (options.appendToLogs !== false && events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  return {
    state: nextState,
    previousAffinity,
    newAffinity,
    unlockedNewTier,
    events,
  };
}

export function doesStoryChapterMeetCondition(
  state: GameState,
  chapter: StoryChapterData,
): boolean {
  const cond = chapter.unlockCondition;
  if (state.player.level < cond.minLevel) {
    return false;
  }
  if (state.world.day < cond.minDay) {
    return false;
  }
  if (cond.defeatedMonsterId) {
    const kills = state.codex[cond.defeatedMonsterId]?.kills ?? 0;
    if (kills < 1) {
      return false;
    }
  }
  if (cond.visitedNodeId) {
    const visited =
      state.visitedNodeIds.includes(cond.visitedNodeId) ||
      state.world.currentNodeId === cond.visitedNodeId;
    if (!visited) {
      return false;
    }
  }
  if (cond.requiredCompletedChapterId) {
    if (!state.story.completedChapterIds.includes(cond.requiredCompletedChapterId)) {
      return false;
    }
  }
  return true;
}

/**
 * 依据当前玩家等级、天数、击杀记录与前序章节完成态，解锁满足条件的主线编年史章节。
 */
export function syncStoryUnlocks(
  state: GameState,
  options: { readonly appendToLogs?: boolean } = {},
): StoryUnlockSyncResult {
  const sortedChapters = [...STORY_CHAPTERS_DATA].sort((a, b) => a.actNumber - b.actNumber);
  const unlockedSet = new Set<string>(state.story.unlockedChapterIds);
  const newlyUnlockedIds: string[] = [];
  const events: FactEvent[] = [];

  for (const chapter of sortedChapters) {
    if (unlockedSet.has(chapter.id)) {
      continue;
    }
    if (doesStoryChapterMeetCondition(state, chapter)) {
      unlockedSet.add(chapter.id);
      newlyUnlockedIds.push(chapter.id);
      events.push({
        turn: 0,
        type: 'STORY_CHAPTER_UNLOCKED',
        actor: 'SYSTEM',
        message: `📜 解锁主线编年史新章节：【${chapter.title}】—— ${chapter.subtitle}`,
        payload: {
          chapterId: chapter.id,
          actNumber: chapter.actNumber,
          title: chapter.title,
        },
      });
    }
  }

  if (newlyUnlockedIds.length === 0) {
    return {
      state,
      newlyUnlockedIds: [],
      events: [],
    };
  }

  let nextState: GameState = {
    ...state,
    story: {
      ...state.story,
      unlockedChapterIds: [...unlockedSet],
    },
  };

  if (options.appendToLogs !== false) {
    nextState = appendFactLogs(nextState, events);
  }

  return {
    state: nextState,
    newlyUnlockedIds,
    events,
  };
}

/**
 * 在已解锁且尚未完成的主线章节上做出叙事/宗教立场抉择，结算声望、NPC好感与赏金。
 */
export function resolveStoryChoice(
  state: GameState,
  chapterId: string,
  choiceId: string,
): EngineActionOutcome<StoryChoiceResolutionMeta> {
  if (!state.story.unlockedChapterIds.includes(chapterId)) {
    return {
      ok: false,
      reason: '该主线章节尚未解锁，请先满足北境历练前置条件。',
      state,
      events: [],
    };
  }

  if (state.story.completedChapterIds.includes(chapterId)) {
    return {
      ok: false,
      reason: '该主线章节已经做出抉择并载入编年史。',
      state,
      events: [],
    };
  }

  const chapter = getStoryChapterById(chapterId);
  const choice = chapter.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return {
      ok: false,
      reason: `章节「${chapter.title}」中不存在抉择分支「${choiceId}」。`,
      state,
      events: [],
    };
  }

  const choiceEvent: FactEvent = {
    turn: 0,
    type: 'STORY_CHOICE_MADE',
    actor: 'PLAYER',
    message: `📖 【${chapter.title}】选择「${choice.label}」：${choice.outcomeText}`,
    payload: {
      chapterId: chapter.id,
      actNumber: chapter.actNumber,
      choiceId: choice.id,
      factionId: choice.factionId,
      reputationDelta: choice.reputationDelta,
      npcId: choice.npcId,
      affinityDelta: choice.affinityDelta,
      copperDelta: choice.copperDelta,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: Math.max(0, state.player.copper + choice.copperDelta),
    },
    story: {
      ...state.story,
      completedChapterIds: [...state.story.completedChapterIds, chapter.id],
      choicesMade: {
        ...state.story.choicesMade,
        [chapter.id]: choice.id,
      },
    },
  };

  const collectedEvents: FactEvent[] = [choiceEvent];

  if (choice.reputationDelta !== 0) {
    const repRes = addFactionReputation(nextState, choice.factionId, choice.reputationDelta, {
      appendToLogs: false,
    });
    nextState = repRes.state;
    collectedEvents.push(...repRes.events);
  }

  if (choice.affinityDelta !== 0) {
    const bondRes = addNpcAffinity(nextState, choice.npcId, choice.affinityDelta, {
      appendToLogs: false,
    });
    nextState = bondRes.state;
    collectedEvents.push(...bondRes.events);
  }

  nextState = appendFactLogs(nextState, collectedEvents);

  const synced = syncStoryUnlocks(nextState, { appendToLogs: true });
  nextState = synced.state;
  collectedEvents.push(...synced.events);

  return {
    ok: true,
    state: nextState,
    events: collectedEvents,
    meta: {
      chapter,
      choice,
    },
  };
}

export function buildNpcBondViews(
  state: Pick<GameState, 'npcBonds'>,
): readonly NpcBondView[] {
  return NPCS_DATA.map((npc) => {
    const progress = state.npcBonds[npc.id] ?? { affinity: 0, unlockedSecretIndices: [] };
    const affinity = Math.max(0, Math.floor(progress.affinity));
    const currentTier = getNpcBondTier(npc, affinity);
    const nextTier = npc.bondTiers.find((t) => affinity < t.minAffinity) ?? null;
    const maxAffinity = npc.bondTiers[npc.bondTiers.length - 1]?.minAffinity ?? 100;
    const progressPct =
      maxAffinity > 0 ? Math.min(100, Math.round((affinity / maxAffinity) * 100)) : 100;

    return {
      npc,
      factionName: getFactionById(npc.factionId).name,
      affinity,
      maxAffinity,
      currentTier,
      nextTier,
      progressPct,
      unlockedSecretIndices: progress.unlockedSecretIndices,
    };
  });
}

export function buildStoryChapterViews(
  state: Pick<GameState, 'story'>,
): readonly StoryChapterView[] {
  return [...STORY_CHAPTERS_DATA]
    .sort((a, b) => a.actNumber - b.actNumber)
    .map((chapter) => {
      const completed = state.story.completedChapterIds.includes(chapter.id);
      const unlocked = state.story.unlockedChapterIds.includes(chapter.id);
      const chosenId = state.story.choicesMade[chapter.id] ?? null;
      const chosenChoice = chosenId
        ? (chapter.choices.find((c) => c.id === chosenId) ?? null)
        : null;

      return {
        chapter,
        status: completed ? 'COMPLETED' : unlocked ? 'AVAILABLE' : 'LOCKED',
        chosenId,
        chosenOutcomeText: chosenChoice?.outcomeText ?? null,
      };
    });
}
