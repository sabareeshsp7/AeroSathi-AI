import { expect, test } from '@playwright/test';

const iso = (hours: number) =>
  new Date((Math.floor(Date.now() / 3_600_000) + hours) * 3_600_000).toISOString();
const point = { latitude: 28.61, longitude: 77.21 };
const stations = ['Central Monitor', 'West Monitor'].map((stationName, index) => ({
  ...point,
  longitude: point.longitude - index * 0.1,
  stationId: String(index + 1),
  stationName,
  provider: 'openaq',
  originalSource: 'Test network',
  sourceUrl: 'https://example.org/station',
  attribution: 'Test network via OpenAQ',
  sensors: [{ id: 11 + index, parameter: { name: 'pm25', units: 'µg/m³' } }],
}));

function row(parameter: string, value: number | null, hour = 0, dataType = 'observed') {
  return {
    ...point,
    provider: dataType === 'observed' ? 'openaq' : 'open-meteo-air',
    originalSource: 'Test source',
    sourceUrl: 'https://example.org/provider',
    attribution: 'Test source attribution',
    stationId: dataType === 'observed' ? '1' : null,
    stationName: dataType === 'observed' ? 'Central Monitor' : null,
    parameter,
    value,
    unit: 'µg/m³',
    timestamp: iso(hour),
    retrievedAt: iso(0),
    averagingPeriod: '01:00:00',
    dataType,
    aqiStandard: null,
    cacheStatus: 'retrieved',
    freshness: dataType === 'forecast' ? 'not_applicable' : 'recent',
    missing: value === null,
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  await page.route('**/api/**', async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    let json: unknown = { data: [] };
    if (pathname.endsWith('/locations/search'))
      json = { data: [{ ...point, id: 1, name: 'Mumbai', country: 'India', country_code: 'IN' }] };
    if (pathname.endsWith('/air-quality/current'))
      json = {
        data: [row('pm25', 42), row('pm10', null), { ...row('co', 88), unit: null }],
        mode: 'observed',
        issues: [],
      };
    if (pathname.endsWith('/air-quality/forecast'))
      json = {
        data: Array.from({ length: 50 }, (_, i) => [
          row('pm25', 90 - i, i + 1, 'forecast'),
          row('pm10', 150 - i, i + 1, 'forecast'),
        ]).flat(),
      };
    if (pathname.endsWith('/stations')) json = { data: stations };
    if (pathname.endsWith('/stations/latest'))
      json = { data: [row('pm25', searchParams.get('locationId') === '2' ? 34 : 42)] };
    if (pathname.endsWith('/air-quality/history'))
      json = { data: [row('pm25', 41, -2), row('pm25', 42, -1)] };
    if (pathname.endsWith('/stations/indicative-aqi'))
      json = {
        data: {
          value: 125,
          category: 'Moderate',
          asOf: iso(0),
          standard: 'Indian CPCB',
          origin: 'locally_calculated_indicative',
          dominant: ['pm25'],
          unavailableSensors: 0,
          station: stations[0],
        },
      };
    await route.fulfill({ json });
  });
});

test('dashboard renders accessible data, forecast ranges, map and station comparison', async ({
  page,
}) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Delhi', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toHaveCount(0);
  await expect(page.locator('main a[href^="https://"]')).toHaveCount(0);
  const graph = await page.getByRole('heading', { name: 'Pollution forecast' }).boundingBox();
  const readings = await page.getByRole('heading', { name: 'Current air quality' }).boundingBox();
  expect(graph?.y ?? Infinity).toBeLessThan(readings?.y ?? 0);
  await expect(page.getByText('42 µg/m³', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Calculate indicative AQI' }).click();
  await expect(page.getByText('Locally calculated indicative AQI', { exact: false })).toBeVisible();
  await expect(page.getByText('Dominant pollutants: PM2.5')).toBeVisible();
  await page.getByLabel('Forecast range').selectOption('72');
  await expect(
    page.getByRole('img', { name: 'Multi-day forecast line chart in µg/m³' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Relatively lower forecast pollution does not establish safe outdoor conditions.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Interactive map of monitoring stations' }),
  ).toBeVisible();
  await expect(page.locator('.station-marker')).toHaveCount(2);
  await page.getByLabel('Compare with').selectOption('2');
  await expect(page.getByRole('heading', { name: 'West Monitor' })).toBeVisible();
  await page.getByLabel('History range').selectOption('7');
  await expect(
    page.getByRole('img', { name: 'Observed pollutant history line chart in µg/m³' }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
});

test('city search, denied geolocation, provider outage and refresh remain usable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (_success: unknown, failure: (error: { code: number }) => void) =>
          failure({ code: 1 }),
      },
    });
  });
  await page.route('**/api/weather/current?*', (route) =>
    route.fulfill({ status: 429, json: { code: 'rate_limited' } }),
  );
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Use device location' }).click();
  await expect(
    page.getByText(
      'Device location is unavailable or permission was denied. Search for a city instead.',
    ),
  ).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search for a city' }).fill('Mumbai');
  await page.getByRole('button', { name: 'Mumbai, India', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Mumbai, India', exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText('The provider has reached its request limit.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Refresh data' }).click();
  await expect(
    page.getByRole('heading', { name: 'Mumbai, India', exact: true, level: 1 }),
  ).toBeVisible();
});

test('an empty station feed and a missing forecast stay visibly empty', async ({ page }) => {
  await page.route('**/api/air-quality/stations?*', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/air-quality/forecast?*', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.goto('/dashboard');
  await expect(page.getByText(/0 stations returned by OpenAQ/)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Interactive map of monitoring stations' }),
  ).toHaveCount(0);
  await expect(
    page.getByText('No values with a known unit are available for this chart.'),
  ).toBeVisible();
});

test('regional estimates supplement a sparse station without replacing its observation', async ({
  page,
}) => {
  await page.route('**/api/air-quality/regional?*', (route) =>
    route.fulfill({
      json: {
        data: [row('pm25', 31, 0, 'estimated'), row('pm10', 62, 0, 'estimated')],
      },
    }),
  );
  await page.goto('/dashboard');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Explore' })).toBeVisible();
  await expect(page.getByText('42 µg/m³', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/unit unavailable/i)).toHaveCount(0);
  const regional = page.getByRole('region', { name: 'Regional air-quality estimates' });
  await expect(regional.getByText('31 µg/m³', { exact: true })).toBeVisible();
  await expect(regional.getByText(/estimated/).first()).toBeVisible();
});
