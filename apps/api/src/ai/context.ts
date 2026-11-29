import { Sample, type Sample as Reading } from '../../../../packages/contracts/src/environment.js';
import {
  forecastTrend,
  lowerPollutionWindows,
  massConcentration,
} from '../../../../packages/contracts/src/intelligence/index.js';
import type { AiRequest, AiResponse } from '../../../../packages/contracts/src/ai.js';
import type { environment } from '../environment/service.js';
import { dryForecast, forecastCells } from '../../../../packages/contracts/src/planning.js';

type Feed = Pick<
  ReturnType<typeof environment>,
  'search' | 'current' | 'airForecast' | 'weatherForecast'
> &
  Partial<Pick<ReturnType<typeof environment>, 'airCurrent' | 'weatherCurrent'>>;
type Evidence = AiResponse['recommendations'][number]['evidence'][number];
const pollutants = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'nh3', 'pb', 'us_aqi'];

function checked(input: unknown[], keys = pollutants) {
  return input.flatMap((row) => {
    const result = Sample.safeParse(row);
    return result.success &&
      !result.data.missing &&
      result.data.value !== null &&
      keys.includes(result.data.parameter)
      ? [result.data]
      : [];
  });
}

function evidence(row: Reading, id: string): Evidence[] {
  if (!row.unit || row.value === null || !row.sourceUrl.startsWith('https://')) return [];
  return [
    {
      id,
      label: row.parameter,
      unit: row.unit,
      value: row.value,
      dataType: row.dataType,
      timestamp: row.timestamp,
      retrievedAt: row.retrievedAt,
      cached: row.cacheStatus === 'cached',
      standard: row.aqiStandard,
      source: row.attribution,
      sourceUrl: row.sourceUrl,
    },
  ];
}

export async function loadContext(
  feed: Feed,
  city: AiRequest['city'],
  time: Date,
  focus?: AiRequest['focus'],
) {
  const empty = {
    location: city ?? null,
    status: 'unavailable' as AiResponse['environmentalStatus'],
    facts: [] as Evidence[],
    windows: [] as ReturnType<typeof lowerPollutionWindows>,
    trend: 'insufficient' as ReturnType<typeof forecastTrend>['direction'],
  };
  if (!city) return empty;
  try {
    const location = (await feed.search(city)).find(
      (item) => item.country_code === 'IN' && item.name.toLowerCase() === city.toLowerCase(),
    );
    if (!location) return empty;
    const point = { latitude: location.latitude, longitude: location.longitude };
    const [current, forecast, weather, conditions] = await Promise.allSettled([
      feed.current(point, location.name),
      feed.airForecast(point),
      feed.weatherForecast(point),
      focus && !pollutants.includes(focus) ? feed.weatherCurrent?.(point) : undefined,
    ]);
    const observed =
      current.status === 'fulfilled' ? checked(current.value.data).filter((row) => row.unit) : [];
    const hasFocus = observed.some((row) => row.parameter === focus);
    const regional =
      current.status === 'fulfilled' && current.value.mode === 'estimated'
        ? []
        : observed.length < 3 || (focus && pollutants.includes(focus) && !hasFocus)
          ? checked((await feed.airCurrent?.(point).catch(() => [])) ?? [])
          : [];
    const currentWeather =
      focus && conditions.status === 'fulfilled' ? checked(conditions.value ?? [], [focus]) : [];
    const available = [...observed, ...regional, ...currentWeather].filter((row) => row.unit);
    if (focus)
      available.sort((a, b) => Number(b.parameter === focus) - Number(a.parameter === focus));
    const upcoming =
      forecast.status === 'fulfilled'
        ? pollutants
            .flatMap((parameter) => [
              ...forecastCells(checked(forecast.value), parameter, time.getTime()).values(),
            ])
            .filter((row) => Date.parse(row.timestamp) >= time.getTime())
        : [];
    const rain = forecastCells(
      weather.status === 'fulfilled' ? weather.value : [],
      'precipitation',
      time.getTime(),
    );
    const windows = lowerPollutionWindows(upcoming, time.toISOString())
      .filter((window) => dryForecast(rain, Date.parse(window.start), Date.parse(window.end)))
      .sort((a, b) => a.start.localeCompare(b.start));
    const trend = forecastTrend(
      upcoming
        .filter((row) => row.parameter === 'pm25')
        .slice(0, 12)
        .map((row) => ({
          timestamp: row.timestamp,
          value: massConcentration(row.value, row.unit),
        })),
    ).direction;
    const forecastFacts = windows.flatMap((window) =>
      upcoming
        .filter(
          (row) =>
            row.timestamp >= window.start &&
            row.timestamp < window.end &&
            window.parameters.includes(row.parameter),
        )
        .slice(0, 4),
    );
    return {
      location: city,
      status:
        current.status === 'fulfilled'
          ? current.value.mode
          : regional.length > 0
            ? 'estimated'
            : 'unavailable',
      facts: [...available.slice(0, 8), ...forecastFacts].flatMap((row, index) =>
        evidence(row, 'f' + index),
      ),
      windows,
      trend,
    };
  } catch {
    return empty;
  }
}
export type Context = Awaited<ReturnType<typeof loadContext>>;
