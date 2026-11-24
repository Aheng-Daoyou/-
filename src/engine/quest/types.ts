import type { QuestData, QuestObjective, QuestStatus } from '../types.ts';

export interface QuestObjectiveProgressView {
  readonly objective: QuestObjective;
  readonly label: string;
  readonly current: number;
  readonly required: number;
  readonly satisfied: boolean;
}

export interface QuestView {
  readonly questId: string;
  readonly name: string;
  readonly category: QuestData['category'];
  readonly triggerEdgeId: string | null;
  readonly factionId: string;
  readonly factionName: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly description: string;
  readonly repeatable: boolean;
  readonly status: QuestStatus;
  readonly completedCount: number;
  readonly objectives: readonly QuestObjectiveProgressView[];
  readonly rewards: {
    readonly copper: number;
    readonly exp: number;
    readonly reputation: number;
  };
  readonly canAccept: boolean;
  readonly canComplete: boolean;
}
