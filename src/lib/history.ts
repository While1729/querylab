import type { FavoriteQuery, QueryHistoryEntry } from './types';

export const HISTORY_STORAGE_KEY = 'querylab.history.v1';
export const FAVORITES_STORAGE_KEY = 'querylab.favorites.v1';
export const HISTORY_LIMIT = 60;
export const FAVORITES_LIMIT = 50;

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeSqlKey(sql: string): string {
  return sql.replace(/\r\n/g, '\n').trim();
}

export function loadHistory(): QueryHistoryEntry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueryHistoryEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as QueryHistoryEntry).id === 'string' &&
        typeof (item as QueryHistoryEntry).sql === 'string' &&
        typeof (item as QueryHistoryEntry).executedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveHistory(entries: QueryHistoryEntry[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)));
  } catch {
    // Storage can be full or disabled (private mode); history simply won't persist.
  }
}

export function addHistoryEntry(entries: QueryHistoryEntry[], entry: QueryHistoryEntry): QueryHistoryEntry[] {
  const key = normalizeSqlKey(entry.sql);
  const withoutDuplicate = entries.filter((item) => normalizeSqlKey(item.sql) !== key);
  return [entry, ...withoutDuplicate].slice(0, HISTORY_LIMIT);
}

export function loadFavorites(): FavoriteQuery[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FavoriteQuery =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as FavoriteQuery).id === 'string' &&
        typeof (item as FavoriteQuery).sql === 'string' &&
        typeof (item as FavoriteQuery).savedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveFavorites(entries: FavoriteQuery[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(entries.slice(0, FAVORITES_LIMIT)));
  } catch {
    // Ignore quota/security errors.
  }
}

export function isFavoriteSql(favorites: FavoriteQuery[], sql: string): boolean {
  const key = normalizeSqlKey(sql);
  return favorites.some((item) => normalizeSqlKey(item.sql) === key);
}

export function toggleFavoriteSql(favorites: FavoriteQuery[], sql: string, now = Date.now(), id = `fav-${now}-${Math.random().toString(36).slice(2, 8)}`): FavoriteQuery[] {
  const key = normalizeSqlKey(sql);
  if (!key) return favorites;
  if (isFavoriteSql(favorites, key)) {
    return favorites.filter((item) => normalizeSqlKey(item.sql) !== key);
  }
  return [{ id, sql: key, savedAt: now }, ...favorites].slice(0, FAVORITES_LIMIT);
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Stable, readable id for history entries derived from time and SQL content. */
export function makeHistoryId(sql: string, now = Date.now()): string {
  return `h-${now.toString(36)}-${hashString(normalizeSqlKey(sql))}`;
}

/** Short one-line title for a SQL snippet in history / favorites lists. */
export function summarizeSql(sql: string, maxLength = 86): string {
  const withoutComments = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutComments.length <= maxLength) return withoutComments;
  return `${withoutComments.slice(0, maxLength - 1)}…`;
}