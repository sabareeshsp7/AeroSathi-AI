import { expect, test } from '@playwright/test';
import { groups, pages } from '../src/routes';

test('every workspace link opens its route with a heading and no horizontal overflow', async ({
  page,
}) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 503, json: { code: 'not_configured' } }),
  );
  await page.goto('/');
  const header = page.getByRole('banner');
  await expect(header.getByRole('button', { name: 'Explore', exact: true })).toBeVisible();
  await expect(header.getByRole('button', { name: 'More', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: 'AI Assistant', exact: true })).toBeVisible();
  await expect(page.getByText('See environmental data sources')).toHaveCount(0);
  await expect(page.locator('a[href^="https://"], a[href^="http://"]')).toHaveCount(0);
  await page.getByRole('link', { name: /Open dashboard/ }).click();
  for (const [title, slug] of pages) {
    const explore = groups[0].pages.some((item) => item[1] === slug);
    await page.getByRole('button', { name: explore ? 'Explore' : 'More', exact: true }).click();
    const navigation = page.locator(explore ? '#explore-links' : '#more-links');
    await navigation.getByRole('link', { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp('/' + slug + '$'));
    await expect(
      page.getByRole('heading', {
        name: slug === 'dashboard' ? 'Delhi' : title,
        exact: true,
        level: 1,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      slug,
    ).toBe(true);
  }
});

test('keyboard and outside clicks dismiss the header dropdown', async ({ page }) => {
  await page.goto('/alerts');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  {
    const menu = page.getByRole('button', { name: 'Explore', exact: true });
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#explore-links')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#explore-links')).toBeHidden();
    await expect(menu).toBeFocused();
  }
  await page.getByRole('button', { name: 'Explore', exact: true }).click();
  await expect(page.locator('#explore-links')).toBeVisible();
  await page.locator('.topbar-inner').click({ position: { x: 2, y: 2 } });
  await expect(page.locator('#explore-links')).toBeHidden();
});
