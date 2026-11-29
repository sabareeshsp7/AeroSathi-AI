import type { Sample } from '../environment.js';
import { z } from 'zod';
import { massConcentration } from './units.js';

export const HOUR = 3_600_000;
const utc = z.iso.datetime();

export function utcMillis(timestamp: string) {
  return utc.safeParse(timestamp).success ? Date.parse(timestamp) : NaN;
}

export function measurementFreshness(timestamp: string, asOf: string, maxAgeHours = 2) {
  const age = utcMillis(asOf) - utcMillis(timestamp);
  return !Number.isFinite(age) || age < 0
    ? 'invalid'
    : age <= maxAgeHours * HOUR
      ? 'recent'
      : 'stale';
}

export function hourlyCoverage(
  samples: readonly Sample[],
  end: number,
  hours: number,
  unit: 'ug/m3' | 'mg/m3',
) {
  const slots = new Map<number, number | null>();
  for (const row of samples) {
    const time = utcMillis(row.timestamp);
    if (
      row.dataType !== 'observed' ||
      row.missing ||
      row.averagingPeriod !== '01:00:00' ||
      time % HOUR !== end % HOUR ||
      time <= end - hours * HOUR ||
      time > end
    )
      continue;
    const value = massConcentration(row.value, row.unit, unit);
    if (value === null) continue;
    if (!slots.has(time)) slots.set(time, value);
    else if (slots.get(time) !== value) slots.set(time, null);
  }
  const valid = [...slots.entries()].filter((pair): pair is [number, number] => pair[1] !== null);
  return {
    count: valid.length,
    latest: valid.length ? Math.max(...valid.map(([time]) => time)) : null,
    mean: valid.length ? valid.reduce((sum, [, value]) => sum + value / valid.length, 0) : null,
  };
}
