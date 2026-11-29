import { describe, expect, it } from 'vitest';
import type { Sample } from '../environment.js';
import {
  dataConfidence,
  displayEuropeanAqi,
  displayUsAqi,
  dominantPollutants,
  forecastTrend,
  formatIndianTime,
  householdAdvisory,
  indianCategory,
  indicativeIndianAqi,
  indicativeSubIndex,
  lowerPollutionWindows,
  massConcentration,
  measurementFreshness,
  outdoorExposureProxy,
  reportedCpcbAqi,
  smogPersistence,
} from './index.js';

const asOf = '2026-01-02T00:00:00Z';
const station = { provider: 'test', originalSource: 'test source', stationId: 'one' };
function sample(
  parameter: string,
  value: number | null,
  offset: number,
  overrides: Partial<Sample> = {},
): Sample {
  return {
    ...station,
    stationName: 'Test station',
    sourceUrl: 'https://example.org',
    attribution: 'Test',
    latitude: 28,
    longitude: 77,
    parameter,
    value,
    unit: 'µg/m³',
    timestamp: new Date(Date.parse(asOf) + offset * 3_600_000).toISOString(),
    retrievedAt: asOf,
    averagingPeriod: '01:00:00',
    dataType: 'observed',
    aqiStandard: null,
    cacheStatus: 'retrieved',
    freshness: 'recent',
    missing: value === null,
    ...overrides,
  };
}
function observations() {
  return [
    ['pm25', 45],
    ['pm10', 50],
    ['no2', 0],
  ].flatMap(([name, value]) =>
    Array.from({ length: 16 }, (_, i) => sample(String(name), Number(value), -i)),
  );
}

describe('Indian CPCB AQI', () => {
  it.each([
    [0, 'Good'],
    [50, 'Good'],
    [51, 'Satisfactory'],
    [100, 'Satisfactory'],
    [101, 'Moderate'],
    [200, 'Moderate'],
    [201, 'Poor'],
    [300, 'Poor'],
    [301, 'Very Poor'],
    [400, 'Very Poor'],
    [401, 'Severe'],
    [500, 'Severe'],
  ] as const)('classifies %s as %s', (value, category) =>
    expect(indianCategory(value)).toBe(category),
  );

  it('interpolates published examples and guards high ozone and out-of-range indices', () => {
    expect(
      [30, 31, 45, 60, 150, 250, 380].map((value) => indicativeSubIndex('pm25', value)),
    ).toEqual([50, 51, 75, 100, 323, 400, 500]);
    expect(indicativeSubIndex('o3', 209)).toBeNull();
    expect(indianCategory(501)).toBeNull();
  });

  it.each([
    [24, 'Good', 'check_conditions'],
    [74, 'Moderate', 'caution'],
    [105, 'Poor', 'high_caution'],
    [150, 'Very Poor', 'high_caution'],
    [300, 'Severe', 'high_caution'],
  ])(
    'uses qualifying hourly PM2.5 at %s µg/m³ in the indicated household scenario',
    (pm25, category, advisory) => {
      const rows = observations().map((row) =>
        row.parameter === 'pm25' ? { ...row, value: pm25 } : { ...row, value: 0 },
      );
      const index = indicativeIndianAqi(rows, station, asOf);
      expect(index).toMatchObject({
        category,
        origin: 'locally_calculated_indicative',
        dominant: ['pm25'],
      });
      expect(householdAdvisory(index.value, true, true).level).toBe(advisory);
      expect(householdAdvisory(index.value, true, false).level).toBe('insufficient');
    },
  );

  it('uses three qualified same-station pollutants including PM and preserves valid zero', () => {
    const result = indicativeIndianAqi(observations(), station, asOf);
    expect(result).toMatchObject({
      value: 75,
      dominant: ['pm25'],
      subIndices: { no2: 0 },
      origin: 'locally_calculated_indicative',
    });
    expect(
      reportedCpcbAqi({ value: 75, sourceUrl: 'https://cpcb.gov.in', timestamp: asOf })?.origin,
    ).toBe('externally_reported');
    expect(dominantPollutants({ pm25: 0, pm10: 0 })).toEqual(['pm10', 'pm25']);
  });

  it('rejects insufficient, mixed-station, wrong-period, stale, and duplicate-only coverage', () => {
    const data = observations();
    const alternatives = [
      data.slice(0, 3),
      data.map((row) => ({ ...row, timestamp: asOf })),
      data.map((row) => ({ ...row, averagingPeriod: null })),
      data.map((row) => (row.parameter === 'no2' ? { ...row, stationId: 'two' } : row)),
      data.map((row) => ({
        ...row,
        timestamp: new Date(Date.parse(row.timestamp) - 3 * 3_600_000).toISOString(),
      })),
    ];
    for (const rows of alternatives)
      expect(indicativeIndianAqi(rows, station, asOf).value).toBeNull();
  });
});

it('normalizes mass units and preserves zero without guessing gas conversions', () => {
  expect(massConcentration(1, 'mg/m³')).toBe(1000);
  expect(massConcentration(0, 'μg/m³')).toBe(0);
  expect(massConcentration(1, 'ppm')).toBeNull();
  expect(outdoorExposureProxy(24, 'µg/m³', 30)?.value).toBe(12);
  expect(outdoorExposureProxy(null, 'µg/m³', 30)).toBeNull();
});

it('keeps index standards, advisories, freshness and Kolkata date rollover explicit', () => {
  expect(displayUsAqi(101)?.category).toBe('Unhealthy for Sensitive Groups');
  expect(displayEuropeanAqi('Fair')).toMatchObject({ standard: 'European EEA', category: 'Fair' });
  expect(householdAdvisory(250, true, true).level).toBe('high_caution');
  expect(householdAdvisory(250, true, false).level).toBe('insufficient');
  expect(measurementFreshness('2026-01-01T21:59:59Z', asOf)).toBe('stale');
  expect(formatIndianTime('2026-01-01T20:30:00Z')).toMatch(/2 Jan 2026.*02:00/);
  expect(formatIndianTime('2026-01-01T20:30:00')).toBeNull();
});

it('finds relatively lower contiguous windows and preserves forecast uncertainty', () => {
  const rows = [100, 95, 30, 20].flatMap((value, hour) => [
    sample('pm25', value, hour, { dataType: 'forecast' }),
    sample('pm10', value * 2, hour, { dataType: 'forecast' }),
    sample('no2', 20, hour, { dataType: 'forecast' }),
  ]);
  expect(lowerPollutionWindows(rows, asOf)[0]).toMatchObject({
    start: '2026-01-02T02:00:00.000Z',
    uncertainty: 'unknown',
    parameters: ['pm25', 'pm10', 'no2'],
  });
  const series = rows.filter((row) => row.parameter === 'pm25');
  expect(
    lowerPollutionWindows(
      rows.map((row) => ({ ...row, freshness: 'stale' })),
      asOf,
    ),
  ).toEqual([]);
  expect(
    lowerPollutionWindows(
      rows.map((row) => ({ ...row, retrievedAt: '2026-01-01T20:00:00Z' })),
      asOf,
    ),
  ).toEqual([]);
  expect(forecastTrend(series)).toMatchObject({ direction: 'falling', uncertainty: 'unknown' });
  expect(forecastTrend(series.map((row, i) => (i ? row : { ...row, value: null }))).direction).toBe(
    'insufficient',
  );
  expect(
    dataConfidence({ kind: 'forecast', valid: 4, expected: 4, fresh: true, cached: false }),
  ).toMatchObject({ level: 'moderate', reasons: ['Model uncertainty is not quantified.'] });
  expect(smogPersistence({ windMps: 0, pm25UgM3: series }).level).toBe('insufficient');
  expect(
    smogPersistence({
      windMps: 0,
      precipitationMmPerHour: 0,
      pm25UgM3: series.map((row) => ({ ...row, value: 80 })),
    }).level,
  ).toBe('possible_persistence');
});
