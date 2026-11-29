import { expect, test } from '@playwright/test';

test('illustrative demo runs without API calls and shows deterministic comparisons', async ({
  page,
  context,
}) => {
  let calls = 0;
  await page.route('**/api/**', (route) => {
    calls++;
    return route.abort();
  });
  await page.goto('/');
  if (process.env.PLAYWRIGHT_PWA === 'true') {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
  }
  await page.getByRole('link', { name: 'Open illustrative demo' }).click();
  await expect(page.getByRole('heading', { name: 'Demo mode · illustrative data' })).toBeVisible();
  await expect(page.getByText(/All pollution numbers on this page are fictional/)).toBeVisible();
  await page.getByLabel('Example city').selectOption('Bengaluru');
  await expect(page.getByText(/55 µg\/m³ in the morning/)).toBeVisible();
  await page.getByLabel('People in the shared car').selectOption('4');
  await expect(page.getByText(/Estimated reduction per traveller: 75%/)).toBeVisible();
  if (process.env.PLAYWRIGHT_PWA === 'true') {
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Demo mode · illustrative data' }),
    ).toBeVisible();
  }
  expect(calls).toBe(0);
});
