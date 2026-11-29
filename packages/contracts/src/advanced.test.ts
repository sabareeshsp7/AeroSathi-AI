import { expect, it } from 'vitest';
import type { Sample } from './environment.js';
import { regionalContext, trustSummary } from './regional.js';
import { actionImpact, completedAction, impactProgress } from './impact.js';

const now = Date.parse('2026-11-29T01:00:00Z');
const stamp = new Date(now).toISOString();
const row: Sample = {
  provider: 'test',
  originalSource: 'Fixture',
  sourceUrl: 'https://example.org',
  attribution: 'Fixture',
  stationId: null,
  stationName: null,
  parameter: 'pm25',
  latitude: 28,
  longitude: 77,
  value: 80,
  unit: 'µg/m³',
  timestamp: stamp,
  retrievedAt: stamp,
  averagingPeriod: null,
  dataType: 'forecast',
  aqiStandard: null,
  cacheStatus: 'retrieved',
  freshness: 'not_applicable',
  missing: false,
};
const trend = Array.from({ length: 6 }, (_, i) => ({
  ...row,
  timestamp: new Date(now + i * 3_600_000).toISOString(),
}));

it('keeps incomplete weather and stale or gapped forecasts from supporting persistence', () => {
  const wind: Sample = {
    ...row,
    dataType: 'estimated',
    parameter: 'wind_speed_10m',
    unit: 'km/h',
    value: 0,
  };
  const context = regionalContext([wind], trend, now);
  expect(context.trend.direction).toBe('steady');
  expect(context.persistence.level).toBe('insufficient');
  expect(context.current.filter((item) => item.row)).toHaveLength(1);
  expect(regionalContext([wind], trend.slice(1), now).trend.direction).toBe('insufficient');
  expect(
    regionalContext(
      [wind],
      trend.map((item) => ({ ...item, retrievedAt: new Date(now - 4 * 3_600_000).toISOString() })),
      now,
    ).coverage,
  ).toBe(0);
});

it('reports distance only for an observation and completeness only for usable units', () => {
  const point = { latitude: 28, longitude: 77 };
  const measured = { ...row, dataType: 'observed' as const, stationId: 'fixture', value: 0 };
  expect(trustSummary([measured], point, now + 60_000)).toMatchObject({
    stationDistance: 0,
    available: 1,
    ageMinutes: 1,
  });
  expect(trustSummary([{ ...row, dataType: 'estimated', unit: null }], point, now)).toMatchObject({
    stationDistance: null,
    available: 0,
  });
  expect(trustSummary([], point, now)).toBeNull();
});

it('counts confirmed past actions once and keeps missing impact estimates unavailable', () => {
  const input = {
    date: '2026-11-29',
    time: '06:00',
    kind: 'shorter_outdoor',
    completed: true,
    transport: null,
    exposure: { baseline: { pm25: 60, minutes: 60 }, actual: { pm25: 60, minutes: 30 } },
  };
  expect(completedAction({ ...input, completed: false }, now)).toBeNull();
  expect(completedAction({ ...input, time: '23:30' }, now)).toBeNull();
  const validated = completedAction(input, now);
  expect(validated).not.toBeNull();
  if (!validated) throw new Error('invalid_fixture');
  expect(actionImpact(validated)).toEqual({ avoidedKg: null, exposureChange: -30 });
  expect(impactProgress([validated, validated], now)).toMatchObject({
    week: { count: 1, exposureChange: -30, avoidedKg: null, emissionsCount: 0 },
    month: { count: 1 },
  });
});
