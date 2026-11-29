/**
 * @module household
 * @description Local-first household profile contracts for AeroSathi.
 *
 * Privacy principles:
 * - All profile data is stored in browser IndexedDB; no server receives it without explicit consent.
 * - Cloud transmission requires a per-request `confirmed: true` flag and versioned consent.
 * - Minimized cloud payloads use coarse bands (age groups, distance bands, duration bands) so
 *   exact schedules and addresses never leave the device.
 * - Household IDs are UUIDs generated locally; they are stripped before cloud transmission.
 *
 * Problem Statement alignment:
 * - `OccupationType` captures the user's work environment to contextualize outdoor-exposure risk.
 * - `Member.occupation` complements activity scheduling for personalised guidance.
 * - `ActivityKind` already includes `work` and `school` to represent schedule context.
 */
import { z } from 'zod';

export const AgeGroup = z.enum(['child', 'adult', 'senior']);
export const Sensitivity = z.enum(['unspecified', 'standard', 'extra_caution']);
export const CommuteMode = z.enum([
  'none',
  'walk',
  'cycle',
  'public_transit',
  'car',
  'motorcycle',
  'mixed',
]);
export const Language = z.enum(['en', 'hi', 'bn', 'ta', 'te', 'mr', 'kn', 'gu', 'ml', 'ur', 'pa']);
export const Ventilation = z.enum([
  'limited',
  'windows',
  'cross_ventilation',
  'mechanical',
  'unknown',
]);
export const SmokeSource = z.enum([
  'cooking_gas',
  'cooking_solid_fuel',
  'incense',
  'tobacco',
  'other_combustion',
]);
export const Purifier = z.enum(['available', 'unavailable', 'unknown']);
export const ActivityKind = z.enum(['work', 'school', 'exercise', 'errands', 'other']);
export const DayPattern = z.enum(['weekdays', 'weekends', 'daily']);
export const Flexibility = z.enum(['fixed', 'flexible']);

/**
 * Occupation category describing the member's primary work environment.
 * Used to contextualise outdoor-exposure risk in AI recommendations.
 * `outdoor_worker` members receive stronger shift-activity and protection guidance.
 */
export const OccupationType = z.enum([
  'indoor_office',
  'outdoor_worker',
  'student',
  'homemaker',
  'other',
  'unspecified',
]);
export type OccupationType = z.infer<typeof OccupationType>;

export const MAX_HOUSEHOLDS = 10;
export const MAX_MEMBERS = 20;
export const MAX_ACTIVITIES = 12;
export const CONSENT_VERSION = 1;

export const Activity = z.strictObject({
  kind: ActivityKind,
  days: DayPattern,
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Enter a local time in HH:MM format.'),
  durationMinutes: z.number().int().min(5).max(1440),
  flexibility: Flexibility,
});
export type Activity = z.infer<typeof Activity>;

const dayIndices = { weekdays: [0, 1, 2, 3, 4], weekends: [5, 6], daily: [0, 1, 2, 3, 4, 5, 6] };
export function minuteOfDay(start: string) {
  return Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5));
}

export const Member = z
  .strictObject({
    ageGroup: AgeGroup,
    sensitivity: Sensitivity,
    /** Work environment category used to weight outdoor-exposure guidance. */
    occupation: OccupationType.default('unspecified'),
    commuteMode: CommuteMode,
    distanceKm: z.number().min(0).max(500).nullable(),
    activities: z.array(Activity).max(MAX_ACTIVITIES),
  })
  .superRefine((member, ctx) => {
    if (
      member.commuteMode === 'none'
        ? member.distanceKm !== null
        : member.distanceKm === null || member.distanceKm <= 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['distanceKm'],
        message: 'Enter a positive one-way distance for a commute, or select no commute.',
      });
    }
    const week = 7 * 1440;
    const intervals = member.activities.flatMap((activity, index) =>
      activity.flexibility === 'fixed'
        ? dayIndices[activity.days].flatMap((day) => {
            const start = day * 1440 + minuteOfDay(activity.start);
            const end = start + activity.durationMinutes;
            return end > week
              ? [
                  { start, end: week, index },
                  { start: 0, end: end - week, index },
                ]
              : [{ start, end, index }];
          })
        : [],
    );
    intervals.sort((a, b) => a.start - b.start);
    if (intervals.some((entry, i) => i > 0 && entry.start < (intervals[i - 1]?.end ?? 0))) {
      ctx.addIssue({
        code: 'custom',
        path: ['activities'],
        message:
          'Fixed activities for this member overlap. Adjust their time, duration, or flexibility.',
      });
    }
  });
export type Member = z.infer<typeof Member>;

export const HouseholdBasics = z.strictObject({
  city: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[\p{L}\p{M} .’'-]+$/u, 'Enter only a city name, without an address or postcode.'),
  language: Language,
});
export const Home = z.strictObject({
  ventilation: Ventilation,
  purifier: Purifier,
  smokeSources: z
    .array(SmokeSource)
    .max(SmokeSource.options.length)
    .refine(
      (items) => new Set(items).size === items.length,
      'Each smoke source can be selected once.',
    ),
});
export const Household = HouseholdBasics.extend({
  id: z.uuid(),
  home: Home,
  members: z.array(Member).min(1).max(MAX_MEMBERS),
});
export type Home = z.infer<typeof Home>;
export type Household = z.infer<typeof Household>;
export const PrivacySettings = z.strictObject({
  cloudConsent: z
    .strictObject({
      version: z.literal(CONSENT_VERSION),
      grantedAt: z.iso.datetime(),
    })
    .nullable(),
});
export type PrivacySettings = z.infer<typeof PrivacySettings>;
export const HouseholdStore = z.strictObject({
  version: z.literal(1),
  revision: z.uuid().nullable(),
  profiles: z
    .array(Household)
    .max(MAX_HOUSEHOLDS)
    .refine(
      (rows) => new Set(rows.map((row) => row.id)).size === rows.length,
      'Duplicate household ID.',
    ),
  privacy: PrivacySettings,
});
export type HouseholdStore = z.infer<typeof HouseholdStore>;

// This projection supports on-device inspection. Cloud callers must use the consent gate below.
export function previewCloudHousehold(profile: unknown) {
  const household = Household.safeParse(profile);
  if (!household.success) return null;
  const { language, home, members } = household.data;
  return {
    language,
    home,
    members: members.map((member) => ({
      ageGroup: member.ageGroup,
      sensitivity: member.sensitivity,
      occupation: member.occupation,
      commuteMode: member.commuteMode,
      distanceBand:
        member.distanceKm === null
          ? null
          : member.distanceKm <= 5
            ? 'up_to_5_km'
            : member.distanceKm <= 20
              ? '5_to_20_km'
              : 'over_20_km',
      activities: member.activities.map((activity) => ({
        kind: activity.kind,
        days: activity.days,
        flexibility: activity.flexibility,
        timeBand: ['overnight', 'morning', 'afternoon', 'evening'][
          Math.floor(minuteOfDay(activity.start) / 360)
        ],
        durationBand:
          activity.durationMinutes <= 30
            ? 'up_to_30_min'
            : activity.durationMinutes <= 90
              ? '30_to_90_min'
              : 'over_90_min',
      })),
    })),
  };
}

// A future caller must obtain separate confirmation for each request and read the latest privacy state.
export function prepareCloudHousehold(
  profile: unknown,
  settings: unknown,
  confirmedThisRequest: boolean,
) {
  if (confirmedThisRequest !== true) return null;
  const privacy = PrivacySettings.safeParse(settings);
  return privacy.success && privacy.data.cloudConsent ? previewCloudHousehold(profile) : null;
}
