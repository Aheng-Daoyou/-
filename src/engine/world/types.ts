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

export interface ShortestPathPlan {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly totalHours: number;
  readonly steps: number;
}

export interface ReturnToTownResultMeta extends TravelResultMeta {
  readonly routeNodeIds: readonly string[];
  readonly steps: number;
}
