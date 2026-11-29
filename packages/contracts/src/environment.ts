import { z } from 'zod';

export const Coordinates = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export const Sample = Coordinates.extend({
  provider: z.string(),
  originalSource: z.string(),
  sourceUrl: z.url({ protocol: /^https$/ }),
  attribution: z.string(),
  stationId: z.string().nullable(),
  stationName: z.string().nullable(),
  parameter: z.string(),
  value: z.number().nullable(),
  unit: z.string().nullable(),
  timestamp: z.iso.datetime(),
  retrievedAt: z.iso.datetime(),
  averagingPeriod: z.string().nullable(),
  dataType: z.enum(['observed', 'forecast', 'estimated']),
  aqiStandard: z.enum(['US', 'European', 'Indian']).nullable(),
  cacheStatus: z.enum(['cached', 'retrieved']),
  freshness: z.enum(['recent', 'stale', 'not_applicable']),
  missing: z.boolean(),
});
export type Sample = z.infer<typeof Sample>;
export type Point = z.infer<typeof Coordinates>;
