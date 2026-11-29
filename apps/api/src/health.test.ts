import { describe, expect, it } from 'vitest';
import { getHealth } from './health';

describe('getHealth', () => {
  it('returns a validated deterministic health response', () => {
    const value = getHealth(new Date('2026-01-01T00:00:00.000Z'));
    expect(value).toEqual({
      status: 'ok',
      service: 'aerosathi-api',
      timestamp: '2026-01-01T00:00:00.000Z',
      phase: '12',
    });
  });
});
