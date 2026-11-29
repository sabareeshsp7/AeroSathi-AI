import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { Coordinates, Sample } from '@aerosathi/contracts';
import { readSnapshot, snapshotKey, storeSnapshot } from './snapshots';

export const series = z.object({ data: z.array(Sample) });
export const current = series.extend({
  mode: z.enum(['observed', 'estimated', 'stale', 'unavailable']),
  issues: z.array(z.object({ provider: z.string(), code: z.string() })),
});
export const locations = z.object({
  data: z.array(
    Coordinates.extend({
      id: z.number(),
      name: z.string(),
      admin1: z.string().optional(),
      country: z.string().optional(),
      country_code: z.string().optional(),
      timezone: z.string().optional(),
    }),
  ),
});
export const stations = z.object({
  data: z.array(
    Coordinates.extend({
      stationId: z.string().regex(/^\d+$/),
      stationName: z.string(),
      originalSource: z.string(),
      sourceUrl: z.url({ protocol: /^https$/ }),
      attribution: z.string(),
      sensors: z.array(
        z.object({ id: z.number(), parameter: z.object({ name: z.string(), units: z.string() }) }),
      ),
    }),
  ),
});
export type Station = z.infer<typeof stations>['data'][number];
export type Place = {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  city?: string | undefined;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export const defaultPlace: Place = {
  name: 'Delhi',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
  city: 'Delhi',
};

const dashboardCity = Coordinates.extend({
  name: z.string().min(1).max(300),
  city: z.string().min(1).max(120),
  timezone: z.literal('Asia/Kolkata'),
});
const dashboardCityKey = 'aerosathi.dashboard-city';

export function initialDashboardPlace(): Place {
  try {
    const result = dashboardCity.safeParse(
      JSON.parse(localStorage.getItem(dashboardCityKey) ?? 'null'),
    );
    return result.success ? result.data : defaultPlace;
  } catch {
    return defaultPlace;
  }
}

export function rememberDashboardPlace(place: Place) {
  const result = dashboardCity.safeParse(place);
  if (!result.success) return;
  try {
    localStorage.setItem(dashboardCityKey, JSON.stringify(result.data));
  } catch {
    /* The in-memory city remains available. */
  }
}

export function environmentalQuery<T>(
  path: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
  enabled = true,
  staleTime = 120_000,
) {
  return queryOptions({
    queryKey: ['environment', path, params],
    enabled,
    staleTime,
    networkMode: 'offlineFirst',
    refetchOnWindowFocus: false,
    retry: (count, error) =>
      count < 1 &&
      (!(error instanceof ApiError) ||
        (error.status >= 500 &&
          !['rate_limited', 'not_configured', 'invalid_response'].includes(error.code))),
    queryFn: async ({ signal }) => {
      const key = snapshotKey(path, params);
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine)
          throw new ApiError(503, 'offline');
        const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
        const query = new URLSearchParams(params).toString();
        const response = await fetch(base + '/' + path + (query ? '?' + query : ''), {
          signal: AbortSignal.any([signal, AbortSignal.timeout(28_000)]),
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const parsed = z.object({ code: z.string() }).safeParse(body);
          throw new ApiError(response.status, parsed.success ? parsed.data.code : 'unavailable');
        }
        const parsed = schema.safeParse(body);
        if (!parsed.success) throw new ApiError(502, 'invalid_response');
        if (body && typeof body === 'object' && 'mode' in body && body.mode === 'unavailable') {
          return (await readSnapshot(key, schema)) ?? parsed.data;
        }
        await storeSnapshot(key, parsed.data);
        return parsed.data;
      } catch (error) {
        if (signal.aborted) throw error;
        const saved = await readSnapshot(key, schema);
        if (saved !== undefined) return saved;
        throw error;
      }
    },
  });
}

export function queryPoint(place: Place | null): Record<string, string> {
  return place
    ? {
        lat: place.latitude.toFixed(4),
        lon: place.longitude.toFixed(4),
        ...(place.city ? { city: place.city } : {}),
      }
    : {};
}
export function localTime(timestamp: string, timezone: string) {
  const options = {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  } as const;
  try {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: timezone }).format(
      new Date(timestamp),
    );
  } catch {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(
      new Date(timestamp),
    );
  }
}

export const labels: Record<string, string> = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  no2: 'Nitrogen dioxide',
  so2: 'Sulfur dioxide',
  co: 'Carbon monoxide',
  o3: 'Ozone',
  nh3: 'Ammonia',
  pb: 'Lead',
  temperature_2m: 'Temperature',
  relative_humidity_2m: 'Humidity',
  precipitation: 'Precipitation',
  wind_speed_10m: 'Wind speed',
  wind_direction_10m: 'Wind direction',
  visibility: 'Visibility',
  boundary_layer_height: 'Boundary layer height',
  surface_pressure: 'Surface pressure',
};
