import { forecastTrend, type TimedValue } from './forecast-trend.js';

export function smogPersistence(input: {
  windMps?: number;
  precipitationMmPerHour?: number;
  boundaryLayerM?: number;
  visibilityM?: number;
  pm25UgM3: readonly TimedValue[];
}) {
  const trend = forecastTrend(input.pm25UgM3).direction;
  const last = [...input.pm25UgM3].sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0]?.value;
  const inputs = [
    ['light wind', input.windMps, 2],
    ['little precipitation', input.precipitationMmPerHour, 0.1],
    ['shallow boundary layer', input.boundaryLayerM, 500],
    ['low visibility', input.visibilityM, 2000],
  ] as const;
  const available = inputs.filter(
    ([, value]) => value !== undefined && Number.isFinite(value) && value >= 0,
  );
  const signals = available
    .filter(([, value, limit]) => value !== undefined && value < limit)
    .map(([name]) => name);
  const sufficient = available.length >= 2 && trend !== 'insufficient' && last != null;
  const level = !sufficient
    ? 'insufficient'
    : last >= 60 && trend !== 'falling' && signals.length >= 2
      ? 'possible_persistence'
      : 'limited_evidence';
  return {
    level,
    signals,
    inputsAvailable: available.length,
    trend,
    dataType: 'estimated' as const,
    limitation:
      'Heuristic estimate. Weather and visibility signals cannot establish the cause of pollution.',
  };
}
