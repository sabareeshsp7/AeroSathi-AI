import { expect, it } from 'vitest';
import { createPublicApiBudget } from './public-api-budget.js';

const visitor = (address: string) => new Headers({ 'x-vercel-forwarded-for': address });

it('isolates visitors and API groups and resets counts after ten minutes', () => {
  let now = 0;
  const reserve = createPublicApiBudget(() => now);
  const first = visitor('192.0.2.1');
  for (let index = 0; index < 6; index++) expect(reserve('ai', first)).toBeNull();
  expect(reserve('ai', first)).toBe(600);
  expect(reserve('ai', visitor('2001:db8::1'))).toBeNull();
  expect(reserve('routing', first)).toBeNull();
  now += 599_500;
  expect(reserve('ai', first)).toBe(1);
  now += 500;
  expect(reserve('ai', first)).toBeNull();
});

it('caps total calls across visitors and shares a bucket for invalid addresses', () => {
  const reserve = createPublicApiBudget(() => 0);
  for (let index = 1; index <= 18; index++)
    expect(reserve('ai', visitor('192.0.2.' + index))).toBeNull();
  expect(reserve('ai', visitor('192.0.2.19'))).toBe(600);
  for (let index = 0; index < 10; index++)
    expect(reserve('routing', visitor('invalid-' + index))).toBeNull();
  expect(reserve('routing', new Headers())).toBe(600);
});
