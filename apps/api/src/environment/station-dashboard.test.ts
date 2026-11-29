import { expect, it, vi } from 'vitest';
import { createClient } from './client.js';
import { environmentalRoutes } from './routes.js';
import { environment } from './service.js';

it('loads a selected station and computes an indicative index from its own hourly sensor history', async () => {
  const end = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const timestamp = (offset: number) => new Date(end + offset * 3_600_000).toISOString();
  const sensors = ['pm25', 'pm10', 'no2'].map((name, index) => ({
    id: index + 2,
    parameter: { name, units: 'µg/m³' },
  }));
  const location = {
    id: 1,
    name: 'Test station',
    coordinates: { latitude: 28.6, longitude: 77.2 },
    provider: { name: 'Test network' },
    sensors,
  };
  const fetcher = vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/latest'))
      return Response.json({
        results: sensors.map((sensor) => ({
          sensorsId: sensor.id,
          value: 45,
          datetime: { utc: timestamp(0) },
        })),
      });
    if (url.pathname.endsWith('/measurements')) {
      const sensor = sensors.find((item) => url.pathname.includes('/sensors/' + item.id + '/'));
      return Response.json({
        results: Array.from({ length: 16 }, (_, i) => ({
          parameter: sensor?.parameter,
          value: sensor?.parameter.name === 'pm25' ? 45 : 10,
          period: { interval: '01:00:00', datetimeTo: { utc: timestamp(-i) } },
        })),
      });
    }
    return Response.json({ results: [location] });
  });
  const routes = environmentalRoutes(
    environment(createClient(fetcher), { openaq: 'test-key', cpcb: undefined }),
  );
  const query = new URLSearchParams('locationId=1');
  expect(await routes['air-quality/stations/latest'](query)).toMatchObject({
    status: 200,
    jsonBody: { data: [{ stationId: '1', value: 45 }, expect.any(Object), expect.any(Object)] },
  });
  expect(await routes['air-quality/stations/indicative-aqi'](query)).toMatchObject({
    status: 200,
    jsonBody: {
      data: {
        origin: 'locally_calculated_indicative',
        value: 75,
        dominant: ['pm25'],
        unavailableSensors: 0,
        station: { stationId: '1', originalSource: 'Test network' },
      },
    },
  });
  expect(fetcher).toHaveBeenCalledTimes(5);
  expect(
    (await routes['air-quality/stations/latest'](new URLSearchParams('locationId=0'))).status,
  ).toBe(400);
});
