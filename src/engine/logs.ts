import type { FactEvent, GameLogEntry, GameState } from './types.ts';

export const MAX_GAME_LOGS = 150;

export function appendFactLogs(state: GameState, events: readonly FactEvent[]): GameState {
  if (events.length === 0) {
    return state;
  }

  let nextId = state.nextLogId;
  const appended: GameLogEntry[] = [];
  for (const ev of events) {
    appended.push({
      id: nextId,
      day: state.world.day,
      hour: state.world.hour,
      type: ev.type,
      actor: ev.actor,
      message: ev.message,
    });
    nextId += 1;
  }

  const combined = [...state.logs, ...appended];
  const trimmed =
    combined.length > MAX_GAME_LOGS ? combined.slice(combined.length - MAX_GAME_LOGS) : combined;

  return {
    ...state,
    nextLogId: nextId,
    logs: trimmed,
  };
}

export function adjustRecordCount(
  record: Readonly<Record<string, number>>,
  key: string,
  delta: number,
): Readonly<Record<string, number>> {
  const current = Math.max(0, Math.floor(record[key] ?? 0));
  const nextValue = current + delta;
  if (nextValue < 0) {
    throw new Error(`Inventory count underflow for ${key}: ${current} + (${delta})`);
  }
  const copy: Record<string, number> = { ...record };
  if (nextValue === 0) {
    delete copy[key];
  } else {
    copy[key] = nextValue;
  }
  return copy;
}
