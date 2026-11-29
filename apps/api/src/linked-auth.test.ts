import { expect, it } from 'vitest';
import { linkedReviewer, protectedAuthLevel } from './linked-auth.js';

it('defaults to Function keys and rejects an absent or malformed linked principal', () => {
  expect(protectedAuthLevel).toBe('function');
  expect(linkedReviewer(new Headers())).toBe(false);
  expect(linkedReviewer(new Headers({ 'x-ms-client-principal': 'wrong!' }))).toBe(false);
});

it('requires both authenticated and invited reviewer roles', () => {
  const headers = (userRoles: string[]) =>
    new Headers({
      'x-ms-client-principal': Buffer.from(JSON.stringify({ userId: 'test', userRoles })).toString(
        'base64',
      ),
    });
  expect(linkedReviewer(headers(['authenticated']))).toBe(false);
  expect(linkedReviewer(headers(['aerosathi-reviewer']))).toBe(false);
  expect(linkedReviewer(headers(['authenticated', 'aerosathi-reviewer']))).toBe(true);
});
