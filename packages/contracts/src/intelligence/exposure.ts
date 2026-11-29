import { massConcentration } from './units.js';

export function outdoorExposureProxy(
  concentration: number | null,
  unit: string | null,
  durationMinutes: number,
) {
  const value = massConcentration(concentration, unit);
  if (value === null || !Number.isFinite(durationMinutes) || durationMinutes < 0) return null;
  const product = value * (durationMinutes / 60);
  return Number.isFinite(product)
    ? { value: product, unit: 'µg·h/m³', label: 'Outdoor concentration–time proxy' }
    : null;
}
