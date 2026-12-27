interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const MAX_CACHE_KEYS = 64;
const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export function resetPublicApiCache() {
  cache.clear();
  inflight.clear();
}

/**
 * 공개 읽기 API의 단기 프로세스 내 캐시 및 동시 요청 병합(singleflight).
 * 짧은 버스트 요청이 DB 쿼리 폭주로 이어지는 것을 완화한다.
 */
export async function getOrLoadPublicApi<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  shouldCache: (value: T) => boolean = () => true,
): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }

  const pending = inflight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = loader()
    .then((value) => {
      if (shouldCache(value)) {
        if (cache.size >= MAX_CACHE_KEYS) {
          const first = cache.keys().next().value;
          if (first !== undefined) cache.delete(first);
        }
        cache.set(key, { expiresAt: Date.now() + ttlMs, value });
      }
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    });

  inflight.set(key, promise);
  return promise;
}
