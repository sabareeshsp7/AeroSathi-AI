export function massConcentration(
  value: number | null,
  unit: string | null,
  target: 'ug/m3' | 'mg/m3' = 'ug/m3',
) {
  if (value === null || !Number.isFinite(value) || value < 0 || !unit) return null;
  const normalized = unit
    .toLowerCase()
    .replace(/[µμ]/g, 'u')
    .replace(/³/g, '3')
    .replace(/[\s^]/g, '');
  const factor = new Map([
    ['ug/m3', 1],
    ['mg/m3', 1000],
    ['ng/m3', 0.001],
  ]).get(normalized);
  if (factor === undefined) return null;
  const result = value * (factor / (target === 'mg/m3' ? 1000 : 1));
  return Number.isFinite(result) ? result : null;
}
