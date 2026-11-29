import { Sample, type Point } from '../../../../packages/contracts/src/environment.js';
import type { Snapshot } from './client.js';

const aliases: Record<string, string> = {
  'pm2.5': 'pm25',
  pm2_5: 'pm25',
  nitrogen_dioxide: 'no2',
  ozone: 'o3',
  sulphur_dioxide: 'so2',
  carbon_monoxide: 'co',
};

export function sample(
  snapshot: Snapshot<unknown>,
  fields: Omit<Sample, 'retrievedAt' | 'cacheStatus' | 'freshness' | 'missing' | 'aqiStandard'> &
    Partial<Pick<Sample, 'aqiStandard'>>,
): Sample {
  const age = Date.now() - Date.parse(fields.timestamp);
  return Sample.parse({
    ...fields,
    parameter: aliases[fields.parameter] ?? fields.parameter,
    retrievedAt: snapshot.retrievedAt,
    cacheStatus: snapshot.cached ? 'cached' : 'retrieved',
    freshness:
      fields.dataType === 'forecast'
        ? 'not_applicable'
        : age >= -900_000 && age <= 7_200_000
          ? 'recent'
          : 'stale',
    aqiStandard: fields.aqiStandard ?? null,
    missing: fields.value === null,
  });
}

export function distance(a: Point, b: Point) {
  const radians = Math.PI / 180;
  const x =
    Math.sin(((a.latitude - b.latitude) * radians) / 2) ** 2 +
    Math.cos(a.latitude * radians) *
      Math.cos(b.latitude * radians) *
      Math.sin(((a.longitude - b.longitude) * radians) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, x)));
}
