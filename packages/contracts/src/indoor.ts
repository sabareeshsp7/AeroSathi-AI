import { z } from 'zod';
import { Home } from './household.js';

export const indoorSources = {
  sourceControl: {
    title: 'EPA · Improving Indoor Air Quality',
    url: 'https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality',
  },
  filtration: {
    title: 'EPA · Guide to Air Cleaners in the Home',
    url: 'https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home',
  },
  placement: {
    title: 'EPA · Indoor Air Filtration',
    url: 'https://www.epa.gov/wildfires/indoor-air-filtration',
  },
  cleanRoom: {
    title: 'EPA · How to Create a Cleaner Air Room at Home',
    url: 'https://www.epa.gov/wildfires/how-create-cleaner-air-room-home',
  },
} as const;

export const IndoorProfile = Home.extend({
  cooking: z.enum(['none', 'occasionally', 'daily']),
  exhaust: z.enum(['ducted', 'recirculating', 'none', 'unknown']),
  occupancy: z.number().int().min(1).max(50),
  severeAdvisory: z.boolean(),
  outdoor: z.enum(['unavailable', 'elevated_model', 'regional_context']),
});
export type IndoorProfile = z.infer<typeof IndoorProfile>;
type Guidance = { title: string; text: string; source: keyof typeof indoorSources };

export function indoorGuidance(input: unknown): Guidance[] {
  const result = IndoorProfile.safeParse(input);
  if (!result.success) return [];
  const home = result.data;
  const ventilationNote =
    home.ventilation === 'mechanical'
      ? ' Follow the system instructions and keep required mechanical ventilation operating.'
      : home.ventilation === 'limited'
        ? ' With limited ventilation, prioritize control of indoor sources.'
        : '';
  return [
    {
      title: 'Start with indoor sources',
      text: home.smokeSources.length
        ? 'Prioritize reducing the smoke sources you selected. Skip avoidable burning and aerosol sprays.'
        : 'Avoid smoking, incense, candles and unnecessary aerosol sprays indoors. Check for smoke sources before buying equipment.',
      source: 'sourceControl',
    },
    ...(home.cooking !== 'none'
      ? [
          {
            title: 'Use cooking exhaust',
            text:
              home.exhaust === 'ducted'
                ? 'Use a kitchen hood that vents outdoors while cooking, following the manufacturer’s instructions.'
                : 'A recirculating hood does not vent outside. If suitable outdoor exhaust is unavailable, start by reducing smoke-producing cooking and check whether safe ventilation is available.',
            source: 'sourceControl' as const,
          },
        ]
      : []),
    {
      title: 'Check outdoor conditions before airing rooms',
      text:
        (home.severeAdvisory || home.outdoor === 'elevated_model'
          ? 'Avoid adding outdoor smoke during a pollution episode. Recheck official local guidance, indoor heat, and required ventilation before changing window use.'
          : 'Ventilate when official local guidance and conditions permit. Regional data and missing readings cannot establish that opening windows is suitable. Keep required ventilation operating.') +
        ventilationNote,
      source: 'sourceControl',
    },
    {
      title:
        home.purifier === 'available'
          ? 'Place and maintain the purifier'
          : 'Compare mechanical filtration options',
      text:
        home.purifier === 'available'
          ? 'Use it where people spend time. Keep the intake and outlet clear, and clean or replace filters as instructed.'
          : 'If adding filtration is practical, compare particle CADR at the speed you can use and check filter costs. Avoid devices that intentionally produce ozone.',
      source: home.purifier === 'available' ? 'placement' : 'filtration',
    },
    {
      title: 'Prepare a cleaner room for severe pollution',
      text: 'During heavy outdoor smoke, choose a room where occupants can stay comfortably and safely. Avoid smoke-generating activities there and use suitable filtration if available. Do not trade smoke reduction for unsafe heat or disable required ventilation.',
      source: 'cleanRoom',
    },
    {
      title: 'Start with low-cost changes',
      text: 'Reduce avoidable burning and sprays, use available cooking exhaust, and maintain existing filters before buying new equipment. Houseplants are not a substitute for source control, filtration or appropriate ventilation.',
      source: 'sourceControl',
    },
  ];
}

export const RoomSizing = z.strictObject({
  areaM2: z.number().min(0.1).max(1000),
  ceilingM: z.number().min(0.1).max(20),
  targetAch: z.number().min(0.1).max(20),
});
export function purifierSizing(input: unknown) {
  const result = RoomSizing.safeParse(input);
  if (!result.success) return null;
  const { areaM2, ceilingM, targetAch } = result.data;
  const volumeM3 = areaM2 * ceilingM;
  const flowM3h = volumeM3 * targetAch;
  if (volumeM3 <= 0 || flowM3h <= 0) return null;
  return { volumeM3, flowM3h, flowCfm: flowM3h / 1.69901082 };
}
export const IndoorReading = z.strictObject({
  pm25: z.number().min(0).max(10_000),
  measuredAt: z.iso.datetime(),
});
export function indoorMeasurement(input: unknown, now: number) {
  const result = IndoorReading.safeParse(input);
  if (!result.success || !Number.isFinite(now) || Date.parse(result.data.measuredAt) > now)
    return null;
  return {
    ...result.data,
    dataType: 'user-reported indoor sensor reading' as const,
    stale: now - Date.parse(result.data.measuredAt) > 2 * 3_600_000,
  };
}
