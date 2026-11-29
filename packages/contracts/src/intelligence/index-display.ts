export function displayUsAqi(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 500) return null;
  const category =
    value <= 50
      ? 'Good'
      : value <= 100
        ? 'Moderate'
        : value <= 150
          ? 'Unhealthy for Sensitive Groups'
          : value <= 200
            ? 'Unhealthy'
            : value <= 300
              ? 'Very Unhealthy'
              : 'Hazardous';
  return { standard: 'US EPA' as const, value, category };
}

const european = ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor', 'Extremely poor'] as const;
export function displayEuropeanAqi(category: string) {
  const matched = european.find((label) => label.toLowerCase() === category.trim().toLowerCase());
  return matched ? { standard: 'European EEA' as const, category: matched } : null;
}
