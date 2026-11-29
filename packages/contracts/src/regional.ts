import { z } from 'zod';
import { Coordinates, type Point, type Sample } from './environment.js';
import { forecastCells } from './planning.js';
import { massConcentration } from './intelligence/units.js';
import { forecastTrend } from './intelligence/forecast-trend.js';
import { smogPersistence } from './intelligence/smog.js';

export const Hotspot = Coordinates.extend({
  acquiredAt: z.iso.datetime(),
  confidence: z.enum(['low', 'nominal', 'high']).nullable(),
  satellite: z.string(),
  instrument: z.string(),
});
export const FireResult = z.object({
  data: z.array(Hotspot).max(100),
  retrievedAt: z.iso.datetime(),
  cached: z.boolean(),
  omitted: z.number().int().nonnegative(),
  invalidRows: z.number().int().nonnegative(),
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});

const meteoFields = {
  wind_speed_10m: { unit: 'km/h', maximum: 500 },
  wind_direction_10m: { unit: '°', maximum: 360 },
  visibility: { unit: 'm', maximum: 1_000_000 },
  relative_humidity_2m: { unit: '%', maximum: 100 },
  precipitation: { unit: 'mm', maximum: 5000 },
  boundary_layer_height: { unit: 'm', maximum: 20_000 },
} as const;

export function regionalContext(weather: Sample[], forecast: Sample[], now: number) {
  const current = Object.entries(meteoFields).map(([parameter, { unit, maximum }]) => ({
    parameter,
    row:
      weather.find(
        (row) =>
          row.dataType === 'estimated' &&
          row.parameter === parameter &&
          row.unit === unit &&
          !row.missing &&
          row.value !== null &&
          row.value >= 0 &&
          row.value <= maximum &&
          now - Date.parse(row.timestamp) >= -1_800_000 &&
          now - Date.parse(row.timestamp) <= 7_200_000 &&
          now - Date.parse(row.retrievedAt) <= 10_800_000,
      ) ?? null,
  }));
  const lookup = (parameter: string) =>
    current.find((item) => item.parameter === parameter)?.row?.value ?? undefined;
  const hour = 3_600_000;
  const cells = forecastCells(forecast, 'pm25', now);
  const start = Math.ceil(now / hour) * hour;
  const readings = Array.from({ length: 6 }, (_, index) => cells.get(start + index * hour));
  const points = readings.map((row, index) => ({
    timestamp: new Date(start + index * hour).toISOString(),
    value: row ? massConcentration(row.value, row.unit) : null,
  }));
  const wind = lookup('wind_speed_10m');
  const boundary = lookup('boundary_layer_height');
  const visibility = lookup('visibility');
  const trend = forecastTrend(points);
  const persistence = smogPersistence({
    ...(wind === undefined ? {} : { windMps: wind / 3.6 }),
    ...(boundary === undefined ? {} : { boundaryLayerM: boundary }),
    ...(visibility === undefined ? {} : { visibilityM: visibility }),
    // The current endpoint's precipitation is not guaranteed to be a one-hour total.
    pm25UgM3: points,
  });
  return {
    current,
    trend,
    persistence,
    forecastSource: readings.find(Boolean),
    coverage: points.filter((row) => row.value !== null).length,
  };
}

export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const arc =
    Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function trustSummary(rows: Sample[], point: Point, now: number) {
  const first = rows.find((row) => !row.missing && row.value !== null) ?? rows[0];
  if (!first) return null;
  const missing = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3'].filter(
    (parameter) =>
      !rows.some(
        (row) => row.parameter === parameter && !row.missing && row.value !== null && row.unit,
      ),
  );
  return {
    first,
    missing,
    available: 6 - missing.length,
    ageMinutes: Math.max(0, Math.floor((now - Date.parse(first.timestamp)) / 60_000)),
    stationDistance:
      first.dataType === 'observed' && first.stationId ? distanceKm(point, first) : null,
  };
}
