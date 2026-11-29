import { z } from 'zod';
import { Coordinates, type Point } from '../../../../packages/contracts/src/environment.js';
import type { Client } from './client.js';
import { sample } from './model.js';

const timestamps = z.number().int().min(0).max(4_102_444_800);
const numeric = z.number().nullable();
const weather = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'precipitation'];
const pollutants = [
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'sulphur_dioxide',
  'carbon_monoxide',
];
const products = {
  'open-meteo-air': {
    path: '/v1/air-quality',
    doc: 'air-quality-api',
    source: 'Copernicus Atmosphere Monitoring Service (CAMS)',
    variables: pollutants,
  },
  'open-meteo-weather': {
    path: '/v1/forecast',
    doc: '',
    source: 'Open-Meteo weather forecast (automatic model selection)',
    variables: [
      ...weather,
      'visibility',
      'surface_pressure',
      'wind_direction_10m',
      'boundary_layer_height',
    ],
  },
  'open-meteo-archive': {
    path: '/v1/archive',
    doc: 'historical-weather-api',
    source: 'Copernicus ERA5 reanalysis',
    variables: weather,
  },
} as const;

export function meteo(client: Client) {
  async function series(
    provider: keyof typeof products,
    mode: 'current' | 'hourly',
    point: Point,
    extra: Record<string, string> = {},
  ) {
    const product = products[provider];
    const isCurrent = mode === 'current';
    const variables =
      isCurrent && provider === 'open-meteo-air'
        ? [...product.variables, 'us_aqi']
        : product.variables;
    const units = z.record(z.string(), z.string());
    const current = z
      .object({ time: timestamps, interval: z.number().int().positive() })
      .catchall(numeric);
    const hourly = z.object({ time: z.array(timestamps) }).catchall(z.array(numeric));
    const result = await client.get(
      provider,
      product.path,
      {
        latitude: String(point.latitude),
        longitude: String(point.longitude),
        timezone: 'GMT',
        timeformat: 'unixtime',
        [mode]: variables.join(','),
        ...extra,
      },
      Coordinates.extend({
        current: current.optional(),
        current_units: units.optional(),
        hourly: hourly.optional(),
        hourly_units: units.optional(),
      }).refine((body) =>
        isCurrent
          ? body.current !== undefined && body.current_units !== undefined
          : body.hourly !== undefined && body.hourly_units !== undefined,
      ),
    );
    const body = result.data;
    const times = isCurrent ? (body.current ? [body.current.time] : []) : (body.hourly?.time ?? []);
    return times.flatMap((time, index) =>
      variables.map((parameter) => {
        const raw = isCurrent ? body.current?.[parameter] : body.hourly?.[parameter]?.[index];
        return sample(result, {
          latitude: body.latitude,
          longitude: body.longitude,
          provider,
          originalSource: product.source,
          sourceUrl: 'https://open-meteo.com/en/docs' + (product.doc ? '/' + product.doc : ''),
          attribution: `Open-Meteo and ${product.source} · CC BY 4.0 · normalized by AeroSathi`,
          stationId: null,
          stationName: null,
          parameter,
          aqiStandard: parameter === 'us_aqi' ? 'US' : null,
          value: typeof raw === 'number' ? raw : null,
          unit: (isCurrent ? body.current_units : body.hourly_units)?.[parameter] ?? null,
          timestamp: new Date(time * 1000).toISOString(),
          averagingPeriod: null,
          dataType: isCurrent || provider === 'open-meteo-archive' ? 'estimated' : 'forecast',
        });
      }),
    );
  }
  async function search(name: string) {
    const result = await client.get(
      'open-meteo-geocoding',
      '/v1/search',
      { name, count: '10', language: 'en', format: 'json' },
      z.object({
        results: z
          .array(
            Coordinates.extend({
              id: z.number().int(),
              name: z.string(),
              country: z.string().optional(),
              country_code: z.string().optional(),
              admin1: z.string().optional(),
              timezone: z.string().optional(),
            }),
          )
          .default([]),
      }),
      { ttl: 3_600_000 },
    );
    return result.data.results.map((location) => ({
      ...location,
      provider: 'open-meteo-geocoding',
      originalSource: 'GeoNames',
      sourceUrl: 'https://open-meteo.com/en/docs/geocoding-api',
      attribution: 'GeoNames via Open-Meteo',
      retrievedAt: result.retrievedAt,
      cached: result.cached,
    }));
  }
  return {
    search,
    airCurrent: (point: Point) => series('open-meteo-air', 'current', point),
    airForecast: (point: Point) =>
      series('open-meteo-air', 'hourly', point, { forecast_hours: '73' }),
    weatherCurrent: (point: Point) => series('open-meteo-weather', 'current', point),
    weatherForecast: (point: Point) =>
      series('open-meteo-weather', 'hourly', point, { forecast_days: '3' }),
    weatherHistory: (point: Point, start: string, end: string) =>
      series('open-meteo-archive', 'hourly', point, {
        start_date: start,
        end_date: end,
        models: 'era5',
      }),
  };
}
