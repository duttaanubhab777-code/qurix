import { useCallback, useEffect, useRef, useState } from "react";

const cacheStore = new Map();
const inFlightStore = new Map();

const DEFAULT_STALE_MS = 45 * 1000; // 45s fresh window
const MAX_CACHE_ENTRIES = 80;

function trimCacheIfNeeded() {
  if (cacheStore.size <= MAX_CACHE_ENTRIES) return;
  const oldestKey = cacheStore.keys().next().value;
  if (oldestKey !== undefined) cacheStore.delete(oldestKey);
}

export function getCached(key) {
  return cacheStore.get(key) || null;
}

export function setCached(key, data) {
  cacheStore.delete(key); // refresh LRU order
  cacheStore.set(key, {
    data,
    updatedAt: Date.now(),
    stale: false,
  });
  trimCacheIfNeeded();
}

/**
 * Marks matching entries stale without deleting them so UI still renders
 * instantaneously from cache while silently revalidating in the background.
 */
export function invalidateCache(prefix = "") {
  for (const [key, entry] of cacheStore.entries()) {
    if (!prefix || key.startsWith(prefix)) {
      entry.stale = true;
    }
  }
}

export function clearAllCache() {
  cacheStore.clear();
  inFlightStore.clear();
}

/**
 * Stale-While-Revalidate (SWR) React hook.
 * - Instant render from cache on revisit (zero skeleton flash).
 * - Deduplicates concurrent requests for the same key.
 * - Silently refreshes in the background when data is stale.
 */
export function useCachedQuery(
  key,
  fetcher,
  { staleTime = DEFAULT_STALE_MS, enabled = true, fallbackError = "Could not load data" } = {}
) {
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const initialEntry = enabled && key ? getCached(key) : null;
  const [data, setData] = useState(() => (initialEntry ? initialEntry.data : null));
  const [loading, setLoading] = useState(() => Boolean(enabled && key && !initialEntry));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const runFetch = useCallback(
    async ({ force = false } = {}) => {
      if (!enabled || !key) return;

      const entry = getCached(key);
      const isFresh =
        entry &&
        !entry.stale &&
        Date.now() - entry.updatedAt < staleTime;

      if (entry) {
        setData(entry.data);
        setLoading(false);
        if (!force && isFresh) return;
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        let promise = inFlightStore.get(key);
        if (!promise) {
          promise = Promise.resolve().then(() => fetcherRef.current());
          inFlightStore.set(key, promise);
        }
        const result = await promise;
        setCached(key, result);
        setData(result);
      } catch (err) {
        // Keep stale cached data visible if background refresh fails
        if (!getCached(key)) {
          setError(err?.response?.data?.message || err?.message || fallbackError);
        }
      } finally {
        inFlightStore.delete(key);
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [key, enabled, staleTime, fallbackError]
  );

  useEffect(() => {
    const entry = enabled && key ? getCached(key) : null;
    if (entry) {
      setData(entry.data);
      setLoading(false);
    } else if (enabled && key) {
      setData(null);
      setLoading(true);
    }
    runFetch();
  }, [key, enabled, runFetch]);

  const refetch = useCallback(() => runFetch({ force: true }), [runFetch]);

  return { data, loading, isRefreshing, error, refetch };
}
