import type { Sample } from '../environment.js';
import { HOUR, utcMillis } from './coverage.js';
import { massConcentration } from './units.js';
import { formatIndianTime } from './time.js';

const scale: Readonly<Record<string, number>> = {
  pm25: 60,
  pm10: 100,
  no2: 80,
  o3: 100,
  so2: 80,
  co: 2000,
  nh3: 400,
};
export function lowerPollutionWindows(samples: readonly Sample[], asOf: string, hours = 2) {
  const now = utcMillis(asOf);
  if (!Number.isFinite(now) || !Number.isInteger(hours) || hours < 1 || hours > 8) return [];
  const forecasts = samples.filter((row) => {
    const age = now - utcMillis(row.retrievedAt);
    return (
      row.dataType === 'forecast' && row.freshness !== 'stale' && age >= -300_000 && age <= 3 * HOUR
    );
  });
  const grids = new Set(
    forecasts.map((row) =>
      JSON.stringify([row.provider, row.originalSource, row.latitude, row.longitude]),
    ),
  );
  if (grids.size !== 1) return [];
  const buckets = new Map<number, Map<string, number>>();
  for (const row of forecasts) {
    const time = utcMillis(row.timestamp);
    if (!Number.isFinite(time) || time < now || row.missing || !Object.hasOwn(scale, row.parameter))
      continue;
    const value = massConcentration(row.value, row.unit);
    const divisor = scale[row.parameter];
    if (value === null || !divisor) continue;
    const bucket = buckets.get(time) ?? new Map<string, number>();
    bucket.set(row.parameter, Math.max(bucket.get(row.parameter) ?? 0, value / divisor));
    buckets.set(time, bucket);
  }
  const times = [...buckets.keys()].sort((a, b) => a - b);
  const parameters = Object.keys(scale).filter((key) =>
    times.every((time) => buckets.get(time)?.has(key)),
  );
  if (!parameters.some((key) => key === 'pm25' || key === 'pm10')) return [];
  const scores = times.map((time) =>
    Math.max(...parameters.map((key) => buckets.get(time)?.get(key) ?? Infinity)),
  );
  const candidates = times.flatMap((start, i) => {
    const window = times.slice(i, i + hours);
    if (window.length !== hours || window.some((time, j) => time !== start + j * HOUR)) return [];
    return [
      { start, score: scores.slice(i, i + hours).reduce((sum, score) => sum + score / hours, 0) },
    ];
  });
  if (candidates.length < 2) return [];
  const baseline = candidates.reduce((sum, item) => sum + item.score / candidates.length, 0);
  return candidates
    .filter((item) => item.score < baseline * 0.9)
    .sort((a, b) => a.score - b.score || a.start - b.start)
    .slice(0, 3)
    .map((item) => {
      const start = new Date(item.start).toISOString();
      const end = new Date(item.start + hours * HOUR).toISOString();
      return {
        start,
        end,
        localStart: formatIndianTime(start),
        localEnd: formatIndianTime(end),
        score: item.score,
        parameters,
        dataType: 'forecast' as const,
        uncertainty: 'unknown' as const,
        advisory: 'Relatively lower forecast pollution does not establish safe outdoor conditions.',
      };
    });
}
