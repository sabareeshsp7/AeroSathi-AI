import { describe, expect, it } from 'vitest';
import { DataStateSchema } from './index';

describe('DataStateSchema', () => {
  it('accepts only explicit data states', () => {
    expect(DataStateSchema.safeParse('observed').success).toBe(true);
    expect(DataStateSchema.safeParse('live').success).toBe(false);
  });
});
