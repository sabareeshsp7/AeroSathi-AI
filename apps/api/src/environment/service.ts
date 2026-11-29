/**
 * @module service
 * @description Composite environmental data service for AeroSathi.
 *
 * Provider priority for `current()`:
 * 1. CPCB (Indian official measured data) — requires `DATA_GOV_IN_API_KEY`
 * 2. OpenAQ v3 (global measured data) — requires `OPENAQ_API_KEY`
 * 3. Open-Meteo regional air model estimates (public, free, non-commercial)
 * 4. Stale measured data (explicitly labelled)
 * 5. `mode: 'unavailable'` with issue list
 *
 * Data-integrity rules:
 * - Indian AQI is never merged with US AQI; each provider's index is preserved as-is.
 * - Stale readings are always labelled; they are never presented as current.
 * - Model estimates are explicitly flagged `dataType: 'estimated'` throughout the pipeline.
 * - Provider errors are captured individually in the `issues` list; partial success is returned.
 */
import type { Point, Sample } from '../../../../packages/contracts/src/environment.js';
import { createClient, ProviderError, type Provider, type Client } from './client.js';
import { cpcb } from './cpcb.js';
import { meteo } from './meteo.js';
import { openaq } from './openaq.js';
import { distance } from './model.js';
import { indicativeIndianAqi } from '../../../../packages/contracts/src/intelligence/index.js';

const providers: Provider[] = [
  'cpcb',
  'openaq',
  'open-meteo-air',
  'open-meteo-weather',
  'open-meteo-geocoding',
  'open-meteo-archive',
];
type Issue = { provider: Provider; code: string };

export function environment(
  client: Client = createClient(),
  keys = { cpcb: process.env.DATA_GOV_IN_API_KEY, openaq: process.env.OPENAQ_API_KEY },
) {
  const aq = openaq(client, keys.openaq);
  const met = meteo(client);
  const cpcbCurrent = cpcb(client, keys.cpcb);
  async function capture<T>(
    provider: Provider,
    operation: () => Promise<T>,
    issues: Issue[],
  ): Promise<T | undefined> {
    try {
      return await operation();
    } catch (error) {
      issues.push({
        provider,
        code: error instanceof ProviderError ? error.code : 'invalid_response',
      });
      return undefined;
    }
  }
  async function current(point: Point, city?: string) {
    const issues: Issue[] = [];
    const [cpcbRows, openRows] = await Promise.all([
      city ? capture('cpcb', () => cpcbCurrent(city, point), issues) : Promise.resolve(undefined),
      capture(
        'openaq',
        async () => {
          const locations = await aq.discover(point);
          const batches = await Promise.all(
            locations
              .slice(0, 3)
              .map((location) => capture('openaq', () => aq.latest(location), issues)),
          );
          return batches.flatMap((batch) => batch ?? []);
        },
        issues,
      ),
    ]);
    const measured = [...(cpcbRows ?? []), ...(openRows ?? [])];
    const recent = measured
      .filter((row) => row.freshness === 'recent' && !row.missing)
      .sort((a, b) => distance(a, point) - distance(b, point));
    const selected = recent[0];
    if (selected) {
      return {
        data: measured.filter(
          (row) =>
            row.provider === selected.provider &&
            row.stationId === selected.stationId &&
            row.freshness === 'recent',
        ),
        issues,
        mode: 'observed',
      };
    }
    const estimates = await capture('open-meteo-air', () => met.airCurrent(point), issues);
    if (estimates?.some((row) => !row.missing))
      return { data: estimates, issues, mode: 'estimated' };
    const stale = measured.find((row) => !row.missing);
    if (stale)
      return {
        data: measured.filter(
          (row) => row.provider === stale.provider && row.stationId === stale.stationId,
        ),
        issues,
        mode: 'stale',
      };
    return { data: [] as Sample[], issues, mode: 'unavailable' };
  }
  return {
    current,
    ...met,
    stations: async (point: Point) =>
      (await aq.discover(point)).map((location) => ({
        ...aq.identity(location),
        sensors: location.sensors,
        licenses: location.licenses ?? [],
      })),
    history: aq.history,
    stationLatest: async (id: number) => {
      const station = await aq.location(id);
      return station ? aq.latest(station) : [];
    },
    stationIndex: async (id: number) => {
      const station = await aq.location(id);
      if (!station) return null;
      const end = Math.floor(Date.now() / 3_600_000) * 3_600_000;
      const asOf = new Date(end).toISOString();
      const start = new Date(end - 24 * 3_600_000).toISOString();
      const accepted = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'nh3', 'pb'];
      const sensors = new Map(
        station.sensors
          .filter((sensor) => accepted.includes(sensor.parameter.name))
          .map((sensor) => [sensor.parameter.name, sensor.id]),
      );
      const results = await Promise.allSettled(
        [...sensors.values()].map((sensor) => aq.history(id, sensor, start, asOf, 1)),
      );
      if (results.length && results.every((result) => result.status === 'rejected')) {
        const first = results[0];
        if (first?.status === 'rejected') throw first.reason;
      }
      return {
        ...indicativeIndianAqi(
          results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
          aq.identity(station),
          asOf,
        ),
        unavailableSensors: results.filter((result) => result.status === 'rejected').length,
      };
    },
    status: () =>
      providers.map((provider) => ({
        provider,
        ...(client.status.get(provider) ?? {
          state:
            (provider === 'cpcb' && !keys.cpcb) || (provider === 'openaq' && !keys.openaq)
              ? 'not_configured'
              : 'unchecked',
          checkedAt: null,
        }),
      })),
  };
}
