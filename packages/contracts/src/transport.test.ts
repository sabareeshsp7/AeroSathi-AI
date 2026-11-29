import { expect, it } from 'vitest';
import type { Sample } from './environment.js';
import { change, outdoorScenario, pairedWeek, tripEmissions, type Trip } from './transport.js';

const trip: Trip = {
  mode: 'car',
  distanceKm: 10,
  durationMinutes: 30,
  occupancy: 1,
  convenience: 'easy',
  outdoorMinutes: 5,
};
it('allocates vehicle-km per traveller and never divides passenger-km by occupancy again', () => {
  expect(tripEmissions({ ...trip, occupancy: 2 }, true)).toBeCloseTo(0.8076);
  expect(tripEmissions({ ...trip, mode: 'bus', occupancy: 30 }, true)).toBeCloseTo(1.0151);
  expect(tripEmissions({ ...trip, mode: 'bus', occupancy: 10 }, true)).toBeCloseTo(1.0151);
  expect(tripEmissions(trip, false)).toBeNull();
  expect(tripEmissions({ ...trip, mode: 'other_transit' }, true)).toBeNull();
  expect(tripEmissions({ ...trip, mode: 'walk' }, false)).toBe(0);
  expect(tripEmissions({ ...trip, occupancy: 0 }, true)).toBeNull();
  expect(tripEmissions({ ...trip, outdoorMinutes: 31 }, true)).toBeNull();
});

it('shows absolute changes from zero and returns unavailable for missing or invalid comparisons', () => {
  expect(change(0, 2)).toEqual({ delta: 2, percent: null });
  expect(change(4, 2)).toEqual({ delta: -2, percent: -50 });
  expect(change(2, null)).toBeNull();
  expect(change(2, NaN)).toBeNull();
});

const now = Date.parse('2026-11-29T00:00:00Z');
const row: Sample = {
  provider: 'test',
  originalSource: 'Fixture',
  sourceUrl: 'https://example.org',
  attribution: 'Fixture',
  stationId: null,
  stationName: null,
  latitude: 28,
  longitude: 77,
  parameter: 'pm25',
  value: 60,
  unit: 'µg/m³',
  timestamp: new Date(now).toISOString(),
  retrievedAt: new Date(now).toISOString(),
  averagingPeriod: null,
  dataType: 'forecast',
  aqiStandard: null,
  cacheStatus: 'retrieved',
  freshness: 'not_applicable',
  missing: false,
};

it('calculates short outdoor segments and rejects stale or incomplete forecasts without filling gaps', () => {
  expect(outdoorScenario([row], now, 3, now)?.value).toBe(3);
  expect(outdoorScenario([row], now, 61, now)).toBeNull();
  expect(outdoorScenario([row], now, 10, now + 4 * 3_600_000)).toBeNull();
  expect(outdoorScenario([], now, null, now)).toBeNull();
  expect(outdoorScenario([], now, 0, now)?.value).toBe(0);
});

it('sums only paired forecast days and does not extrapolate missing days', () => {
  expect(
    pairedWeek([row], { start: now, minutes: 30 }, { start: now, minutes: 15 }, now, 7),
  ).toMatchObject({ baseline: 30, alternative: 15, covered: 1 });
  expect(
    pairedWeek([], { start: now, minutes: 30 }, { start: now, minutes: 15 }, now, 7),
  ).toMatchObject({ baseline: null, alternative: null, covered: 0 });
});
