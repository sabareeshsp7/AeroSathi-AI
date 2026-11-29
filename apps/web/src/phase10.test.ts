import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Sample, classifyAirQuestion } from '@aerosathi/contracts';
import { pages } from './routes';
import { translate, type Locale } from './locale-core';
import { defaults, evaluate, freshForecast, quietHours } from './alerts/rules';
import { permission, requestAlertPermission } from './alerts/permission';
import { speechSupport } from './assistant/speech-support';
import { snapshotKey } from './environment/snapshots';

const now = Date.parse('2026-11-01T02:30:00Z');
const time = new Date(now).toISOString();
const reading: Sample = {
  provider: 'openaq',
  originalSource: 'Test',
  sourceUrl: 'https://example.com',
  attribution: 'Test',
  stationId: '1',
  stationName: 'Test',
  latitude: 25,
  longitude: 75,
  parameter: 'us_aqi',
  value: 310,
  unit: null,
  timestamp: time,
  retrievedAt: time,
  averagingPeriod: null,
  dataType: 'estimated',
  aqiStandard: 'US',
  cacheStatus: 'retrieved',
  freshness: 'recent',
  missing: false,
};

describe('running-app alerts', () => {
  it('uses IST quiet hours including overnight and schedules once per day', () => {
    expect(quietHours(Date.parse('2026-11-01T18:00:00Z'), '22:00', '07:00')).toBe(true);
    expect(quietHours(now, '22:00', '07:00')).toBe(false);
    expect(quietHours(now, '08:00', '08:00')).toBe(false);
    const config = { ...defaults, reminder: true };
    expect(evaluate(config, now, [], {}, {})).toMatchObject([{ kind: 'Daily routine reminder' }]);
    expect(evaluate(config, now + 60_000, [], {}, {}).map((a) => a.key)).toEqual(
      evaluate(config, now, [], {}, {}).map((a) => a.key),
    );
    expect(evaluate(config, now + 6 * 60_000, [], {}, {})).toEqual([]);
  });
  it('distinguishes standards and rules out stale, missing and offline readings', () => {
    const config = { ...defaults, aqi: true, severe: true };
    expect(evaluate(config, now, [reading], {}, {})).toMatchObject([
      { kind: 'Severe pollution', status: 'estimated' },
    ]);
    expect(evaluate({ ...config, standard: 'Indian' }, now, [reading], {}, {})).toEqual([]);
    expect(evaluate(config, now, [{ ...reading, value: 200 }], {}, {})).toMatchObject([
      { kind: 'AQI threshold' },
    ]);
    for (const patch of [
      { freshness: 'stale' as const },
      { cacheStatus: 'cached' as const },
      { missing: true },
      { value: null },
    ]) {
      expect(evaluate(config, now, [{ ...reading, ...patch }], {}, {})).toEqual([]);
    }
  });
  it('compares overlapping hours from fresh forecasts and allows measured zero', () => {
    const rows = [0, 1, 2].map((i) => ({
      ...reading,
      parameter: 'pm25',
      value: 0,
      unit: 'µg/m³',
      dataType: 'forecast' as const,
      timestamp: new Date(now + i * 3_600_000).toISOString(),
    }));
    const config = { ...defaults, forecast: true };
    const baseline = freshForecast(rows, now);
    const latest = freshForecast(
      rows.map((row) => ({ ...row, value: 40 })),
      now,
    );
    expect(evaluate(config, now, [], baseline, latest)).toMatchObject([
      { kind: 'Forecast change' },
    ]);
    expect(evaluate(config, now, [], {}, latest)).toEqual([]);
    expect(
      freshForecast(
        rows.map((row) => ({ ...row, freshness: 'stale' })),
        now,
      ),
    ).toEqual({});
  });
});
afterEach(() => vi.unstubAllGlobals());
it('checks notification support and only prompts explicitly', async () => {
  expect(permission()).toBe('unsupported');
  const requestPermission = vi.fn(async () => 'granted');
  vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  expect(permission()).toBe('default');
  expect(requestPermission).not.toHaveBeenCalled();
  expect(await requestAlertPermission()).toBe('granted');
  expect(requestPermission).toHaveBeenCalledOnce();
  vi.stubGlobal('Notification', { permission: 'denied', requestPermission });
  expect(await requestAlertPermission()).toBe('denied');
  expect(requestPermission).toHaveBeenCalledOnce();
});
it('detects speech features and ignores unsupported browser APIs', () => {
  expect(speechSupport({})).toEqual({ recognition: undefined, synthesis: undefined });
  const recognition = function () {};
  expect(speechSupport({ webkitSpeechRecognition: recognition }).recognition).toBe(recognition);
});
it.each(['en', 'hi', 'kn', 'ta'] as const)(
  'has navigation, environmental statuses and localized questions in %s',
  (locale: Locale) => {
    for (const [name] of pages) expect(translate(locale, name) === name).toBe(locale === 'en');
    for (const status of ['observed', 'estimated', 'forecast', 'stale', 'cached', 'unavailable'])
      expect(translate(locale, status) === status).toBe(locale === 'en');
    expect(classifyAirQuestion(translate(locale, 'When is the lower-pollution window?'))).toBe(
      'schedule',
    );
    expect(classifyAirQuestion(translate(locale, 'How can I reduce indoor smoke?'))).toBe('indoor');
  },
);
it('limits offline keys to public city weather and air endpoints', () => {
  expect(snapshotKey('air-quality/current', { city: 'Delhi', lat: '28.6', lon: '77.2' })).toContain(
    '/offline-data/',
  );
  expect(snapshotKey('air-quality/current', { lat: '28.6', lon: '77.2' })).toBeNull();
  expect(snapshotKey('ai/chat', { city: 'Delhi', lat: '28.6', lon: '77.2' })).toBeNull();
  expect(
    snapshotKey('weather/forecast', { city: 'Delhi', lat: '28.6', lon: '77.2', token: 'secret' }),
  ).toBeNull();
});
