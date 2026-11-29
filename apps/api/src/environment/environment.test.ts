import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createClient } from './client.js';
import { cpcb } from './cpcb.js';
import { environmentalRoutes } from './routes.js';
import { environment } from './service.js';
import { Sample } from '../../../../packages/contracts/src/environment.js';

const query = new URLSearchParams('lat=28.61&lon=77.2&city=Delhi');
const keys = { cpcb: undefined, openaq: undefined };
const point = { latitude: 28.61, longitude: 77.2 };
const epoch = Math.floor(Date.now() / 1000);
const modeled = {
  ...point,
  current: { time: epoch, interval: 3600, pm2_5: 27, pm10: null, us_aqi: 75 },
  current_units: { pm2_5: 'µg/m³', pm10: 'µg/m³' },
};

describe('environmental HTTP contracts', () => {
  it('reads the CPCB catalog average and keeps unspecified units and periods unknown', async () => {
    const row = {
      state: 'Delhi',
      city: 'Delhi',
      station: 'Fixture station',
      latitude: String(point.latitude),
      longitude: String(point.longitude),
      last_update: '29-11-2026 12:00:00',
      pollutant_id: 'PM2.5',
      min_value: '2',
      max_value: '12',
      avg_value: '0',
    };
    const adapter = cpcb(
      createClient(async () => Response.json({ records: [row, { ...row, avg_value: 'NA' }] })),
      'fixture-key',
    );
    expect(await adapter('Delhi', point)).toMatchObject([
      {
        parameter: 'pm25',
        value: 0,
        missing: false,
        unit: null,
        averagingPeriod: null,
        timestamp: '2026-11-29T06:30:00.000Z',
      },
      { value: null, missing: true },
    ]);
  });

  it('validates coordinates and labels fallback and missing values', async () => {
    const fetcher = vi.fn(async () => Response.json(modeled));
    const routes = environmentalRoutes(environment(createClient(fetcher), keys));
    expect(
      (await routes['air-quality/current'](new URLSearchParams('lat=90.1&lon=0'))).status,
    ).toBe(400);
    expect(await routes['air-quality/current'](query)).toMatchObject({
      status: 200,
      jsonBody: {
        mode: 'estimated',
        data: [
          { parameter: 'pm25', value: 27, dataType: 'estimated', aqiStandard: null },
          { parameter: 'pm10', value: null, missing: true },
          ...Array.from({ length: 4 }, () => expect.objectContaining({ missing: true })),
          { parameter: 'us_aqi', aqiStandard: 'US', value: 75, dataType: 'estimated' },
        ],
      },
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('uses one measured location and does not request model data when measurements are available', async () => {
    const location = {
      id: 1,
      name: 'Test station',
      coordinates: point,
      provider: { name: 'Test source' },
      sensors: [{ id: 2, parameter: { name: 'pm25', units: 'µg/m³' } }],
    };
    const fetcher = vi.fn(async (url: URL) =>
      Response.json({
        results: url.pathname.endsWith('/latest')
          ? [{ datetime: { utc: new Date().toISOString() }, value: 0, sensorsId: 2 }]
          : [location],
      }),
    );
    const routes = environmentalRoutes(
      environment(createClient(fetcher as typeof fetch), { ...keys, openaq: 'fixture-key' }),
    );
    expect(await routes['air-quality/current'](query)).toMatchObject({
      status: 200,
      jsonBody: { mode: 'observed', data: [{ stationId: '1', value: 0, missing: false }] },
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('returns unavailable when both measurements and the model fail', async () => {
    const routes = environmentalRoutes(
      environment(
        createClient(async () => Response.json({ unexpected: true })),
        keys,
      ),
    );
    expect(await routes['air-quality/current'](query)).toMatchObject({
      status: 200,
      jsonBody: {
        mode: 'unavailable',
        data: [],
        issues: expect.arrayContaining([{ provider: 'open-meteo-air', code: 'invalid_response' }]),
      },
    });
  });
});

describe('provider transport', () => {
  it('rejects off-origin paths before fetch and bounds streaming provider responses', async () => {
    const fetcher = vi.fn(async () => new Response('x'.repeat(2_097_153)));
    const client = createClient(fetcher);
    await expect(client.get('openaq', '//example.org/feed', {}, z.unknown())).rejects.toMatchObject(
      { code: 'invalid_response' },
    );
    expect(fetcher).not.toHaveBeenCalled();
    await expect(client.get('openaq', '/v3/locations', {}, z.unknown())).rejects.toMatchObject({
      code: 'invalid_response',
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('rejects unsafe provenance URLs and propagates rate-limit status', async () => {
    expect(Sample.shape.sourceUrl.safeParse('javascript:placeholder').success).toBe(false);
    const routes = environmentalRoutes(
      environment(
        createClient(async () => new Response(null, { status: 429 })),
        keys,
      ),
    );
    expect(await routes['weather/current'](query)).toEqual({
      status: 429,
      jsonBody: { code: 'rate_limited' },
    });
  });

  it('deduplicates identical requests, retries transient errors, and labels cache hits', async () => {
    const fetcher = vi
      .fn(async () => Response.json({ ok: true }))
      .mockImplementationOnce(async () => new Response(null, { status: 502 }));
    const sleep = vi.fn(async () => {});
    const client = createClient(fetcher, sleep);
    const load = () =>
      client.get('open-meteo-weather', '/v1/forecast', {}, z.object({ ok: z.boolean() }));
    const results = await Promise.all([load(), load()]);
    expect(results[0]).toEqual(results[1]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(await load()).toMatchObject({ cached: true, retrievedAt: results[0]?.retrievedAt });
  });

  it('honors 429 cooldown across distinct queries', async () => {
    const fetcher = vi.fn(
      async () => new Response(null, { status: 429, headers: { 'retry-after': '30' } }),
    );
    const client = createClient(fetcher);
    for (const name of ['Delhi', 'Mumbai']) {
      await expect(
        client.get('open-meteo-geocoding', '/v1/search', { name }, z.unknown()),
      ).rejects.toMatchObject({ code: 'rate_limited' });
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe.skipIf(process.env.ENVIRONMENT_LIVE_SMOKE !== '1')('optional live provider smoke', () => {
  const service = environment();
  it('retrieves geocoding and model series', async () => {
    expect((await service.search('Delhi')).length).toBeGreaterThan(0);
    const air = await service.airCurrent(point);
    expect(air.some((row) => row.aqiStandard === 'US' && row.value !== null)).toBe(true);
    expect((await service.airForecast(point)).length).toBeGreaterThan(0);
    expect((await service.weatherCurrent(point)).length).toBeGreaterThan(0);
    expect(
      (await service.weatherHistory(point, '2024-01-01', '2024-01-01')).length,
    ).toBeGreaterThan(0);
  }, 35_000);
  it.skipIf(!process.env.OPENAQ_API_KEY)(
    'discovers OpenAQ stations using configured credentials',
    async () => {
      expect(Array.isArray(await service.stations(point))).toBe(true);
    },
    15_000,
  );
  it.skipIf(!process.env.DATA_GOV_IN_API_KEY)(
    'validates the CPCB response with configured credentials',
    async () => {
      const response = await service.current(point, 'Delhi');
      expect(response.issues.some((issue) => issue.provider === 'cpcb')).toBe(false);
    },
    35_000,
  );
});
