import { openDB, type IDBPDatabase } from 'idb';
import { z } from 'zod';
import type { AirSnapshot } from '../core/api/types';

export type DbMode = 'real' | 'demo';

const DB_NAMES: Record<DbMode, string> = {
  real: 'breathbank-real-db',
  demo: 'breathbank-demo-db',
};
const DB_VERSION = 2;
const KV_STORE = 'kv';
const AIR_CACHE_STORE = 'airCache';

const dbPromises: Partial<Record<DbMode, Promise<IDBPDatabase>>> = {};

function getDb(mode: DbMode) {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromises[mode]) {
    dbPromises[mode] = openDB(DB_NAMES[mode], DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(KV_STORE)) {
          db.createObjectStore(KV_STORE);
        }
        if (!db.objectStoreNames.contains(AIR_CACHE_STORE)) {
          db.createObjectStore(AIR_CACHE_STORE, { keyPath: 'cell' });
        }
      },
    });
  }
  return dbPromises[mode]!;
}

export async function idbGet<T>(key: string, mode: DbMode = 'real'): Promise<T | undefined> {
  try {
    const db = await getDb(mode);
    if (!db) return undefined;
    return (await db.get(KV_STORE, key)) as T | undefined;
  } catch {
    return undefined;
  }
}

export async function idbSet(key: string, value: unknown, mode: DbMode = 'real'): Promise<void> {
  try {
    const db = await getDb(mode);
    if (!db) return;
    await db.put(KV_STORE, value, key);
  } catch {
    // ignore storage quota errors
  }
}

export async function idbClearAll(mode: DbMode = 'real'): Promise<void> {
  try {
    const db = await getDb(mode);
    if (!db) return;
    await db.clear(KV_STORE);
    await db.clear(AIR_CACHE_STORE);
  } catch {
    // ignore
  }
}

export async function getCachedAirSnapshot(cell: string, mode: DbMode = 'real'): Promise<AirSnapshot | null> {
  if (!cell) return null;
  try {
    const db = await getDb(mode);
    if (!db) return null;
    const cached = (await db.get(AIR_CACHE_STORE, cell)) as AirSnapshot | undefined;
    return cached ?? null;
  } catch {
    return null;
  }
}

export async function setCachedAirSnapshot(
  snapshot: AirSnapshot,
  mode: DbMode = 'real'
): Promise<void> {
  if (!snapshot?.cell) return;
  try {
    const db = await getDb(mode);
    if (!db) return;
    await db.put(AIR_CACHE_STORE, snapshot);
  } catch {
    // ignore
  }
}

const ExportBundleSchema = z.object({
  schemaVersion: z.number(),
  exportedAt: z.string(),
  app: z.literal('breathbank'),
  state: z.record(z.string(), z.unknown()),
});

export function validateImportedBundle(rawJson: string) {
  const parsed = JSON.parse(rawJson) as unknown;
  return ExportBundleSchema.parse(parsed);
}
