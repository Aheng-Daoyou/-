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
  readonly bountifulActive: boolean;
  readonly bountifulBonusQty: number;
  readonly verdantBonusQty?: number;
}

export interface TavernGossipResultMeta {
  readonly text: string;
  readonly templateIndex: number;
  readonly regionName: string;
  readonly hotMaterialName: string;
  readonly hotMaterialPrice: number;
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

export interface MultiHopTravelResultMeta {
  readonly fromNodeId: string;
  readonly targetNodeId: string;
  readonly arrivedNodeId: string;
  readonly routeNodeIds: readonly string[];
  readonly traversedNodeIds: readonly string[];
  readonly totalHoursSpent: number;
  readonly completed: boolean;
  readonly stoppedReason: 'ARRIVED' | 'BLOCKED' | 'AMBUSH' | 'WILD_EVENT' | 'FATIGUED' | null;
  readonly summaryMessage: string;
}
