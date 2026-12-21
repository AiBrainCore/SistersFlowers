type Entry = { expiresAt: number; value: unknown };

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export const AUTOCOMPLETE_CACHE_MS = 10 * 60 * 1000;
export const PLACE_CACHE_MS = 24 * 60 * 60 * 1000;
export const ROUTE_CACHE_MS = 6 * 60 * 60 * 1000;

export async function remember<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
): Promise<{ value: T; cache: "hit" | "miss" | "dedupe" }> {
  const now = Date.now();
  const cached = store.get(key);
  if (cached && cached.expiresAt > now) {
    return { value: cached.value as T, cache: "hit" };
  }
  const pending = inflight.get(key);
  if (pending) {
    return { value: (await pending) as T, cache: "dedupe" };
  }
  const task = load()
    .then((value) => {
      store.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, task);
  return { value: await task, cache: "miss" };
}

export function clearDeliveryCache() {
  store.clear();
  inflight.clear();
}
