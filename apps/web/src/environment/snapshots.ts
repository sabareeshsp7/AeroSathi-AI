import type { z } from 'zod';
const store = 'aerosathi-public-snapshots-v1';
const allowed = new Set([
  'air-quality/current',
  'air-quality/regional',
  'air-quality/forecast',
  'weather/current',
  'weather/forecast',
]);
const limit = 16;
const maxAge = 24 * 3_600_000;

export function snapshotKey(path: string, params: Record<string, string>) {
  if (
    !allowed.has(path) ||
    !params.city ||
    !params.lat ||
    !params.lon ||
    Object.keys(params).some((key) => !['city', 'lat', 'lon'].includes(key))
  )
    return null;
  return (
    '/offline-data/' +
    path +
    '?' +
    new URLSearchParams({ city: params.city, lat: params.lat, lon: params.lon }).toString()
  );
}
async function getStore(key: string | null) {
  return key && typeof caches !== 'undefined' ? await caches.open(store) : null;
}
export async function storeSnapshot(key: string | null, body: unknown) {
  if (
    !key ||
    !body ||
    typeof body !== 'object' ||
    !('data' in body) ||
    !Array.isArray(body.data) ||
    body.data.length === 0 ||
    ('mode' in body && (body.mode === 'stale' || body.mode === 'unavailable'))
  )
    return;
  try {
    const cache = await getStore(key);
    if (!cache) return;
    await cache.delete(key);
    await cache.put(
      key,
      new Response(JSON.stringify(body), { headers: { 'x-saved-at': String(Date.now()) } }),
    );
    const keys = await cache.keys();
    for (const item of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(item);
  } catch {
    /* Restricted storage leaves online data available. */
  }
}
export async function readSnapshot<T>(
  key: string | null,
  schema: z.ZodType<T>,
): Promise<T | undefined> {
  if (!key) return;
  try {
    const cache = await getStore(key);
    const response = await cache?.match(key);
    if (!response) return;
    if (Date.now() - Number(response.headers.get('x-saved-at')) > maxAge) {
      await cache?.delete(key);
      return;
    }
    const body = await response.json();
    if (!Array.isArray(body.data)) return;
    const tagged = {
      ...body,
      data: body.data.map((row: object) => ({ ...row, cacheStatus: 'cached', freshness: 'stale' })),
    };
    if (tagged.mode === 'observed') tagged.mode = 'stale';
    const parsed = schema.safeParse(tagged);
    if (parsed.success) {
      window.dispatchEvent(new Event('aerosathi-snapshot'));
      return parsed.data;
    }
  } catch {
    /* A corrupt or inaccessible entry is unavailable. */
  }
}
