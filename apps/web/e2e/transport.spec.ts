import { expect, test } from '@playwright/test';

test('compares manual petrol and bus journeys with separate exposure and emission outcomes', async ({
  page,
}) => {
  await page.goto('/smart-commute');
  await page.getByLabel('Before distance (km)').fill('10');
  await page.getByLabel('Before duration (minutes)').fill('30');
  await page.getByLabel('After distance (km)').fill('10');
  await page.getByLabel('After duration (minutes)').fill('45');
  await page.getByLabel('After occupants').fill('30');
  await page.getByRole('checkbox', { name: /Use UK 2026 reference factors/ }).check();
  const emissions = page
    .locator('figure')
    .filter({ hasText: 'Operational emissions per traveller' });
  await expect(emissions).toContainText('1.62 kg CO₂e');
  await expect(emissions).toContainText('1.02 kg CO₂e');
  await expect(emissions).toContainText('0.6 kg CO₂e lower');
  await expect(
    page.locator('figure').filter({ hasText: 'Regional outdoor PM2.5 exposure proxy' }),
  ).toContainText('Change unavailable');
  await page.getByLabel('Before occupants').fill('2');
  await expect(emissions).toContainText('0.81 kg CO₂e');
  await expect(emissions).toContainText('higher');
  await page.getByText('Look up walking, cycling, or driving routes').click();
  await expect(
    page.getByText(/Route lookup requires an authorized routing connection/),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
});

test('exposes all six what-if scenarios and avoids projecting a week without forecasts', async ({
  page,
}) => {
  await page.goto('/what-if');
  const scenarios = page.getByLabel('What-if scenario');
  await expect(scenarios.locator('option')).toHaveCount(6);
  await scenarios.selectOption('weekly');
  await page.getByLabel('Before start (IST)').fill('08:00');
  await page.getByLabel('After start (IST)').fill('07:00');
  await page.getByLabel('Before outdoor minutes').fill('30');
  await page.getByLabel('After outdoor minutes').fill('15');
  await expect(page.getByText(/0 of 7 paired days/)).toBeVisible();
  await expect(
    page.locator('figure').filter({ hasText: 'PM2.5 proxy over covered days only' }),
  ).toContainText('Change unavailable');
  await scenarios.selectOption('duration');
  await page.getByLabel('Before outdoor minutes').fill('20');
  await page.getByLabel('After outdoor minutes').fill('25');
  await expect(page.getByRole('alert')).toContainText('no longer than the original duration');
});
