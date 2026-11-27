import { WILD_EVENTS_DATA } from '../data.ts';
import { nextInt, type RngState } from '../rng.ts';
import type { WildEventData } from '../types.ts';

export function getWildEventsForRegion(regionId: string): readonly WildEventData[] {
  return WILD_EVENTS_DATA.filter((e) => e.regionId === regionId || e.regionId === 'ANY');
}

export function pickWildEventForRegion(
  regionId: string,
  rng: RngState,
): readonly [WildEventData, RngState] {
  const pool = getWildEventsForRegion(regionId);
  const list = pool.length > 0 ? pool : WILD_EVENTS_DATA;
  const [idx, nextRng] = nextInt(rng, 0, list.length - 1);
  return [list[idx]!, nextRng];
}
