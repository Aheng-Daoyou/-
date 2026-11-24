export interface CreateNewGameOptions {
  readonly playerName: string;
  readonly classId: string;
  readonly seed?: number | string;
}

export interface GatherDropSummary {
  readonly materialId: string;
  readonly materialName: string;
  readonly qty: number;
}

export interface GatherResultMeta {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly drops: readonly GatherDropSummary[];
}

export interface TravelResultMeta {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly travelHours: number;
  readonly day: number;
  readonly hour: number;
}
