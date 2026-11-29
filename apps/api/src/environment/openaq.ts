import { z } from 'zod';
import { Coordinates, type Point } from '../../../../packages/contracts/src/environment.js';
import { ProviderError, type Client, type Snapshot } from './client.js';
import { distance, sample } from './model.js';

const datetime = z.object({ utc: z.iso.datetime({ offset: true }) });
const parameter = z.object({ name: z.string(), units: z.string() });
const station = z.object({
  id: z.number().int(),
  name: z.string(),
  coordinates: Coordinates,
  isMobile: z.boolean().optional(),
  provider: z.object({ name: z.string() }),
  licenses: z.array(z.unknown()).nullish(),
  sensors: z.array(z.object({ id: z.number().int(), parameter })),
});
type Station = z.infer<typeof station>;
const envelope = <T>(schema: z.ZodType<T>) => z.object({ results: z.array(schema) });

export function openaq(client: Client, key: string | undefined) {
  function get<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>) {
    if (!key) throw new ProviderError('not_configured');
    return client.get('openaq', '/v3/' + path, params, envelope(schema), {
      headers: { 'X-API-Key': key },
    });
  }
  function identity(location: Station) {
    return {
      ...location.coordinates,
      provider: 'openaq',
      originalSource: location.provider.name,
      stationId: String(location.id),
      stationName: location.name,
      sourceUrl: `https://explore.openaq.org/locations/${location.id}`,
      attribution: `${location.provider.name} via OpenAQ`,
    };
  }
  function reading(
    response: Snapshot<unknown>,
    location: Station,
    pollutant: z.infer<typeof parameter>,
    value: number | null,
    utc: string,
    period: string | null,
    coords?: Point | null,
  ) {
    return sample(response, {
      ...identity(location),
      ...(coords ?? {}),
      parameter: pollutant.name,
      unit: pollutant.units,
      value: value !== null && value >= 0 ? value : null,
      timestamp: new Date(utc).toISOString(),
      averagingPeriod: period,
      dataType: 'observed',
    });
  }
  async function discover(point: Point) {
    const data = await get(
      'locations',
      { coordinates: `${point.latitude},${point.longitude}`, radius: '25000', limit: '25' },
      station,
    );
    return data.data.results
      .filter((item) => !item.isMobile)
      .sort((a, b) => distance(a.coordinates, point) - distance(b.coordinates, point));
  }
  async function latest(location: Station) {
    const response = await get(
      `locations/${location.id}/latest`,
      {},
      z.object({
        datetime,
        value: z.number().nullable(),
        sensorsId: z.number(),
        coordinates: Coordinates.nullish(),
      }),
    );
    return response.data.results.flatMap((record) => {
      const sensor = location.sensors.find((item) => item.id === record.sensorsId);
      return sensor
        ? [
            reading(
              response,
              location,
              sensor.parameter,
              record.value,
              record.datetime.utc,
              null,
              record.coordinates,
            ),
          ]
        : [];
    });
  }
  async function history(
    locationId: number,
    sensorId: number,
    from: string,
    to: string,
    page: number,
  ) {
    const location = (await get(`locations/${locationId}`, {}, station)).data.results[0];
    if (!location?.sensors.some((item) => item.id === sensorId)) return [];
    const response = await get(
      `sensors/${sensorId}/measurements`,
      { datetime_from: from, datetime_to: to, limit: '100', page: String(page) },
      z.object({
        parameter,
        value: z.number().nullable(),
        coordinates: Coordinates.nullish(),
        period: z.object({ interval: z.string(), datetimeTo: datetime }),
      }),
    );
    return response.data.results.map((record) =>
      reading(
        response,
        location,
        record.parameter,
        record.value,
        record.period.datetimeTo.utc,
        record.period.interval,
        record.coordinates,
      ),
    );
  }
  async function location(id: number) {
    return (await get(`locations/${id}`, {}, station)).data.results[0];
  }
  return { discover, latest, history, identity, location };
}
