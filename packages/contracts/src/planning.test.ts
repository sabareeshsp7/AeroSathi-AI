import { expect, it } from 'vitest';
import type { Sample } from './environment.js';
import type { Activity } from './household.js';
import { activityProxy, forecastCells, indiaDay, planDay, timeline } from './planning.js';
import { indoorGuidance, indoorMeasurement, purifierSizing } from './indoor.js';

const date = '2026-11-30';
const midnight = Date.parse(date + 'T00:00:00+05:30');
const now = midnight + 4 * 3_600_000;
const base = Math.floor(midnight / 3_600_000) * 3_600_000;
function row(
  hour: number,
  parameter: string,
  value: number,
  updates: Partial<Sample> = {},
): Sample {
  return {
    provider: 'test',
    originalSource: 'Fixture',
    sourceUrl: 'https://example.org',
    attribution: 'Fixture',
    stationId: null,
    stationName: null,
    latitude: 28,
    longitude: 77,
    parameter,
    value,
    unit: parameter === 'precipitation' ? 'mm' : 'µg/m³',
    timestamp: new Date(base + hour * 3_600_000).toISOString(),
    retrievedAt: new Date(now).toISOString(),
    averagingPeriod: null,
    dataType: 'forecast',
    aqiStandard: null,
    cacheStatus: 'retrieved',
    freshness: 'not_applicable',
    missing: false,
    ...updates,
  };
}
const exercise: Activity = {
  kind: 'exercise',
  days: 'daily',
  durationMinutes: 30,
  start: '08:00',
  flexibility: 'flexible',
};
const fixed: Activity = {
  ...exercise,
  kind: 'school',
  start: '06:00',
  durationMinutes: 120,
  flexibility: 'fixed',
};
const pm = Array.from({ length: 25 }, (_, i) => row(i, 'pm25', i === 8 ? 100 : 20));
const dry = Array.from({ length: 26 }, (_, i) => row(i, 'precipitation', 0));

it('integrates fractions across real UTC hours and rejects incomplete or stale coverage', () => {
  const cells = forecastCells([row(8, 'pm25', 40), row(9, 'pm25', 20)], 'pm25', now);
  expect(activityProxy(cells, midnight + 8 * 3_600_000, 60, now)?.value).toBe(30);
  expect(activityProxy(cells, midnight + 8 * 3_600_000, 120, now)).toBeNull();
  expect(
    forecastCells(
      [row(8, 'pm25', 0, { retrievedAt: new Date(now - 4 * 3_600_000).toISOString() })],
      'pm25',
      now,
    ).size,
  ).toBe(0);
  expect(forecastCells([row(8, 'pm25', 0), row(8, 'pm25', 2)], 'pm25', now).size).toBe(0);
  expect(forecastCells([row(8, 'pm25', 0)], 'pm25', now).get(base + 8 * 3_600_000)?.value).toBe(0);
});

it('offers future lower-proxy periods only with dry weather and no conflict with fixed commitments', () => {
  const plan = planDay(date, [exercise, fixed], pm, dry, now);
  const picks = plan.suggestions(exercise, 0);
  expect(picks.map((item) => item.period)).toEqual(['Morning', 'Afternoon', 'Evening']);
  expect(
    picks.every((item) => item.start >= 480 && item.estimate.value < item.baseline.value),
  ).toBe(true);
  expect(plan.suggestions(fixed, 1)).toEqual([]);
  expect(planDay(date, [exercise], pm, [], now).suggestions(exercise, 0)).toEqual([]);
  expect(
    planDay(
      date,
      [exercise],
      pm,
      dry.map((item) => ({ ...item, value: 1 })),
      now,
    ).suggestions(exercise, 0),
  ).toEqual([]);
  expect(
    planDay(
      date,
      [exercise],
      pm.map((item) => ({ ...item, value: 100 })),
      dry,
      now,
    ).suggestions(exercise, 0),
  ).toEqual([]);
});

it('carries an overnight fixed weekend activity into Monday in IST', () => {
  expect(indiaDay(midnight)).toBe(date);
  const overnight = { ...fixed, days: 'weekends' as const, start: '23:30' };
  expect(timeline(date, [overnight])).toMatchObject([{ start: -30, carry: true }]);
  expect(planDay(date, [overnight], [], [], now).overlaps(10, 30, 1)).toBe(true);
});

it('sizes a purifier from volume and target, preserves sensor zero, and rejects future measurements', () => {
  expect(purifierSizing({ areaM2: 20, ceilingM: 2.5, targetAch: 4 })).toMatchObject({
    volumeM3: 50,
    flowM3h: 200,
  });
  expect(purifierSizing({ areaM2: 0, ceilingM: 2.5, targetAch: 4 })).toBeNull();
  expect(
    indoorMeasurement({ pm25: 0, measuredAt: new Date(now).toISOString() }, now),
  ).toMatchObject({ pm25: 0, stale: false });
  expect(
    indoorMeasurement({ pm25: 0, measuredAt: new Date(now + 1).toISOString() }, now),
  ).toBeNull();
  expect(
    indoorMeasurement({ pm25: 10, measuredAt: new Date(now - 3 * 3_600_000).toISOString() }, now)
      ?.stale,
  ).toBe(true);
});

it('gives ventilation caveats and specific source-control advice without inferring indoor measurements', () => {
  const profile = {
    ventilation: 'windows',
    purifier: 'available',
    smokeSources: ['incense'],
    cooking: 'daily',
    exhaust: 'ducted',
    occupancy: 3,
    severeAdvisory: true,
    outdoor: 'unavailable',
  };
  const guidance = indoorGuidance(profile);
  expect(guidance.map((item) => item.title)).toContain('Use cooking exhaust');
  expect(guidance.map((item) => item.title)).toContain('Place and maintain the purifier');
  expect(guidance.find((item) => item.title.includes('airing'))?.text).toContain(
    'official local guidance',
  );
  expect(guidance.every((item) => item.source)).toBe(true);
  expect(indoorGuidance({ ...profile, occupancy: 0 })).toEqual([]);
});
