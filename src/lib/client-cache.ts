'use client';

interface CacheEntry<T> {
  value: T;
  timestamp: number;
}

const store = new Map<string, CacheEntry<unknown>>();

export function readClientCache<T>(key: string, maxAgeMs = 60_000): { data: T; isFresh: boolean } | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  const age = Date.now() - entry.timestamp;
  if (age > maxAgeMs) {
    store.delete(key);
    return null;
  }
  return { data: entry.value, isFresh: age < 15_000 };
}

export function writeClientCache<T>(key: string, value: T): void {
  store.set(key, { value, timestamp: Date.now() });
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
