import { describe, expect, it } from 'vitest';
import type { Household, Member } from '@aerosathi/contracts';
import { householdSummary, memberAdvisories } from './advisories';

const baseMember: Member = {
  ageGroup: 'adult',
  sensitivity: 'standard',
  occupation: 'unspecified',
  commuteMode: 'none',
  distanceKm: null,
  activities: [],
};

describe('household advisories', () => {
  it('returns default advice when no risk triggers apply', () => {
    expect(memberAdvisories(baseMember)).toEqual([
      'Check current conditions before outdoor activities. Add routine details for more tailored planning notes.',
    ]);
  });

  it('generates tailored advisories for child, senior, extra_caution, outdoor_worker, exercise, fixed, and active commute', () => {
    const richMember: Member = {
      ageGroup: 'child',
      sensitivity: 'extra_caution',
      occupation: 'outdoor_worker',
      commuteMode: 'cycle',
      distanceKm: 4,
      activities: [
        {
          kind: 'exercise',
          days: 'daily',
          start: '07:00',
          durationMinutes: 30,
          flexibility: 'fixed',
        },
      ],
    };
    const notes = memberAdvisories(richMember);
    expect(notes.length).toBe(6);
    expect(notes.some((n) => n.includes('school travel'))).toBe(true);
    expect(notes.some((n) => n.includes('extra-caution'))).toBe(true);
    expect(notes.some((n) => n.includes('Outdoor work'))).toBe(true);
    expect(notes.some((n) => n.includes('exercise'))).toBe(true);
    expect(notes.some((n) => n.includes('fixed commitments'))).toBe(true);
    expect(notes.some((n) => n.includes('active commute'))).toBe(true);

    const seniorNotes = memberAdvisories({ ...baseMember, ageGroup: 'senior' });
    expect(seniorNotes.some((n) => n.includes('backup plan'))).toBe(true);
  });

  it('summarizes household age counts, activity flexibility, and home environment notes', () => {
    const profile: Household = {
      id: 'bec8af10-3769-4edf-b954-da25cc93a8a6',
      city: 'Delhi',
      language: 'en',
      home: {
        ventilation: 'limited',
        purifier: 'available',
        smokeSources: ['incense'],
      },
      members: [
        {
          ...baseMember,
          ageGroup: 'child',
          activities: [
            {
              kind: 'school',
              days: 'weekdays',
              start: '08:00',
              durationMinutes: 300,
              flexibility: 'fixed',
            },
          ],
        },
        {
          ...baseMember,
          ageGroup: 'senior',
          activities: [
            {
              kind: 'errands',
              days: 'weekends',
              start: '10:00',
              durationMinutes: 45,
              flexibility: 'flexible',
            },
          ],
        },
      ],
    };
    const summary = householdSummary(profile);
    expect(summary.counts).toEqual({ child: 1, adult: 0, senior: 1 });
    expect(summary.fixedActivities).toBe(1);
    expect(summary.flexibleActivities).toBe(1);
    expect(summary.homeNotes).toHaveLength(3);
  });
});
