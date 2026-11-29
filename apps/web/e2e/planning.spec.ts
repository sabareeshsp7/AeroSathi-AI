import { expect, test } from '@playwright/test';

test('shows fixed and editable flexible events without suggesting a time when data is missing', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-30T00:00:00Z'));
  await page.goto('/my-family');
  await page.getByRole('button', { name: 'Add household' }).click();
  await page.getByLabel('City', { exact: false }).fill('Delhi');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Age group').selectOption('adult');
  await page.getByRole('button', { name: 'Add activity' }).click();
  await page.getByRole('button', { name: 'Add activity' }).click();
  const exercise = page.getByRole('group', { name: 'Activity 2' });
  await exercise.getByLabel('Activity type').selectOption('exercise');
  await exercise.getByLabel('Local start time').fill('10:30');
  await exercise.getByLabel('Timing flexibility').selectOption('flexible');
  await page.getByRole('button', { name: 'Save household locally' }).click();
  await expect(page.getByRole('heading', { name: 'Household summary' })).toBeVisible();
  await page.route('**/api/locations/search?*', (route) =>
    route.fulfill({
      json: { data: [{ id: 1, name: 'Delhi', country_code: 'IN', latitude: 28, longitude: 77 }] },
    }),
  );
  await page.route('**/api/**/forecast?*', (route) => route.fulfill({ json: { data: [] } }));
  await page.goto('/routine-planner');
  await expect(page.getByText('Original: 60 min · Fixed on this timeline')).toBeVisible();
  await page.getByRole('button', { name: 'Load forecasts for Delhi' }).click();
  await expect(
    page.getByText(/Fresh hourly pollution or precipitation data is missing/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit draft alternative' }).click();
  await page.getByLabel('Draft start').fill('09:15');
  await expect(page.getByText(/This draft overlaps another activity/)).toBeVisible();
  await page.getByLabel('Draft start').fill('11:00');
  await page.getByLabel('Draft duration (minutes)').fill('30');
  await expect(page.getByText('Draft outdoor PM2.5 proxy: Unavailable.')).toBeVisible();
  await expect(page.getByRole('heading', { name: '09:00 · Work' })).toBeVisible();
});

test('indoor sizing and user-provided observations stay separate', async ({ page }) => {
  await page.goto('/indoor-air');
  await page.getByLabel('Floor area (m²)').fill('20');
  await page.getByLabel('Ceiling height (m)').fill('2.5');
  await expect(page.getByText(/Calculated particle CADR 200 m³\/h/)).toBeVisible();
  await page.getByLabel('Air purifier availability').selectOption('available');
  await expect(
    page.getByRole('heading', { name: 'Place and maintain the purifier' }),
  ).toBeVisible();
  await page.getByLabel('Indoor sensor PM2.5 (µg/m³)').fill('0');
  await page.getByLabel('Measured at (IST)').fill('2025-11-29T07:00');
  await expect(page.getByText(/0 µg\/m³ · user-reported indoor sensor reading/)).toBeVisible();
  await expect(page.getByText(/Indoor AQI is not calculated/)).toBeVisible();
});
