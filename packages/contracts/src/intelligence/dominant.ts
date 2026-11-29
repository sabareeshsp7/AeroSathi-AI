export function dominantPollutants(subIndices: Readonly<Record<string, number>>) {
  const valid = Object.entries(subIndices).filter(
    ([, value]) => Number.isFinite(value) && value >= 0,
  );
  const maximum = Math.max(...valid.map(([, value]) => value));
  return valid
    .filter(([, value]) => value === maximum)
    .map(([name]) => name)
    .sort();
}
