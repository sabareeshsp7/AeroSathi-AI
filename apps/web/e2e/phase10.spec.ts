import { test, expect } from '@playwright/test';

test('reminder is recorded only once across reloads', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T02:30:00Z'));
  await page.goto('/alerts');
  await page.getByRole('checkbox', { name: 'Daily routine reminder' }).check();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  const reminder = page.getByText(/Review your daily plan\./);
  await expect(reminder).toHaveCount(1);
  await page.reload();
  await expect(reminder).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear history' }).click();
  await page.reload();
  await expect(reminder).toHaveCount(0);
});

test('locale survives navigation and unsupported speech has an explanation', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined });
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined });
    Object.defineProperty(window, 'speechSynthesis', { value: undefined });
  });
  await page.goto('/assistant');
  await expect(page.getByText('Speech recognition is unavailable in this browser.')).toBeVisible();
  await expect(page.getByText('Speech synthesis is unavailable in this browser.')).toBeVisible();
  await page.getByLabel('Language').selectOption('hi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { name: 'एआई सहायक' })).toBeVisible();
  await page.goto('/alerts');
  await expect(page.getByRole('heading', { name: 'सूचना केंद्र' })).toBeVisible();
});

test('asks for browser permission only on the explicit button', async ({ page }) => {
  await page.addInitScript(() => {
    class TestNotification {
      static permission = 'default';
      static calls = 0;
      static async requestPermission() {
        this.calls++;
        this.permission = 'denied';
        return 'denied';
      }
    }
    Object.defineProperty(window, 'Notification', { value: TestNotification });
  });
  await page.goto('/alerts');
  const count = () => page.evaluate(() => Reflect.get(Notification, 'calls'));
  expect(await count()).toBe(0);
  await page.getByRole('button', { name: 'Save preferences' }).click();
  expect(await count()).toBe(0);
  await page.getByRole('button', { name: 'Enable browser notifications' }).click();
  await expect(page.getByText('Browser permission denied')).toBeVisible();
  expect(await count()).toBe(1);
});

test('production shell and saved environmental readings work offline', async ({
  page,
  context,
}) => {
  test.skip(process.env.PLAYWRIGHT_PWA !== 'true', 'Requires the production Vite build');
  const now = new Date().toISOString();
  const row = {
    provider: 'cpcb',
    originalSource: 'Fixture',
    sourceUrl: 'https://example.com',
    attribution: 'Fixture',
    stationId: '1',
    stationName: 'Fixture station',
    parameter: 'pm25',
    value: 37,
    unit: 'µg/m³',
    timestamp: now,
    retrievedAt: now,
    averagingPeriod: null,
    dataType: 'observed',
    aqiStandard: null,
    cacheStatus: 'retrieved',
    freshness: 'recent',
    missing: false,
    latitude: 28.61,
    longitude: 77.21,
  };
  await page.route('**/api/**', (route) =>
    route.fulfill({
      json: route.request().url().includes('air-quality/current')
        ? { data: [row], mode: 'observed', issues: [] }
        : { data: [] },
    }),
  );
  await page.goto('/dashboard');
  await expect(page.getByText('37 µg/m³', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await (await caches.open('aerosathi-public-snapshots-v1')).keys()).length,
      ),
    )
    .toBe(1);
  await page.unrouteAll();
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Offline. Saved readings may be old.')).toBeVisible();
  await expect(page.getByText('37 µg/m³', { exact: true })).toBeVisible();
  await expect(page.getByText(/observed .*stale.*cached/)).toBeVisible();
  await expect(
    page.getByText('No relatively lower window was identified from the available forecasts.'),
  ).toHaveCount(0);
  await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Notification center' })).toBeVisible();
});
