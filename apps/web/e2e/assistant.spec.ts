import { expect, test } from '@playwright/test';

test('announces a request limit and keeps the question available for retry', async ({ page }) => {
  await page.route('**/api/ai/chat', (route) =>
    route.fulfill({
      status: 429,
      headers: { 'retry-after': '60' },
      json: { code: 'rate_limited' },
    }),
  );
  await page.goto('/assistant');
  const question = page.getByLabel('Your question');
  await question.fill('What is PM2.5?');
  await page.getByRole('button', { name: 'Get guidance' }).press('Enter');
  await expect(page.getByRole('alert')).toContainText('The assistant reached its request limit.');
  await expect(question).toHaveValue('What is PM2.5?');
});

test('assistant requests an Azure answer and displays its verified citations', async ({ page }) => {
  const payloads: unknown[] = [];
  await page.route('**/api/ai/chat', async (route) => {
    payloads.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        mode: 'chat',
        origin: 'azure-openai',
        reason: null,
        answer: 'There is no recent local AQI reading to interpret.',
        location: 'Delhi',
        environmentalStatus: 'unavailable',
        recommendations: [
          {
            title: 'Check local readings',
            activity: 'Review the official station bulletin.',
            explanation: 'The time and source matter.',
            affectedProfile: [],
            evidence: [],
            timing: null,
            alternative: 'Check the local authority bulletin.',
            impact: 'A timing change may reduce outdoor exposure.',
            limitations: ['Current local air quality is unavailable.'],
            citationIds: ['cpcb-national-aqi'],
          },
        ],
        sources: [
          {
            id: 'cpcb-national-aqi',
            title: 'CPCB National Air Quality Index',
            url: 'https://www.cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvQWJvdXRfQVFJLnBkZg',
            reviewedOn: '2026-11-29',
            geography: 'India',
          },
        ],
      },
    });
  });
  await page.goto('/assistant');
  await expect(page.getByRole('heading', { name: 'Reviewer access' })).toHaveCount(0);
  await page.getByLabel('Indian city (optional)').fill('Delhi');
  await page.getByRole('button', { name: 'What does the local AQI tell me?' }).click();
  await expect(page.getByLabel('Your question')).toHaveValue('What does the local AQI tell me?');
  await expect(page.getByText('Use cloud AI for this request.', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Get guidance' }).click();
  await expect(page.getByRole('heading', { name: 'Azure OpenAI' })).toBeVisible();
  await expect(page.getByText('There is no recent local AQI reading to interpret.')).toBeVisible();
  await expect(page.getByText('CPCB National Air Quality Index', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'CPCB National Air Quality Index' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.cpcb\.nic\.in\//,
  );
  expect(payloads).toEqual([
    {
      topic: 'aqi',
      question: 'What does the local AQI tell me?',
      locale: 'en',
      cloud: true,
      city: 'Delhi',
    },
  ]);
  await page.getByRole('button', { name: 'Clear conversation' }).click();
  await expect(page.getByRole('heading', { name: 'Azure OpenAI' })).toHaveCount(0);
});

test('dashboard chat sends the selected city and reports unavailable Azure answers', async ({
  page,
}) => {
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/ai/chat', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      cloud: true,
      question: 'What is PM2.5 right now?',
      locale: 'en',
      topic: 'aqi',
      focus: 'pm25',
      city: 'Delhi',
    });
    return route.fulfill({
      json: {
        mode: 'chat',
        origin: 'rule-based',
        reason: 'ai_unavailable',
        location: 'Delhi',
        environmentalStatus: 'unavailable',
        recommendations: [],
        sources: [],
      },
    });
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'AI air briefing' })).toBeVisible();
  await page.getByLabel('Your question').fill('What is PM2.5 right now?');
  await page.getByRole('button', { name: 'Get guidance' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Azure OpenAI could not produce an answer' }),
  ).toBeVisible();
});
