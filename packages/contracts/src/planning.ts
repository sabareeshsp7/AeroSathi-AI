import type { Sample } from './environment.js';
import { Activity, minuteOfDay, type Activity as Entry } from './household.js';
import { massConcentration } from './intelligence/units.js';

const hour = 3_600_000;
const minute = 60_000;
export function indiaDay(now: number) {
  return new Date(now + 330 * minute).toISOString().slice(0, 10);
}
export function activeOn(activity: Entry, date: string) {
  const day = new Date(date + 'T00:00:00Z').getUTCDay();
  return (
    activity.days === 'daily' ||
    (activity.days === 'weekdays' ? day > 0 && day < 6 : day === 0 || day === 6)
  );
}

export function forecastCells(rows: readonly Sample[], parameter: string, now: number) {
  const cells = new Map<number, Sample>();
  const conflicts = new Set<number>();
  const series = rows.filter((row) => row.dataType === 'forecast' && row.parameter === parameter);
  if (
    new Set(
      series.map((row) =>
        JSON.stringify([row.provider, row.originalSource, row.latitude, row.longitude]),
      ),
    ).size > 1
  )
    return cells;
  for (const row of series) {
    const start = Date.parse(row.timestamp);
    const age = now - Date.parse(row.retrievedAt);
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(age) ||
      age < -5 * minute ||
      age > 3 * hour ||
      row.freshness === 'stale' ||
      row.missing ||
      row.value === null ||
      row.value < 0
    )
      continue;
    const previous = cells.get(start);
    if (previous && (previous.value !== row.value || previous.unit !== row.unit))
      conflicts.add(start);
    cells.set(start, row);
  }
  for (const time of conflicts) cells.delete(time);
  return cells;
}

export function activityProxy(
  cells: ReadonlyMap<number, Sample>,
  start: number,
  duration: number,
  now: number,
  minimumMinutes = 5,
) {
  if (
    !Number.isFinite(start) ||
    start < now ||
    !Number.isInteger(duration) ||
    duration < minimumMinutes ||
    duration > 1440
  )
    return null;
  const end = start + duration * minute;
  let value = 0;
  const evidence: Sample[] = [];
  for (let cell = Math.floor(start / hour) * hour; cell < end; cell += hour) {
    const row = cells.get(cell);
    const concentration = row ? massConcentration(row.value, row.unit) : null;
    if (!row || concentration === null) return null;
    value += (concentration * (Math.min(end, cell + hour) - Math.max(start, cell))) / hour;
    evidence.push(row);
  }
  return Number.isFinite(value) ? { value, evidence, unit: 'µg·h/m³' } : null;
}

export function timeline(date: string, activities: readonly Entry[]) {
  const day = Date.parse(date + 'T00:00:00+05:30');
  if (!Number.isFinite(day)) return [];
  const previous = indiaDay(day - minute);
  return activities
    .flatMap((activity, index) => {
      const start = minuteOfDay(activity.start);
      const items = activeOn(activity, date) ? [{ activity, index, start, carry: false }] : [];
      return activeOn(activity, previous) && start + activity.durationMinutes > 1440
        ? [{ activity, index, start: start - 1440, carry: true }, ...items]
        : items;
    })
    .sort((a, b) => a.start - b.start);
}

export function dryForecast(cells: ReadonlyMap<number, Sample>, start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  for (let cell = Math.floor(start / hour) * hour; cell < end; cell += hour) {
    // Open-Meteo precipitation is the total for the preceding hour.
    const row = cells.get(cell + hour);
    if (row?.unit !== 'mm' || row.value !== 0) return false;
  }
  return true;
}

export function planDay(
  date: string,
  activities: readonly Entry[],
  pollution: readonly Sample[],
  weather: readonly Sample[],
  now: number,
) {
  const day = Date.parse(date + 'T00:00:00+05:30');
  const pm = forecastCells(pollution, 'pm25', now);
  const rain = forecastCells(weather, 'precipitation', now);
  const schedule = timeline(date, activities);
  const overlaps = (start: number, duration: number, index: number) =>
    schedule.some(
      (item) =>
        (item.index !== index || item.carry) &&
        start < item.start + item.activity.durationMinutes &&
        start + duration > item.start,
    );
  function compare(start: number, duration: number) {
    return activityProxy(pm, day + start * minute, duration, now);
  }
  function rainKnown(start: number, length: number) {
    const startTime = day + start * minute;
    return dryForecast(rain, startTime, startTime + length * minute);
  }
  function suggestions(activity: Entry, index: number) {
    if (
      !Activity.safeParse(activity).success ||
      activity.flexibility === 'fixed' ||
      activity.kind !== 'exercise'
    )
      return [];
    const originalStart = minuteOfDay(activity.start);
    const baseline = compare(originalStart, activity.durationMinutes);
    if (!baseline || baseline.value <= 0) return [];
    const blocks = [
      { label: 'Morning', from: 360, to: 720 },
      { label: 'Afternoon', from: 720, to: 1080 },
      { label: 'Evening', from: 1080, to: 1440 },
    ];
    return blocks.flatMap((block) => {
      const choices = [];
      for (let start = block.from; start + activity.durationMinutes <= block.to; start += 30) {
        if (
          overlaps(start, activity.durationMinutes, index) ||
          !rainKnown(start, activity.durationMinutes)
        )
          continue;
        const estimate = compare(start, activity.durationMinutes);
        if (estimate && estimate.value < baseline.value * 0.9)
          choices.push({ start, estimate, baseline, period: block.label });
      }
      return choices
        .sort((a, b) => a.estimate.value - b.estimate.value || a.start - b.start)
        .slice(0, 1);
    });
  }
  return {
    schedule,
    compare,
    suggestions,
    overlaps,
    hasPollution: pm.size > 0,
    hasWeather: rain.size > 0,
    rainKnown,
  };
}
