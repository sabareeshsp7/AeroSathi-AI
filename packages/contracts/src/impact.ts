import { z } from 'zod';
import { Trip, tripEmissions } from './transport.js';
import { indiaDay } from './planning.js';
import { outdoorExposureProxy } from './intelligence/exposure.js';

export const ImpactKind = z.enum([
  'shared_trip',
  'active_trip',
  'shorter_outdoor',
  'shifted_outdoor',
  'other',
]);
const ExposureInput = z.strictObject({
  pm25: z.number().min(0).max(10_000),
  minutes: z.number().int().min(0).max(1440),
});
export const CompletedAction = z.strictObject({
  date: z.iso.date(),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  kind: ImpactKind,
  completed: z.literal(true),
  transport: z.strictObject({ baseline: Trip, actual: Trip, useUkProxy: z.boolean() }).nullable(),
  exposure: z.strictObject({ baseline: ExposureInput, actual: ExposureInput }).nullable(),
});
export type CompletedAction = z.infer<typeof CompletedAction>;

export function completedAction(input: unknown, now: number) {
  const parsed = CompletedAction.safeParse(input);
  if (
    !parsed.success ||
    !Number.isFinite(now) ||
    Date.parse(parsed.data.date + 'T' + parsed.data.time + ':00+05:30') > now
  )
    return null;
  return parsed.data;
}
export const impactId = (action: CompletedAction) =>
  [action.date, action.time, action.kind].join('/');

export function actionImpact(action: CompletedAction) {
  const trip = action.transport;
  const before = trip ? tripEmissions(trip.baseline, trip.useUkProxy) : null;
  const after = trip ? tripEmissions(trip.actual, trip.useUkProxy) : null;
  const exposure = action.exposure;
  const exposureBefore = exposure
    ? outdoorExposureProxy(exposure.baseline.pm25, 'ug/m3', exposure.baseline.minutes)?.value
    : undefined;
  const exposureAfter = exposure
    ? outdoorExposureProxy(exposure.actual.pm25, 'ug/m3', exposure.actual.minutes)?.value
    : undefined;
  return {
    avoidedKg: before !== null && after !== null ? before - after : null,
    exposureChange:
      exposureBefore !== undefined && exposureAfter !== undefined
        ? exposureAfter - exposureBefore
        : null,
  };
}

export function impactProgress(actions: CompletedAction[], now: number) {
  const today = indiaDay(now);
  const firstDay = indiaDay(now - 6 * 86_400_000);
  function sum(items: CompletedAction[]) {
    const unique = [...new Map(items.map((item) => [impactId(item), item])).values()];
    const metrics = unique.map(actionImpact);
    const emissions = metrics.flatMap((row) => (row.avoidedKg === null ? [] : [row.avoidedKg]));
    const exposure = metrics.flatMap((row) =>
      row.exposureChange === null ? [] : [row.exposureChange],
    );
    return {
      count: unique.length,
      emissionsCount: emissions.length,
      exposureCount: exposure.length,
      avoidedKg: emissions.length ? emissions.reduce((a, b) => a + b, 0) : null,
      exposureChange: exposure.length ? exposure.reduce((a, b) => a + b, 0) : null,
    };
  }
  const eligible = actions.filter((item) => completedAction(item, now));
  return {
    week: sum(eligible.filter((item) => item.date >= firstDay)),
    month: sum(eligible.filter((item) => item.date.startsWith(today.slice(0, 7)))),
  };
}

export const CommunityConsent = z.strictObject({
  optIn: z.literal(true),
  count: z.number().int().min(1).max(30),
  nonce: z.uuid(),
});
export const CommunitySnapshot = z.strictObject({
  day: z.iso.date(),
  state: z.enum(['suppressed', 'available']),
  reportFloor: z.number().int().nullable(),
  actionFloor: z.number().int().nullable(),
});
