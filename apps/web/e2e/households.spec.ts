import { expect, test } from '@playwright/test';

test('creates, edits, persists and deletes a household without profile network calls', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (['fetch', 'xhr'].includes(request.resourceType()))
      calls.push(new URL(request.url()).pathname);
  });
  await page.goto('/my-family');
  await expect(page.getByText('No profiles saved.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Add household' }).click();
  await page.getByLabel('City', { exact: false }).fill('Delhi');
  await page.getByLabel('Household size').fill('2');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Home ventilation').selectOption('windows');
  await page.getByLabel('Air purifier').selectOption('available');
  await page.getByLabel('Gas cooking').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  const child = page.getByRole('group', { name: 'Member 1' });
  await child.getByLabel('Age group').selectOption('child');
  await child.getByLabel('Commuting mode').selectOption('cycle');
  await child.getByLabel('Approximate one-way distance (km)').fill('4.5');
  await child.getByRole('button', { name: 'Add activity' }).click();
  await child.getByLabel('Activity type').selectOption('exercise');
  await child.getByLabel('Local start time').fill('07:15');
  await child.getByLabel('Duration (minutes)').fill('25');
  await child.getByLabel('Timing flexibility').selectOption('flexible');
  await page
    .getByRole('group', { name: 'Member 2' })
    .getByLabel('Age group')
    .selectOption('senior');
  await page.getByRole('button', { name: 'Save household locally' }).click();
  await expect(page.getByRole('heading', { name: 'Household summary' })).toBeVisible();
  await expect(page.getByText('0 fixed · 1 flexible')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Member 2 · Senior' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Household summary' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit household' }).click();
  await page.getByLabel('Preferred language').selectOption('hi');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save household locally' }).click();
  await expect(page.getByText('Delhi · 2 members · Hindi')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save cloud AI preference' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /I consent/ }).check();
  await page.getByRole('button', { name: 'Save cloud AI preference' }).click();
  await expect(page.getByText('Cloud AI preference enabled.', { exact: false })).toBeVisible();
  await page.getByText('Preview minimized cloud fields').click();
  await expect(page.locator('pre')).toContainText('morning');
  await expect(page.locator('pre')).not.toContainText('07:15');
  await expect(page.locator('pre')).not.toContainText('Delhi');
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Revoke cloud AI consent' }).click();
  await expect(page.getByText('Cloud AI preference off.')).toBeVisible();
  await page.goto('/my-family');
  await page.getByRole('button', { name: 'Delete household', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByText('No profiles saved.', { exact: false })).toBeVisible();
  await page.getByRole('checkbox', { name: /I consent/ }).check();
  await page.getByRole('button', { name: 'Save cloud AI preference' }).click();
  await page.getByRole('button', { name: 'Delete all household data' }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(
    page.getByText('All local household data and cloud consent were cleared.'),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText('Cloud AI preference off.')).toBeVisible();
  expect(calls).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
});
