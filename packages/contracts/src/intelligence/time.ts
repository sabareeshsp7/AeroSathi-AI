import { utcMillis } from './coverage.js';

export const INDIA_TIME_ZONE = 'Asia/Kolkata';
export function formatIndianTime(timestamp: string) {
  const ms = utcMillis(timestamp);
  if (!Number.isFinite(ms)) return null;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
  }).format(ms);
}
