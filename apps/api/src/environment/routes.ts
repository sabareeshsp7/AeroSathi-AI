import { z } from 'zod';
import { Coordinates } from '../../../../packages/contracts/src/environment.js';
import { ProviderError } from './client.js';
import { environment } from './service.js';

const decimal = z
  .string()
  .trim()
  .regex(/^-?\d+(?:\.\d+)?$/)
  .transform(Number);
const point = z
  .object({ lat: decimal, lon: decimal })
  .transform(({ lat, lon }) => ({
    latitude: lat,
    longitude: lon,
  }))
  .pipe(Coordinates)
  .transform(({ latitude, longitude }) => ({
    latitude: Number(latitude.toFixed(4)),
    longitude: Number(longitude.toFixed(4)),
  }));
const integer = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number)
  .pipe(z.number().int().positive());
const instant = z.iso.datetime({ offset: true });
const day = z.iso.date();
const city = z.string().trim().min(2).max(80).optional();
const history = z.object({
  locationId: integer,
  sensorId: integer,
  from: instant,
  to: instant,
  page: integer.optional(),
});
const archive = z.object({ start: day, end: day });

function bounded(from: string, to: string, days: number) {
  const span = Date.parse(to) - Date.parse(from);
  return span >= 0 && span <= days * 86_400_000;
}

export function environmentalRoutes(service = environment()) {
  function validated<T>(schema: z.ZodType<T>, run: (value: T) => unknown) {
    return async (query: URLSearchParams) => {
      const input = schema.safeParse(Object.fromEntries(query));
      if (!input.success) return { status: 400, jsonBody: { code: 'invalid_query' } };
      try {
        return { status: 200, jsonBody: await run(input.data) };
      } catch (error) {
        const code =
          error instanceof ProviderError
            ? error.code
            : error instanceof RangeError
              ? 'invalid_query'
              : 'invalid_response';
        return {
          status:
            code === 'invalid_query'
              ? 400
              : code === 'invalid_response'
                ? 502
                : code === 'rate_limited'
                  ? 429
                  : 503,
          jsonBody: { code },
        };
      }
    };
  }
  return {
    'locations/search': validated(
      z.object({ q: z.string().trim().min(2).max(100) }),
      async ({ q }) => ({ data: await service.search(q) }),
    ),
    'air-quality/current': validated(
      z.intersection(point, z.object({ city })),
      ({ city, ...coordinates }) => service.current(coordinates, city),
    ),
    'air-quality/stations': validated(point, async (coordinates) => ({
      data: await service.stations(coordinates),
    })),
    'air-quality/stations/latest': validated(
      z.object({ locationId: integer }),
      async ({ locationId }) => ({
        data: await service.stationLatest(locationId),
      }),
    ),
    'air-quality/stations/indicative-aqi': validated(
      z.object({ locationId: integer }),
      async ({ locationId }) => ({
        data: await service.stationIndex(locationId),
      }),
    ),
    'air-quality/history': validated(history, async ({ locationId, sensorId, from, to, page }) => {
      if (!bounded(from, to, 7) || Date.parse(to) <= Date.parse(from)) throw new RangeError();
      return {
        data: await service.history(locationId, sensorId, from, to, page ?? 1),
        page: page ?? 1,
        limit: 100,
      };
    }),
    'air-quality/forecast': validated(point, async (coordinates) => ({
      data: await service.airForecast(coordinates),
    })),
    'air-quality/regional': validated(point, async (coordinates) => ({
      data: await service.airCurrent(coordinates),
    })),
    'weather/current': validated(point, async (coordinates) => ({
      data: await service.weatherCurrent(coordinates),
    })),
    'weather/forecast': validated(point, async (coordinates) => ({
      data: await service.weatherForecast(coordinates),
    })),
    'weather/history': validated(
      z.intersection(point, archive),
      async ({ start, end, ...coordinates }) => {
        if (!bounded(start, end, 13) || Date.parse(end) >= Date.now()) throw new RangeError();
        return { data: await service.weatherHistory(coordinates, start, end) };
      },
    ),
    'providers/status': validated(z.object({}), () => ({ data: service.status() })),
  };
}
