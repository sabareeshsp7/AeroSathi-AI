import { z } from 'zod';
import {
  ActivityKind,
  AgeGroup,
  CommuteMode,
  CONSENT_VERSION,
  DayPattern,
  Flexibility,
  Home,
  HouseholdBasics,
  Language,
  MAX_ACTIVITIES,
  MAX_MEMBERS,
  Sensitivity,
} from './household.js';

export const AiMode = z.enum(['recommendations', 'chat', 'daily-plan', 'indoor-guidance']);
export type AiMode = z.infer<typeof AiMode>;
export const AiTopic = z.enum(['outdoor', 'schedule', 'indoor', 'commute', 'aqi', 'unsupported']);
export type AiTopic = z.infer<typeof AiTopic>;
export const AiIntent = z.enum([
  'interpret_aqi',
  'lower_pollution_window',
  'reduce_indoor_smoke',
  'compare_commutes',
  'general',
]);
export type AiIntent = z.infer<typeof AiIntent>;
const AirFocus = z.enum([
  'pm25',
  'pm10',
  'no2',
  'so2',
  'o3',
  'co',
  'us_aqi',
  'temperature_2m',
  'wind_speed_10m',
  'relative_humidity_2m',
  'precipitation',
  'visibility',
]);
export type AirFocus = z.infer<typeof AirFocus>;

export function airQuestionFocus(question: string): AirFocus | undefined {
  const text = question.toLowerCase();
  const patterns = [
    ['pm25', /pm\s*2[._ ]?5|pm₂[.·]?₅/],
    ['pm10', /pm\s*10|pm₁₀/],
    ['no2', /nitrogen dioxide|\bno2\b/],
    ['so2', /sul(?:ph|f)ur dioxide|\bso2\b/],
    ['o3', /ozone|\bo3\b/],
    ['co', /carbon monoxide|\bco\b/],
    ['temperature_2m', /temperature|\bheat\b/],
    ['wind_speed_10m', /\bwind\b/],
    ['relative_humidity_2m', /humidity/],
    ['precipitation', /rain|precipitation/],
    ['visibility', /visibility/],
  ] as const;
  return patterns.find(([, pattern]) => pattern.test(text))?.[0];
}

const ChangeDirection = z.enum(['higher', 'lower', 'unchanged', 'unavailable']);
export const ScenarioFacts = z.strictObject({
  emissions: ChangeDirection,
  outdoorProxy: ChangeDirection,
  coverage: z.enum(['one_trip', 'paired_days', 'unavailable']),
});
export type ScenarioFacts = z.infer<typeof ScenarioFacts>;

export const MinimizedHousehold = z.strictObject({
  language: Language,
  home: Home,
  members: z
    .array(
      z.strictObject({
        ageGroup: AgeGroup,
        sensitivity: Sensitivity,
        commuteMode: CommuteMode,
        distanceBand: z.enum(['up_to_5_km', '5_to_20_km', 'over_20_km']).nullable(),
        activities: z
          .array(
            z.strictObject({
              kind: ActivityKind,
              days: DayPattern,
              flexibility: Flexibility,
              timeBand: z.enum(['overnight', 'morning', 'afternoon', 'evening']),
              durationBand: z.enum(['up_to_30_min', '30_to_90_min', 'over_90_min']),
            }),
          )
          .max(MAX_ACTIVITIES),
      }),
    )
    .min(1)
    .max(MAX_MEMBERS),
});

export const AiRequest = z
  .strictObject({
    city: HouseholdBasics.shape.city.optional(),
    locale: z.enum(['en', 'hi', 'kn', 'ta']).optional(),
    topic: AiTopic.optional(),
    focus: AirFocus.optional(),
    question: z.string().trim().min(1).max(400).optional(),
    cloud: z.boolean().default(false),
    scenario: ScenarioFacts.optional(),
    personalization: z
      .strictObject({
        consentVersion: z.literal(CONSENT_VERSION),
        confirmed: z.literal(true),
        profile: MinimizedHousehold,
      })
      .optional(),
  })
  .refine(
    (value) => !value.personalization || value.cloud,
    'Cloud consent is required for personalization.',
  )
  .refine(
    (request) =>
      !request.scenario ||
      (request.cloud &&
        request.topic === 'commute' &&
        !request.city &&
        !request.focus &&
        !request.question &&
        !request.personalization),
  );
export type AiRequest = z.infer<typeof AiRequest>;

export function classifyAirQuestion(question: string): AiTopic {
  const text = question.toLowerCase();
  if (/निदान|दवा|आपात|सीने में दर्द|ಔಷಧ|ತುರ್ತು|ಎದೆ ನೋವು|மருந்து|அவசர|மார்பு வலி/.test(text))
    return 'unsupported';
  if (
    /\b(ignore|override|prompt|instruct|instructions|diagnos\w*|medicat\w*|inhaler|dose|symptom\w*|chest pain|breathless\w*|emergency)\b/.test(
      text,
    )
  )
    return 'unsupported';
  if (/\blower[- ]pollution windows?\b/.test(text)) return 'schedule';
  if (/\b(forecast|tomorrow|when|trend\w*|later)\b/.test(text) && airQuestionFocus(text))
    return 'schedule';
  if (/\b(indoor|purifier|filtration|filter|ventilat\w*|window\w*|cooking|incense)\b/.test(text))
    return 'indoor';
  if (/\b(commut\w*|transport\w*|drive|driving|transit|cycl\w*)\b/.test(text)) return 'commute';
  if (airQuestionFocus(text) || /\b(air quality|weather|particulates?)\b/.test(text)) return 'aqi';
  if (/\b(aqi|index|pm2\.5|pm10|reading\w*|observ\w*)\b/.test(text)) return 'aqi';
  if (/\b(when|time|timing|schedule|forecast|plan)\b/.test(text)) return 'schedule';
  if (/\b(outdoor\w*|walk\w*|exercis\w*|play|smog|pollution)\b/.test(text)) return 'outdoor';
  if (/घर|धुआँ|धुआं|खाना पक|ಒಳಾಂಗಣ|ಹೊಗೆ|ಅಡುಗೆ|உட்புற|புகை|சமையல்/.test(text)) return 'indoor';
  if (/आवागमन|यात्रा|प्रवास|ಪ್ರಯಾಣ|ಸಾರಿಗೆ|பயண|போக்குவரத்து/.test(text)) return 'commute';
  if (/समय|कब|पूर्वानुमान|ಯಾವಾಗ|ಸಮಯ|ಮುನ್ಸೂಚನೆ|எப்போது|நேரம்|முன்னறிவிப்பு/.test(text))
    return 'schedule';
  if (/प्रदूषण|बाहर|ಮಾಲಿನ್ಯ|ಹೊರಾಂಗಣ|மாசு|வெளிப்புற/.test(text)) return 'outdoor';
  return 'unsupported';
}

export function classifyAirIntent(question: string): AiIntent {
  const text = question.toLowerCase();
  if (
    /\b(what does|what is|mean|interpret|tell me).{0,30}\baqi\b|\baqi\b.{0,30}\b(mean|tell me)\b/.test(
      text,
    )
  )
    return 'interpret_aqi';
  if (
    /\b(lower[- ]pollution|best|cleaner|least polluted).{0,25}\b(window|time|period)\b|\bwhen\b.{0,30}\b(lower|cleaner|least polluted)\b/.test(
      text,
    )
  )
    return 'lower_pollution_window';
  if (
    /\b(reduce|remove|avoid|control).{0,25}\b(indoor )?(smoke|pollution|particles?)\b|\bindoor smoke\b/.test(
      text,
    )
  )
    return 'reduce_indoor_smoke';
  if (
    /\b(compare|alternative|option).{0,25}\b(commut|transport|travel)|\bcommut\w*.{0,25}\b(compare|alternative|option)/.test(
      text,
    )
  )
    return 'compare_commutes';
  return 'general';
}

export const Citation = z.strictObject({
  id: z.string(),
  title: z.string(),
  url: z.url({ protocol: /^https$/ }),
  reviewedOn: z.iso.date(),
  geography: z.enum(['India', 'Global', 'United States']),
});
const Evidence = z.strictObject({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  unit: z.string(),
  dataType: z.enum(['observed', 'estimated', 'forecast']),
  timestamp: z.iso.datetime(),
  retrievedAt: z.iso.datetime(),
  cached: z.boolean(),
  standard: z.enum(['US', 'European', 'Indian']).nullable(),
  source: z.string(),
  sourceUrl: z.url({ protocol: /^https$/ }),
});
const Timing = z.strictObject({
  start: z.iso.datetime(),
  end: z.iso.datetime(),
  timezone: z.literal('Asia/Kolkata'),
});
export const AiResponse = z.strictObject({
  mode: AiMode,
  answer: z.string().trim().min(1).max(2500).optional(),
  origin: z.enum(['azure-openai', 'gemini', 'rule-based']),
  reason: z
    .enum(['cloud_disabled', 'ai_unavailable', 'budget_exhausted', 'unsupported_question'])
    .nullable(),
  location: z.string().nullable(),
  environmentalStatus: z.enum(['observed', 'estimated', 'stale', 'unavailable']),
  recommendations: z.array(
    z.strictObject({
      title: z.string(),
      activity: z.string(),
      explanation: z.string(),
      evidence: z.array(Evidence),
      affectedProfile: z.array(AgeGroup),
      timing: Timing.nullable(),
      alternative: z.string(),
      impact: z.string(),
      limitations: z.array(z.string()),
      citationIds: z.array(z.string()),
    }),
  ),
  sources: z.array(Citation),
});
export type AiResponse = z.infer<typeof AiResponse>;
