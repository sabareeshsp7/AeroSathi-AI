import { describe, expect, it } from 'vitest';
import {
  Activity,
  Household,
  HouseholdStore,
  Member,
  prepareCloudHousehold,
  type Household as Profile,
} from './household.js';

const profile: Profile = {
  id: 'bec8af10-3769-4edf-b954-da25cc93a8a6',
  city: 'Bengaluru',
  language: 'en',
  home: { ventilation: 'windows', purifier: 'unknown', smokeSources: ['cooking_gas'] },
  members: [
    {
      ageGroup: 'child',
      sensitivity: 'unspecified',
      occupation: 'student',
      commuteMode: 'public_transit',
      distanceKm: 12.1,
      activities: [
        {
          kind: 'school',
          days: 'weekdays',
          start: '08:15',
          durationMinutes: 360,
          flexibility: 'fixed',
        },
      ],
    },
  ],
};

describe('household validation', () => {
  it('rejects identifiers, address-like strings and out-of-range sizes or distances', () => {
    expect(Household.safeParse(profile).success).toBe(true);
    for (const input of [
      { ...profile, city: '12 Example Street' },
      { ...profile, name: 'Private' },
      { ...profile, members: [] },
      { ...profile, members: [{ ...profile.members[0], dateOfBirth: '2015-01-01' }] },
      { ...profile, members: [{ ...profile.members[0], distanceKm: 0 }] },
    ])
      expect(Household.safeParse(input).success).toBe(false);
  });

  it('validates local time and detects fixed overlap across the week boundary', () => {
    const activity = {
      kind: 'work',
      start: '23:55',
      days: 'weekends',
      durationMinutes: 15,
      flexibility: 'fixed',
    };
    const monday = {
      kind: 'school',
      start: '00:00',
      days: 'weekdays',
      durationMinutes: 10,
      flexibility: 'fixed',
    };
    expect(Activity.safeParse({ ...activity, start: '24:00' }).success).toBe(false);
    expect(Activity.safeParse({ ...activity, durationMinutes: -5 }).success).toBe(false);
    expect(
      Member.safeParse({ ...profile.members[0], activities: [activity, monday] }).success,
    ).toBe(false);
    expect(
      Member.safeParse({
        ...profile.members[0],
        activities: [activity, { ...monday, flexibility: 'flexible' }],
      }).success,
    ).toBe(true);
  });

  it('validates local store version, duplicate keys and default consent', () => {
    const store = {
      version: 1,
      revision: null,
      profiles: [profile],
      privacy: { cloudConsent: null },
    };
    expect(HouseholdStore.safeParse(store).success).toBe(true);
    expect(HouseholdStore.safeParse({ ...store, profiles: [profile, profile] }).success).toBe(
      false,
    );
    expect(HouseholdStore.safeParse({ ...store, version: 2 }).success).toBe(false);
  });

  it('requires versioned consent and per-request confirmation and emits only minimized fields', () => {
    const consent = { cloudConsent: { version: 1, grantedAt: '2026-01-01T00:00:00Z' } };
    expect(prepareCloudHousehold(profile, consent, false)).toBeNull();
    expect(prepareCloudHousehold(profile, { cloudConsent: null }, true)).toBeNull();
    expect(
      prepareCloudHousehold(
        profile,
        { cloudConsent: { ...consent.cloudConsent, version: 2 } },
        true,
      ),
    ).toBeNull();
    const minimized = prepareCloudHousehold(profile, consent, true);
    expect(minimized?.members[0]).toMatchObject({
      occupation: 'student',
      distanceBand: '5_to_20_km',
      activities: [{ timeBand: 'morning', durationBand: 'over_90_min' }],
    });
    for (const value of [profile.id, profile.city, '08:15', '12.1', 'grantedAt'])
      expect(JSON.stringify(minimized)).not.toContain(value);
  });

  it('defaults omitted occupation to unspecified and rejects unknown occupations', () => {
    const parsed = Member.safeParse({ ...profile.members[0], occupation: undefined });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.occupation).toBe('unspecified');
    expect(Member.safeParse({ ...profile.members[0], occupation: 'astronaut' }).success).toBe(
      false,
    );
  });
});
