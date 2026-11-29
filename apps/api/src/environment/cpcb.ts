import { z } from 'zod';
import { Coordinates, type Point } from '../../../../packages/contracts/src/environment.js';
import { ProviderError, type Client } from './client.js';
import { distance, sample } from './model.js';

const sourceUrl = 'https://data.gov.in/resource/real-time-air-quality-index-various-locations';
const row = z.object({
  city: z.string(),
  state: z.string(),
  station: z.string(),
  latitude: z.union([z.string(), z.number()]),
  longitude: z.union([z.string(), z.number()]),
  last_update: z.string(),
  pollutant_id: z.string(),
  avg_value: z.union([z.string(), z.number()]).nullish(),
  pollutant_avg: z.union([z.string(), z.number()]).nullish(),
});
export function cpcb(client: Client, key: string | undefined) {
  return async (city: string, point: Point) => {
    if (!key) throw new ProviderError('not_configured');
    const response = await client.get(
      'cpcb',
      '/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69',
      {
        'api-key': key,
        format: 'json',
        'filters[city]': city,
        limit: '500',
        offset: '0',
      },
      z.object({ records: z.array(row) }),
    );
    return response.data.records.flatMap((record) => {
      if (!String(record.latitude).trim() || !String(record.longitude).trim()) return [];
      const coords = Coordinates.safeParse({
        latitude: Number(record.latitude),
        longitude: Number(record.longitude),
      });
      const time = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}:\d{2}:\d{2})$/.exec(record.last_update);
      if (!coords.success || distance(point, coords.data) > 25_000 || !time) return [];
      const date = new Date(`${time[3]}-${time[2]}-${time[1]}T${time[4]}+05:30`);
      if (!Number.isFinite(date.getTime())) return [];
      const raw = record.avg_value ?? record.pollutant_avg;
      const value = raw == null || !String(raw).trim() ? NaN : Number(raw);
      return [
        sample(response, {
          ...coords.data,
          provider: 'cpcb',
          originalSource: 'Central Pollution Control Board',
          sourceUrl,
          attribution: 'CPCB via Data.gov.in · Government Open Data License India',
          stationId: [record.state, record.city, record.station].join('/'),
          stationName: record.station,
          parameter: record.pollutant_id.toLowerCase(),
          value: Number.isFinite(value) && value >= 0 ? value : null,
          unit: null,
          timestamp: date.toISOString(),
          averagingPeriod: null,
          dataType: 'observed',
        }),
      ];
    });
  };
}
