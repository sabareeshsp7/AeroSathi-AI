import { expect, test } from '@playwright/test';

test('records completed activities once and shares only an opted-in count', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00Z'));
  await page.goto('/my-impact');
  await expect(page.getByText('No completed actions logged.')).toBeVisible();
  async function log() {
    await page.getByLabel('Completion time (IST)').fill('07:00');
    await page.getByLabel('I confirm I completed this activity.').check();
    await page.getByRole('button', { name: 'Log completed action' }).click();
  }
  await log();
  await expect(page.getByText('Completed action saved locally.')).toBeVisible();
  await log();
  await expect(page.getByRole('alert')).toContainText('already logged');
  await expect(page.getByRole('button', { name: 'Delete entry' })).toHaveCount(1);
  const writes: unknown[] = [];
  await page.route('**/api/community/impact', (route) => {
    if (route.request().method() === 'POST') {
      writes.push(route.request().postDataJSON());
      return route.fulfill({ json: { accepted: true } });
    }
    return route.fulfill({
      json: { day: '2026-11-28', state: 'suppressed', reportFloor: null, actionFloor: null },
    });
  });
  await page.goto('/community');
  await expect(page.getByText(/Your contribution would report 1/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share count' })).toBeDisabled();
  expect(writes).toHaveLength(0);
  await page.getByLabel('I agree to include this count in the community aggregate.').check();
  await page.getByRole('button', { name: 'Share count' }).click();
  await expect(page.getByText(/Count submitted/)).toBeVisible();
  expect(writes).toEqual([{ optIn: true, count: 1, nonce: expect.any(String) }]);
});

test('smog separates missing forecasts, weather and satellite coverage', async ({ page }) => {
  await page.route('**/api/locations/search?*', (route) =>
    route.fulfill({
      json: { data: [{ id: 1, name: 'Delhi', country_code: 'IN', latitude: 28, longitude: 77 }] },
    }),
  );
  await page.route('**/api/air-quality/forecast?*', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/weather/current?*', (route) =>
    route.fulfill({ status: 503, json: { code: 'not_configured' } }),
  );
  await page.route('**/api/air-quality/current?*', (route) =>
    route.fulfill({ json: { data: [], mode: 'unavailable', issues: [] } }),
  );
  await page.goto('/smog-intelligence');
  await page.getByLabel('Forecast city').fill('Delhi');
  await page.getByRole('button', { name: 'Load city forecast' }).click();
  await expect(
    page.getByRole('heading', { name: 'Unable to refresh weather conditions' }),
  ).toBeVisible();
  await expect(page.getByText(/0 of 6 upcoming hourly values available/)).toBeVisible();
  await expect(
    page.getByText(/Satellite lookup requires an authorized FIRMS connection/),
  ).toBeVisible();
  await expect(page.getByText('No current pollutant data is available to assess.')).toBeVisible();
});
