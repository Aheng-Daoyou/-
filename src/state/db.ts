import Dexie, { type DexieOptions, type EntityTable } from 'dexie';

export type SaveSlotId = 'active_slot' | 'backup_slot';

export interface SaveSlotRecord {
  readonly slot: SaveSlotId;
  readonly schemaVersion: number;
  readonly savedAt: string;
  readonly checksum: string;
  readonly payload: string;
}

export interface FactLogRecord {
  readonly id?: number;
  readonly savedAt: string;
  readonly day: number;
  readonly hour: number;
  readonly type: string;
  readonly actor: string;
  readonly message: string;
}

export class KalainDatabase extends Dexie {
  saves!: EntityTable<SaveSlotRecord, 'slot'>;
  factLogs!: EntityTable<FactLogRecord, 'id'>;

  constructor(name = 'KalainRpgDB', options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      saves: 'slot, schemaVersion, savedAt',
      factLogs: '++id, savedAt, day, type',
    });
  }
}

export function createKalainDatabase(name = 'KalainRpgDB', options?: DexieOptions): KalainDatabase {
  return new KalainDatabase(name, options);
}

export const kalainDb = createKalainDatabase();
