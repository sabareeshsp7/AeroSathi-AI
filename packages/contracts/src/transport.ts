import { z } from 'zod';
import { Coordinates, type Sample } from './environment.js';
import { activityProxy, forecastCells } from './planning.js';

export const TravelMode = z.enum(['walk', 'cycle', 'car', 'bus', 'other_transit']);
export type TravelMode = z.infer<typeof TravelMode>;
export const RouteMode = z.enum(['walk', 'cycle', 'car']);
export const RouteRequest = z
  .strictObject({
    from: Coordinates.strict(),
    to: Coordinates.strict(),
    modes: z.array(RouteMode).min(1).max(3),
    publicPointsConfirmed: z.literal(true),
  })
  .refine((value) => new Set(value.modes).size === value.modes.length);
export const RouteResults = z.strictObject({
  data: z.array(
    z.strictObject({
      mode: RouteMode,
      distanceKm: z.number().nonnegative(),
      durationMinutes: z.number().nonnegative(),
    }),
  ),
  unavailable: z.array(RouteMode),
  retrievedAt: z.iso.datetime(),
});
export const emissionFactors = {
  car: {
    id: 'desnz-2026-average-petrol-car',
    value: 0.16152,
    unit: 'kg CO2e / vehicle-km',
    boundary:
      'UK average petrol car operational exhaust GHGs. Excludes upstream fuel, vehicle production and infrastructure.',
    year: 2026,
    region: 'United Kingdom; proxy only outside the UK',
    sourceUrl:
      'https://www.gov.uk/government/publications/college-corporation-financial-management-good-practice-guides/streamlined-energy-and-carbon-reporting-for-college-corporations',
    occupancy: 'Divide by actual scenario occupants, including the driver.',
  },
  bus: {
    id: 'desnz-2026-average-local-bus',
    value: 0.10151,
    unit: 'kg CO2e / passenger-km',
    boundary:
      'UK average local bus operational exhaust GHGs. Excludes upstream fuel, vehicle production and infrastructure.',
    year: 2026,
    region: 'United Kingdom; proxy only outside the UK',
    sourceUrl:
      'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026',
    occupancy:
      'Reference average occupancy 13.62 passengers, already included. Entered occupancy is descriptive only.',
  },
} as const;

export const Trip = z
  .strictObject({
    mode: TravelMode,
    distanceKm: z.number().min(0).max(1000),
    durationMinutes: z.number().min(0).max(720),
    occupancy: z.number().int().min(1).max(200),
    convenience: z.enum(['easy', 'manageable', 'difficult', 'unspecified']),
    outdoorMinutes: z.number().int().min(0).max(720).nullable(),
  })
  .refine((trip) => trip.outdoorMinutes === null || trip.outdoorMinutes <= trip.durationMinutes);
export type Trip = z.infer<typeof Trip>;

export function tripEmissions(input: unknown, useUkProxy: boolean) {
  const trip = Trip.safeParse(input);
  if (!trip.success) return null;
  const { mode, distanceKm, occupancy } = trip.data;
  if (mode === 'walk' || mode === 'cycle') return 0;
  if (!useUkProxy) return null;
  if (mode === 'car' && occupancy <= 9) return (distanceKm * emissionFactors.car.value) / occupancy;
  if (mode === 'bus') return distanceKm * emissionFactors.bus.value;
  return null;
}

export function change(before: number | null, after: number | null) {
  if (
    before === null ||
    after === null ||
    !Number.isFinite(before) ||
    !Number.isFinite(after) ||
    before < 0 ||
    after < 0
  )
    return null;
  const delta = after - before;
  const percent = before > 0 ? (delta / before) * 100 : NaN;
  return { delta, percent: Number.isFinite(percent) ? percent : null };
}

export function outdoorScenario(
  rows: readonly Sample[],
  start: number,
  minutes: number | null,
  now: number,
) {
  if (minutes === null || !Number.isFinite(start) || start < now || !Number.isFinite(now))
    return null;
  if (minutes === 0) return { value: 0, evidence: [] as Sample[], unit: 'µg·h/m³' };
  return activityProxy(forecastCells(rows, 'pm25', now), start, minutes, now, 1);
}

export function pairedWeek(
  rows: readonly Sample[],
  before: { start: number; minutes: number },
  after: { start: number; minutes: number },
  now: number,
  days: number,
) {
  let baseline = 0;
  let alternative = 0;
  let covered = 0;
  let source: Sample | undefined;
  for (let i = 0; i < Math.min(7, Math.max(0, Math.floor(days))); i++) {
    const offset = i * 86_400_000;
    const a = outdoorScenario(rows, before.start + offset, before.minutes, now);
    const b = outdoorScenario(rows, after.start + offset, after.minutes, now);
    if (!a || !b) continue;
    baseline += a.value;
    alternative += b.value;
    covered++;
    source ??= a.evidence[0] ?? b.evidence[0];
  }
  return {
    baseline: covered ? baseline : null,
    alternative: covered ? alternative : null,
    covered,
    source,
  };
}
