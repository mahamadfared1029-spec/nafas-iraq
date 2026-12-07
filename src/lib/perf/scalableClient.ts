/**
 * NAFAS | نَفَس — Client Scalability Layer (Pillars 1, 2 & 5)
 *
 * Pillar 1 (Caching Layer): `nafasCache.staleWhileRevalidate` + prefix invalidation
 * Pillar 2 (Rate Limiting): Sliding-window `assertClientRateLimit` + `RateLimitError`
 * Pillar 5 (Load Resilience): `dedupeInFlight` request coalescing for burst immunity
 */

interface CacheEntry<T> {
  value: T;
  updatedAt: number;
  ttlMs: number;
  staleMs: number;
}

export interface StaleWhileRevalidateOptions {
  ttlMs?: number;
  staleMs?: number;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const rateLimitBuckets = new Map<string, number[]>();

const MAX_CACHE_ENTRIES = 200;

function evictOldestIfNeeded() {
  if (cacheStore.size < MAX_CACHE_ENTRIES) return;
  const firstKey = cacheStore.keys().next().value;
  if (typeof firstKey === 'string') {
    cacheStore.delete(firstKey);
  }
}

/**
 * Coalesces concurrent identical async calls into a single active Promise.
 */
export function dedupeInFlight<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const wrapped = Promise.resolve()
    .then(() => fetcher())
    .finally(() => {
      if (inFlightRequests.get(key) === wrapped) {
        inFlightRequests.delete(key);
      }
    });

  inFlightRequests.set(key, wrapped);
  return wrapped;
}

export const nafasCache = {
  async staleWhileRevalidate<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: StaleWhileRevalidateOptions = {}
  ): Promise<T> {
    const ttlMs = Math.max(0, options.ttlMs ?? 30_000);
    const staleMs = Math.max(0, options.staleMs ?? 120_000);
    const now = Date.now();
    const cached = cacheStore.get(key) as CacheEntry<T> | undefined;

    if (cached) {
      const age = now - cached.updatedAt;
      if (age <= cached.ttlMs) {
        return cached.value;
      }
      if (age <= cached.ttlMs + cached.staleMs) {
        // Serve stale value immediately and refresh quietly in the background
        void dedupeInFlight(key, async () => {
          const fresh = await fetcher();
          evictOldestIfNeeded();
          cacheStore.set(key, {
            value: fresh,
            updatedAt: Date.now(),
            ttlMs,
            staleMs,
          });
          return fresh;
        }).catch(() => {
          // Preserve stale entry silently when background refresh fails
        });
        return cached.value;
      }
    }

    const freshValue = await dedupeInFlight(key, fetcher);
    evictOldestIfNeeded();
    cacheStore.set(key, {
      value: freshValue,
      updatedAt: Date.now(),
      ttlMs,
      staleMs,
    });
    return freshValue;
  },

  invalidate(prefixOrKey?: string): void {
    if (!prefixOrKey) {
      cacheStore.clear();
      return;
    }
    for (const k of Array.from(cacheStore.keys())) {
      if (k === prefixOrKey || k.startsWith(prefixOrKey)) {
        cacheStore.delete(k);
      }
    }
  },

  size(): number {
    return cacheStore.size;
  },
};

export const invalidateCache = nafasCache.invalidate;

export class RateLimitError extends Error {
  public readonly retryAfterMs: number;
  public readonly bucket: string;

  constructor(bucket: string, retryAfterMs: number, message: string) {
    super(message);
    this.name = 'RateLimitError';
    this.bucket = bucket;
    this.retryAfterMs = retryAfterMs;
  }
}

export function assertClientRateLimit(
  bucket: string,
  maxHits: number,
  windowMs: number,
  customMessageAr?: string
): void {
  const now = Date.now();
  const safeMax = Math.max(1, Math.floor(maxHits));
  const safeWindow = Math.max(250, Math.floor(windowMs));

  const timestamps = (rateLimitBuckets.get(bucket) || []).filter(
    (ts) => now - ts < safeWindow
  );

  if (timestamps.length >= safeMax) {
    const oldest = timestamps[0] ?? now;
    const retryAfterMs = Math.max(250, safeWindow - (now - oldest));
    const retrySec = Math.max(1, Math.ceil(retryAfterMs / 1000));
    rateLimitBuckets.set(bucket, timestamps);
    throw new RateLimitError(
      bucket,
      retryAfterMs,
      customMessageAr || `تم تجاوز الحد المسموح مؤقتاً. يرجى الانتظار ${retrySec} ثانية ثم المحاولة مجدداً.`
    );
  }

  timestamps.push(now);
  rateLimitBuckets.set(bucket, timestamps);
}

export function resetClientRateLimits(bucket?: string): void {
  if (!bucket) {
    rateLimitBuckets.clear();
    return;
  }
  rateLimitBuckets.delete(bucket);
}
