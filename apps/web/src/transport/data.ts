import { usePlanningArea, usePlanningClock } from '../planning/data';

export function useTransportForecast(city: string) {
  const data = usePlanningArea(city, 'forecast', false);
  const now = Math.max(usePlanningClock(), data.air.dataUpdatedAt);
  return { ...data, now, rows: data.air.isError ? [] : (data.air.data?.data ?? []) };
}
export function numeric(input: string) {
  return input.trim() ? Number(input) : NaN;
}
export function istStart(date: string, time: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)
    ? Date.parse(date + 'T' + time + ':00+05:30')
    : NaN;
}
