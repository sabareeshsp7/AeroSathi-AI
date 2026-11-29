import { z } from 'zod';
import { RouteRequest, RouteResults } from '../../../../packages/contracts/src/transport.js';
import { distance } from '../environment/model.js';
import { readUpstreamText } from '../http-body.js';

const profiles = { walk: 'foot-walking', cycle: 'cycling-regular', car: 'driving-car' } as const;
const GeoJson = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        summary: z.object({
          distance: z.number().nonnegative(),
          duration: z.number().nonnegative(),
        }),
      }),
    }),
  ),
});
const base = 'https://api.heigit.org/openrouteservice/v2/directions/';

export function routeHandler(key: string | undefined, fetcher: typeof fetch = fetch) {
  let minute = -1;
  let remaining = 0;
  let cooldown = 0;
  return async (body: unknown) => {
    const parsed = RouteRequest.safeParse(body);
    if (!parsed.success) return { status: 400, jsonBody: { code: 'invalid_route_request' } };
    if (!key) return { status: 503, jsonBody: { code: 'not_configured' } };
    const { from, to, modes } = parsed.data;
    const coordinates = [from, to].map((point) => ({
      longitude: Number(point.longitude.toFixed(3)),
      latitude: Number(point.latitude.toFixed(3)),
    }));
    const [start, end] = coordinates;
    if (!start || !end || distance(start, end) > 100_000 || distance(start, end) < 50)
      return { status: 400, jsonBody: { code: 'route_range' } };
    const now = Date.now();
    const tick = Math.floor(now / 60_000);
    if (tick !== minute) {
      minute = tick;
      remaining = 24;
    }
    if (now < cooldown || remaining < modes.length)
      return { status: 429, jsonBody: { code: 'rate_limited' } };
    remaining -= modes.length;
    const rows = await Promise.all(
      modes.map(async (mode) => {
        try {
          const response = await fetcher(base + profiles[mode] + '/geojson', {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            headers: {
              Authorization: key,
              'Content-Type': 'application/json',
              Accept: 'application/geo+json',
            },
            body: JSON.stringify({
              coordinates: coordinates.map((point) => [point.longitude, point.latitude]),
              instructions: false,
            }),
          });
          if (response.status === 429) {
            const header = response.headers.get('retry-after');
            const wait =
              header && /^\d+$/.test(header)
                ? Number(header) * 1000
                : header
                  ? Date.parse(header) - Date.now()
                  : 60_000;
            cooldown = Date.now() + Math.min(3_600_000, Math.max(1000, wait || 60_000));
          }
          if (!response.ok) return null;
          const result = GeoJson.safeParse(JSON.parse(await readUpstreamText(response, 2_097_152)));
          const summary = result.success ? result.data.features[0]?.properties.summary : null;
          return summary
            ? { mode, distanceKm: summary.distance / 1000, durationMinutes: summary.duration / 60 }
            : null;
        } catch {
          return null;
        }
      }),
    );
    return {
      status: 200,
      jsonBody: RouteResults.parse({
        data: rows.filter((row) => row !== null),
        unavailable: modes.filter((_, index) => !rows[index]),
        retrievedAt: new Date().toISOString(),
      }),
    };
  };
}
