import type { Sample } from '@aerosathi/contracts';
import { z } from 'zod';
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const Preferences = z.object({
  city: z.enum(['Delhi', 'Mumbai', 'Bengaluru', 'Kolkata']),
  standard: z.enum(['Indian', 'US']),
  aqi: z.boolean(),
  severe: z.boolean(),
  forecast: z.boolean(),
  reminder: z.boolean(),
  browser: z.boolean(),
  threshold: z.number().int().min(1).max(500),
  delta: z.number().min(1).max(500),
  reminderTime: time,
  quietStart: time,
  quietEnd: time,
});
export type Preferences = z.infer<typeof Preferences>;
export const defaults: Preferences = {
  city: 'Delhi',
  standard: 'US',
  aqi: false,
  severe: false,
  forecast: false,
  reminder: false,
  browser: false,
  threshold: 150,
  delta: 25,
  reminderTime: '08:00',
  quietStart: '22:00',
  quietEnd: '07:00',
};
export const AlertEntry = z.object({
  key: z.string(),
  kind: z.enum(['AQI threshold', 'Severe pollution', 'Forecast change', 'Daily routine reminder']),
  at: z.number(),
  detail: z.string(),
  status: z.enum(['observed', 'estimated', 'forecast']).optional(),
});
export type AlertEntry = z.infer<typeof AlertEntry>;
const hour = 3_600_000;
const ist = (now: number) => new Date(now + 5.5 * hour).toISOString();
export function quietHours(now: number, start: string, end: string) {
  const clock = ist(now).slice(11, 16);
  return start < end
    ? clock >= start && clock < end
    : start > end && (clock >= start || clock < end);
}

export function freshForecast(samples: Sample[], now: number) {
  return Object.fromEntries(
    samples
      .filter(
        (row) =>
          row.parameter === 'pm25' &&
          row.unit === 'µg/m³' &&
          row.dataType === 'forecast' &&
          row.cacheStatus !== 'cached' &&
          row.freshness !== 'stale' &&
          !row.missing &&
          row.value !== null &&
          Number.isFinite(row.value) &&
          now - Date.parse(row.retrievedAt) >= 0 &&
          now - Date.parse(row.retrievedAt) <= 2 * hour &&
          Date.parse(row.timestamp) >= now &&
          Date.parse(row.timestamp) <= now + 24 * hour,
      )
      .map((row) => [row.timestamp, row.value as number]),
  );
}
export type ForecastSnapshot = ReturnType<typeof freshForecast>;

export function evaluate(
  p: Preferences,
  now: number,
  samples: Sample[],
  previous: ForecastSnapshot,
  latest: ForecastSnapshot,
) {
  const day = ist(now).slice(0, 10);
  const entries: AlertEntry[] = [];
  function add(
    kind: AlertEntry['kind'],
    scope: string,
    detail: string,
    status?: AlertEntry['status'],
  ) {
    entries.push({ key: [kind, day, scope].join(':'), kind, at: now, detail, status });
  }
  const reading = samples
    .filter(
      (row) =>
        row.aqiStandard === p.standard &&
        row.cacheStatus !== 'cached' &&
        row.freshness !== 'stale' &&
        row.dataType !== 'forecast' &&
        !row.missing &&
        row.value !== null &&
        Number.isFinite(row.value) &&
        row.value >= 0 &&
        now - Date.parse(row.timestamp) >= 0 &&
        now - Date.parse(row.timestamp) <= 2 * hour,
    )
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
  if (reading?.value != null && reading.dataType !== 'forecast') {
    const detail = p.city + ' · ' + p.standard + ' AQI ' + reading.value;
    const scope = p.city + ':' + p.standard;
    if (p.severe && reading.value >= (p.standard === 'Indian' ? 401 : 301))
      add('Severe pollution', scope, detail, reading.dataType);
    else if (p.aqi && reading.value >= p.threshold)
      add('AQI threshold', scope + ':' + p.threshold, detail, reading.dataType);
  }
  const overlapping = Object.entries(latest).filter(([timestamp]) =>
    Object.hasOwn(previous, timestamp),
  );
  if (p.forecast && overlapping.length >= 3) {
    const change = overlapping.reduce(
      (max, [timestamp, value]) => Math.max(max, Math.abs(value - previous[timestamp]!)),
      0,
    );
    if (change >= p.delta)
      add(
        'Forecast change',
        p.city,
        p.city + ' · PM2.5 Δ ' + Math.round(change) + ' µg/m³',
        'forecast',
      );
  }
  const target = Date.parse(day + 'T' + p.reminderTime + ':00+05:30');
  if (p.reminder && now >= target && now < target + 5 * 60_000)
    add('Daily routine reminder', '', '');
  return entries;
}
