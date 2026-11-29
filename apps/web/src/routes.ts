export const groups = [
  {
    name: 'Explore',
    pages: [
      ['Dashboard', 'dashboard', 'Local station observations are pending.'],
      [
        'Air Quality Explorer',
        'air-quality',
        'Pollutant and monitoring station feeds are pending.',
      ],
      ['Forecast', 'forecast', 'The air quality forecast feed is pending.'],
      ['Pollution Map', 'pollution-map', 'Station locations and map layers are pending.'],
      [
        'Smog Intelligence',
        'smog-intelligence',
        'Regional dispersion, weather and satellite context.',
      ],
    ],
  },
  {
    name: 'Plan',
    pages: [
      [
        'My Family',
        'my-family',
        'Create a local household profile and review personalized planning suggestions.',
      ],
      ['AI Routine Planner', 'routine-planner', 'Personalized recommendations are pending.'],
      ['Indoor Air', 'indoor-air', 'Indoor air guidance and sensor inputs are pending.'],
      ['Smart Commute', 'smart-commute', 'Route comparisons and emissions estimates are pending.'],
      ['What-If Simulator', 'what-if', 'Exposure and emissions calculations are pending.'],
      ['My Impact', 'my-impact', 'Action and impact tracking are pending.'],
    ],
  },
  {
    name: 'Connect',
    pages: [
      ['AI Assistant', 'assistant', 'The conversational AI integration is pending.'],
      ['Community', 'community', 'Community features are pending.'],
      ['Alerts', 'alerts', 'Pollution alert delivery and subscriptions are pending.'],
      ['Settings', 'settings', 'Additional preferences and account settings are pending.'],
      ['Data Sources', 'data-sources', 'Environmental feeds are pending.'],
    ],
  },
] as const;

export const pages = groups.flatMap(({ pages }) => [...pages]);
