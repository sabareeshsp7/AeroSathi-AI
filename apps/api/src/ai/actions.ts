import type { AiTopic } from '../../../../packages/contracts/src/ai.js';

export const actions = {
  interpret_aqi: {
    title: 'Understand what the local AQI means',
    activity:
      'Use the displayed AQI category, index standard, source, observation time and dominant pollutant togetherâ€”not the number alone.',
    explanation:
      'AQI summarizes short-term outdoor air pollution into a category for a particular index standard. A higher value means worse air quality on that same scale, but Indian, US and European AQI values are not interchangeable.',
    alternative:
      'If no recent local observation is available, treat a regional model estimate as separate, estimated context and check the local authority bulletin.',
    impact:
      'Correctly reading the scale and freshness supports better timing and activity decisions; it does not measure personal exposure or indoor air.',
    limitations: [
      'AQI is an outdoor area-level indicator, not a diagnosis or a personal dose measurement.',
      'Compare values only when their index standard and calculation method match.',
    ],
    citationIds: ['cpcb-national-aqi', 'india-ncdc-air-advisory'],
  },
  separate_tradeoffs: {
    title: 'Weigh emissions and exposure separately',
    activity:
      'Compare the emissions estimate, the outdoor exposure proxy, and how practical each option is before choosing.',
    explanation:
      'Carbon emissions and time spent in outdoor pollution measure different effects. One can improve while the other gets worse.',
    alternative:
      'If a lower-emission option adds substantial time outdoors, consider changing the time, shortening the outdoor portion, or keeping your original plan when needed.',
    impact:
      'Use the separate changes in the scenario chart. The direction and magnitude depend on the scenario assumptions.',
    limitations: [
      'Regional forecasts do not resolve roadside pollution.',
      'The outdoor proxy does not account for breathing rate or cabin exposure.',
    ],
    citationIds: ['who-personal-interventions'],
  },
  check_readings: {
    title: 'Check local readings',
    activity: 'Review the latest station data and its timestamp before an outdoor activity.',
    explanation:
      'Air quality can change with location and time. The source, age and index standard affect how a reading should be interpreted.',
    alternative:
      'If local observations are unavailable, check the local authority bulletin and review any regional estimate separately.',
    impact:
      'Checking conditions can help you choose a time or place with relatively lower exposure.',
    limitations: ['A station or regional model does not measure personal exposure.'],
    citationIds: ['cpcb-national-aqi', 'india-ncdc-air-advisory'],
  },
  shift_activity: {
    title: 'Compare times for flexible activities',
    activity:
      'If the forecast shows a relatively lower period, consider moving a flexible outdoor activity to that period.',
    explanation: 'Pollutants vary over the day, so changing timing can change outdoor exposure.',
    alternative:
      'If timing is fixed or the outlook is uncertain, consider changing the activity or doing it indoors when indoor conditions are suitable.',
    impact: 'This may lower outdoor concentration–time exposure. The amount is unknown.',
    limitations: [
      'A relatively lower forecast does not establish safe outdoor conditions.',
      'Keep fixed commitments and check updated conditions before leaving.',
    ],
    citationIds: ['who-personal-interventions', 'india-ncdc-air-advisory'],
  },
  reduce_sources: {
    title: 'Reduce indoor smoke sources',
    activity:
      'Avoid unnecessary indoor smoke from tobacco, incense and other burning, and use suitable cooking exhaust where available.',
    explanation: 'Reducing emissions at the source can reduce pollutants released into the room.',
    alternative:
      'If you cannot remove the source, use a suitable exhaust system and review ventilation when outdoor conditions allow.',
    impact:
      'Source control can reduce indoor pollutant emissions. Indoor concentrations are unknown.',
    limitations: [
      'Outdoor data cannot establish indoor air quality.',
      'Follow equipment and building safety instructions.',
    ],
    citationIds: ['epa-indoor-air', 'india-ncdc-air-advisory'],
  },
  filter_particles: {
    title: 'Check your particle filtration options',
    activity:
      'If a suitable purifier is available, follow its instructions for use and filter maintenance.',
    explanation: 'Particle filtration can supplement source control and suitable ventilation.',
    alternative: 'If a purifier is unavailable, start by reducing avoidable indoor smoke sources.',
    impact:
      'Suitable filtration may reduce airborne particles. The amount depends on the equipment and room.',
    limitations: [
      'Filtration does not remove every pollutant.',
      'Indoor concentrations are unknown.',
    ],
    citationIds: ['epa-home-filtration', 'who-personal-interventions'],
  },
  prepare_cleaner_room: {
    title: 'Prepare a cleaner indoor room',
    activity:
      'During heavy outdoor smoke, choose a room where occupants can stay comfortably and use suitable particle filtration if available.',
    explanation:
      'Reducing indoor emissions and filtering airborne particles can reduce exposure during smoke episodes.',
    alternative:
      'Reduce avoidable indoor smoke and check local guidance for cleaner indoor spaces if your room becomes too hot or smoky.',
    impact: 'Particle concentrations may fall. The amount is unknown.',
    limitations: [
      'Avoid unsafe heat and keep required ventilation working.',
      'Outdoor conditions do not measure indoor pollution.',
    ],
    citationIds: ['epa-cleaner-room', 'epa-home-filtration'],
  },
  compare_commute: {
    title: 'Compare commute options',
    activity:
      'Consider whether a shared or public transport option can replace a solo motor-vehicle trip without making the commute impractical.',
    explanation:
      'Mode and timing choices can affect trip emissions and time spent in outdoor pollution.',
    alternative: 'Keep your usual mode when needed and check local conditions before departure.',
    impact: 'Replacing a solo vehicle trip may reduce trip emissions. Personal exposure can vary.',
    limitations: [
      'Route exposure and emissions have not been measured.',
      'Walking or cycling can involve more time or exertion outdoors.',
    ],
    citationIds: ['who-personal-interventions'],
  },
} as const;

export type ActionId = keyof typeof actions;
export const candidates: Record<AiTopic, readonly ActionId[]> = {
  outdoor: ['check_readings', 'shift_activity'],
  schedule: ['shift_activity', 'check_readings', 'compare_commute'],
  indoor: ['reduce_sources', 'filter_particles', 'prepare_cleaner_room'],
  commute: ['compare_commute', 'check_readings', 'shift_activity'],
  aqi: ['check_readings', 'interpret_aqi'],
  unsupported: [],
};

export const intentCandidates = {
  interpret_aqi: ['interpret_aqi', 'check_readings'],
  lower_pollution_window: ['shift_activity', 'check_readings'],
  reduce_indoor_smoke: ['reduce_sources', 'filter_particles', 'prepare_cleaner_room'],
  compare_commutes: ['compare_commute', 'check_readings', 'shift_activity'],
  general: null,
} as const;
