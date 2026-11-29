import { HOUR, utcMillis } from './coverage.js';

export type TimedValue = { timestamp: string; value: number | null };
export function forecastTrend(points: readonly TimedValue[]) {
  const rows = points
    .map((point) => ({ time: utcMillis(point.timestamp), value: point.value }))
    .sort((a, b) => a.time - b.time);
  if (
    rows.length < 4 ||
    rows.some(
      (row, i) =>
        !Number.isFinite(row.time) ||
        row.value === null ||
        !Number.isFinite(row.value) ||
        row.value < 0 ||
        (i > 0 && row.time - (rows[i - 1]?.time ?? NaN) !== HOUR),
    )
  ) {
    return { direction: 'insufficient' as const, change: null, uncertainty: 'unknown' as const };
  }
  const n = Math.floor(rows.length / 2);
  const mean = (group: typeof rows) =>
    group.reduce((sum, row) => sum + (row.value ?? 0) / group.length, 0);
  const early = mean(rows.slice(0, n));
  const change = mean(rows.slice(-n)) - early;
  const tolerance = Math.max(1, early * 0.1);
  return {
    direction:
      change > tolerance
        ? ('rising' as const)
        : change < -tolerance
          ? ('falling' as const)
          : ('steady' as const),
    change,
    uncertainty: 'unknown' as const,
  };
}
