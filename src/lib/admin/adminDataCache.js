// Lightweight in-memory stale-while-revalidate cache for Creator Studio lists.
// Cleared on logout so session data never persists across accounts.

const store = new Map();
const inFlight = new Map();

export const PHOTOGRAPHY_CACHE_KEY = 'photography:list';
export const FILMS_CACHE_KEY = 'films:list';
export const HUB_RESOURCES_CACHE_KEY = 'hub_resources:list';

export function getCachedAdminData(key) {
  return store.has(key) ? store.get(key) : null;
}

export function setCachedAdminData(key, value) {
  store.set(key, value);
  return value;
}

export function invalidateAdminData(key) {
  if (key) store.delete(key);
}

export function clearAdminDataCache() {
  store.clear();
  inFlight.clear();
}

export function prefetchAdminData(key, loader, { force = false } = {}) {
  if (!force && store.has(key)) return Promise.resolve(store.get(key));
  if (inFlight.has(key)) return inFlight.get(key);

  const promise = Promise.resolve()
    .then(loader)
    .then((data) => {
      store.set(key, data);
      return data;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}
