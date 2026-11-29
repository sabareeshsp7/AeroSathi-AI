import type { Sample } from '../environment.js';
import { HOUR, hourlyCoverage, measurementFreshness, utcMillis } from './coverage.js';
import { dominantPollutants } from './dominant.js';

const bands = [
  [0, 50],
  [51, 100],
  [101, 200],
  [201, 300],
  [301, 400],
] as const;
const ranges = {
  pm10: [
    [0, 50],
    [51, 100],
    [101, 250],
    [251, 350],
    [351, 430],
  ],
  pm25: [
    [0, 30],
    [31, 60],
    [61, 90],
    [91, 120],
    [121, 250],
  ],
  no2: [
    [0, 40],
    [41, 80],
    [81, 180],
    [181, 280],
    [281, 400],
  ],
  o3: [
    [0, 50],
    [51, 100],
    [101, 168],
    [169, 208],
    [209, 748],
  ],
  co: [
    [0, 1],
    [1.1, 2],
    [2.1, 10],
    [10, 17],
    [17, 34],
  ],
  so2: [
    [0, 40],
    [41, 80],
    [81, 380],
    [381, 800],
    [801, 1600],
  ],
  nh3: [
    [0, 200],
    [201, 400],
    [401, 800],
    [801, 1200],
    [1200, 1800],
  ],
  pb: [
    [0, 0.5],
    [0.5, 1],
    [1.1, 2],
    [2.1, 3],
    [3.1, 3.5],
  ],
} as const;
type Pollutant = keyof typeof ranges;
const categories = ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very Poor', 'Severe'] as const;
export function indianCategory(index: number) {
  if (!Number.isInteger(index) || index < 0 || index > 500) return null;
  const band = bands.findIndex(([, hi]) => index <= hi);
  return categories[band === -1 ? 5 : band] ?? null;
}

export function indicativeSubIndex(parameter: Pollutant, average: number) {
  if (!Number.isFinite(average) || average < 0 || (parameter === 'o3' && average > 208))
    return null;
  const thresholds = ranges[parameter];
  for (const [i, [lo, hi]] of thresholds.entries()) {
    if (average > hi) continue;
    const band = bands[i];
    if (!band) return null;
    const [from, to] = band;
    return Math.round(from + (Math.max(0, average - lo) * (to - from)) / (hi - lo));
  }
  const [lo, hi] = thresholds[4];
  return Math.min(
    500,
    Math.max(
      401,
      Math.round(
        400 +
          ((average - hi) * 100) /
            (hi - lo + (parameter === 'co' ? 0 : parameter === 'pb' ? 0.1 : 1)),
      ),
    ),
  );
}

export function indicativeIndianAqi(
  samples: readonly Sample[],
  station: { provider: string; stationId: string; originalSource: string },
  asOf: string,
) {
  const end = Math.floor(utcMillis(asOf) / HOUR) * HOUR;
  const local = samples.filter(
    (row) =>
      row.provider === station.provider &&
      row.stationId === station.stationId &&
      row.originalSource === station.originalSource &&
      station.stationId.trim(),
  );
  const subIndices: Record<string, number> = {};
  const coverage: Record<string, number> = {};
  for (const parameter of Object.keys(ranges) as Pollutant[]) {
    const short = parameter === 'co' || parameter === 'o3';
    const unit = parameter === 'co' ? 'mg/m3' : 'ug/m3';
    const rows = local.filter((row) => row.parameter === parameter);
    const daily = hourlyCoverage(rows, end, 24, unit);
    const window = short ? hourlyCoverage(rows, end, 8, unit) : daily;
    coverage[parameter] = window.count;
    if (
      daily.count < 16 ||
      (short && window.count < 8) ||
      window.mean === null ||
      window.latest === null ||
      measurementFreshness(new Date(window.latest).toISOString(), asOf) !== 'recent'
    )
      continue;
    const index = indicativeSubIndex(parameter, window.mean);
    if (index !== null) subIndices[parameter] = index;
  }
  const dominant = dominantPollutants(subIndices);
  const sufficient =
    Object.keys(subIndices).length >= 3 && ('pm25' in subIndices || 'pm10' in subIndices);
  const value = sufficient ? Math.max(...Object.values(subIndices)) : null;
  return {
    standard: 'Indian CPCB' as const,
    origin: 'locally_calculated_indicative' as const,
    station,
    asOf,
    value,
    category: value === null ? null : indianCategory(value),
    coverage,
    subIndices,
    dominant: sufficient ? dominant : [],
  };
}

export function reportedCpcbAqi(input: { value: number; sourceUrl: string; timestamp: string }) {
  const category = indianCategory(input.value);
  if (!category || !Number.isFinite(utcMillis(input.timestamp))) return null;
  try {
    if (new URL(input.sourceUrl).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return {
    ...input,
    category,
    standard: 'Indian CPCB' as const,
    origin: 'externally_reported' as const,
  };
}
