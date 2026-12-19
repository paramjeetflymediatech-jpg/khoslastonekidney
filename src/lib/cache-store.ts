/**
 * Lightweight process-wide TTL cache for MySQL public content reads.
 * Dramatically cuts TTFB by avoiding repeated MySQL roundtrips per request,
 * and is invalidated in O(1) whenever any Admin mutation occurs.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

declare global {
  var __khoslaContentCache: Map<string, CacheEntry<unknown>> | undefined;
  var __khoslaContentCacheVersion: number | undefined;
}

const MAX_CACHE_ENTRIES = 1200;

function getStore(): Map<string, CacheEntry<unknown>> {
  if (!globalThis.__khoslaContentCache) {
    globalThis.__khoslaContentCache = new Map();
  }
  return globalThis.__khoslaContentCache;
}

function getVersion(): number {
  if (globalThis.__khoslaContentCacheVersion === undefined) {
    globalThis.__khoslaContentCacheVersion = 1;
  }
  return globalThis.__khoslaContentCacheVersion;
}

export async function cachedQuery<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const store = getStore();
  const fullKey = `v${getVersion()}:${key}`;
  const now = Date.now();
  const hit = store.get(fullKey);

  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }

  const value = await loader();

  if (store.size >= MAX_CACHE_ENTRIES) {
    store.clear();
  }
  store.set(fullKey, { value, expiresAt: now + ttlMs });
  return value;
}

export function invalidateContentCache(): void {
  globalThis.__khoslaContentCacheVersion = getVersion() + 1;
  getStore().clear();
}
