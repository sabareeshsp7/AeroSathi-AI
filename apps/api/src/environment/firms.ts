import { z } from 'zod';
import { FireResult, Hotspot } from '../../../../packages/contracts/src/regional.js';
import { readUpstreamText } from '../http-body.js';

type FireResult = z.infer<typeof FireResult>;
type Bounds = FireResult['bounds'];
const halfMinute = 30_000;
const source = 'VIIRS_NOAA20_NRT';
const confidence = {
  l: 'low',
  n: 'nominal',
  h: 'high',
  low: 'low',
  nominal: 'nominal',
  high: 'high',
} as const;
function columns(line: string) {
  return line.split(',').map((field) => field.trim().replace(/^"(.*)"$/, '$1'));
}

export function parseFirms(csv: string, bounds: Bounds, now: number): FireResult {
  const [header, ...rows] = csv
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/);
  const names = columns(header ?? '');
  if (
    !['latitude', 'longitude', 'acq_date', 'acq_time', 'satellite', 'instrument'].every((name) =>
      names.includes(name),
    )
  ) {
    throw new Error('invalid_feed');
  }
  let invalidRows = 0;
  let validRows = 0;
  const seen = new Set<string>();
  const detections = rows
    .flatMap((line) => {
      if (!line.trim()) return [];
      const fields = columns(line);
      const get = (name: string) => fields[names.indexOf(name)] ?? '';
      const latitude = get('latitude'),
        longitude = get('longitude');
      const date = get('acq_date'),
        rawTime = get('acq_time');
      const time = /^\d{1,4}$/.test(rawTime) ? rawTime.padStart(4, '0') : '';
      const code = get('confidence').toLowerCase();
      const record = Hotspot.safeParse({
        latitude: latitude ? Number(latitude) : NaN,
        longitude: longitude ? Number(longitude) : NaN,
        acquiredAt: time ? date + 'T' + time.slice(0, 2) + ':' + time.slice(2) + ':00Z' : '',
        satellite: get('satellite'),
        instrument: get('instrument'),
        confidence: Object.hasOwn(confidence, code)
          ? confidence[code as keyof typeof confidence]
          : null,
      });
      if (!record.success || !record.data.satellite || !record.data.instrument) {
        invalidRows++;
        return [];
      }
      validRows++;
      const row = record.data;
      const age = now - Date.parse(row.acquiredAt);
      if (
        age < -halfMinute ||
        age > 48 * 3_600_000 ||
        row.longitude < bounds[0] ||
        row.latitude < bounds[1] ||
        row.longitude > bounds[2] ||
        row.latitude > bounds[3]
      )
        return [];
      const id = JSON.stringify(row);
      if (seen.has(id)) return [];
      seen.add(id);
      return [row];
    })
    .sort((a, b) => b.acquiredAt.localeCompare(a.acquiredAt));
  if (!validRows && invalidRows) throw new Error('invalid_feed');
  return FireResult.parse({
    data: detections.slice(0, 100),
    omitted: Math.max(0, detections.length - 100),
    invalidRows,
    retrievedAt: new Date(now).toISOString(),
    cached: false,
    bounds,
  });
}

const coordinates = z.object({
  lat: z
    .string()
    .regex(/^-?\d+(?:\.\d+)?$/)
    .transform(Number)
    .pipe(z.number().min(6).max(39)),
  lon: z
    .string()
    .regex(/^-?\d+(?:\.\d+)?$/)
    .transform(Number)
    .pipe(z.number().min(67).max(99)),
});

export function firmsHandler(key: string | undefined, fetcher: typeof fetch = fetch) {
  const cache = new Map<string, FireResult>();
  const outstanding = new Map<string, Promise<FireResult>>();
  let cooldown = 0;
  let slot = -1;
  let count = 0;
  return async (query: URLSearchParams) => {
    const location = coordinates.safeParse(Object.fromEntries(query));
    if (!location.success) return { status: 400, jsonBody: { code: 'invalid_region' } };
    if (!key || !/^[a-zA-Z0-9_-]+$/.test(key))
      return { status: 503, jsonBody: { code: 'not_configured' } };
    const lat = Math.round(location.data.lat * 2) / 2;
    const lon = Math.round(location.data.lon * 2) / 2;
    const bounds: Bounds = [lon - 1, lat - 1, lon + 1, lat + 1];
    const region = bounds.join(',');
    const now = Date.now();
    const cached = cache.get(region);
    if (cached && now - Date.parse(cached.retrievedAt) < 600_000)
      return { status: 200, jsonBody: { ...cached, cached: true } };
    if (now < cooldown) return { status: 429, jsonBody: { code: 'rate_limited' } };
    const epoch = Math.floor(now / 60_000);
    if (slot !== epoch) {
      slot = epoch;
      count = 0;
    }
    let request = outstanding.get(region);
    if (!request) {
      if (count >= 12 || outstanding.size >= 4)
        return { status: 429, jsonBody: { code: 'rate_limited' } };
      count++;
      request = (async () => {
        const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${key}/${source}/${region}/3`;
        const response = await fetcher(url, {
          signal: AbortSignal.timeout(6000),
          redirect: 'error',
        });
        if (response.status === 429) cooldown = now + 600_000;
        if (!response.ok) throw new Error('upstream');
        const csv = await readUpstreamText(response, 524_288);
        if (/transaction limit/i.test(csv.slice(0, 200))) {
          cooldown = now + 600_000;
          throw new Error('upstream');
        }
        const result = parseFirms(csv, bounds, Date.now());
        if (cache.size >= 96) {
          const oldest = cache.keys().next().value;
          if (oldest) cache.delete(oldest);
        }
        cache.set(region, result);
        return result;
      })().finally(() => outstanding.delete(region));
      outstanding.set(region, request);
    }
    try {
      return { status: 200, jsonBody: await request };
    } catch {
      return {
        status: now < cooldown ? 429 : 502,
        jsonBody: { code: now < cooldown ? 'rate_limited' : 'upstream_error' },
      };
    }
  };
}
