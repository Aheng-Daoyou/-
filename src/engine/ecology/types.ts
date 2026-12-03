import type { EdgeStatus } from '../types.ts';

export interface EcologyDensity {
  readonly prey: number;
  readonly predator: number;
  readonly apex: number;
  readonly lord: number;
}

export type RegionEventType =
  | 'ROAD_BLOCKADE'
  | 'PREDATOR_SPILLOVER'
  | 'APEX_AWAKENING'
  | 'BOUNTIFUL_HARVEST';

export interface RegionActiveEvent {
  readonly id: string;
  readonly type: RegionEventType;
  readonly regionId: string;
  readonly title: string;
  readonly description: string;
  readonly startedDay: number;
  readonly affectedEdgeId: string | null;
  readonly roadStatus: EdgeStatus | null;
  readonly priority: number;
  readonly remainingDays: number | null;
  readonly spilloverDays: number;
  readonly clearedKills: number;
  readonly clearTargetKills: number;
}

export interface RegionEcologyState {
  readonly regionId: string;
  readonly density: EcologyDensity;
  readonly activeEvent: RegionActiveEvent | null;
  readonly queuedEvents: readonly RegionActiveEvent[];
  readonly eliteRespawnDaysLeft: Readonly<Record<string, number>>;
  readonly roadRecoveryDaysLeft: number;
  readonly bountifulDaysLeft: number;
}

export type BriefingSeverity = 'INFO' | 'WARN' | 'DANGER' | 'BOUNTY';

export interface EcologyBriefingItem {
  readonly id: string;
  readonly day: number;
  readonly regionId: string;
  readonly regionName: string;
  readonly severity: BriefingSeverity;
  readonly tag: string;
  readonly text: string;
}

export interface RegionEcologySummaryView {
  readonly regionId: string;
  readonly regionName: string;
  readonly density: EcologyDensity;
  readonly primaryEdgeId: string | null;
  readonly roadStatus: EdgeStatus;
  readonly activeEvent: RegionActiveEvent | null;
  readonly queuedEventCount: number;
  readonly eliteRespawnDaysLeft: Readonly<Record<string, number>>;
  readonly roadRecoveryDaysLeft: number;
  readonly bountifulDaysLeft: number;
}

export interface EcologyMarketRipple {
  readonly regionId: string;
  readonly regionName: string;
  readonly tone: 'bountiful' | 'warning' | 'danger' | 'calm';
  readonly headline: string;
  readonly detail: string;
  readonly affectedMaterialNames: readonly string[];
}
