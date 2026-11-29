import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';

const windowMs = 10 * 60_000;
const limits = {
  ai: { visitor: 6, instance: 18 },
  routing: { visitor: 10, instance: 30 },
  fires: { visitor: 15, instance: 45 },
} as const;

export type PublicApiGroup = keyof typeof limits;

export function createPublicApiBudget(now = Date.now) {
  let expires = 0;
  const counts = new Map<string, number>();
  const salt = randomBytes(32);
  return (group: PublicApiGroup, headers: Headers) => {
    const time = now();
    if (time >= expires) {
      expires = time + windowMs;
      counts.clear();
    }
    // Vercel sets this header from the transport. Missing addresses share one bucket.
    const address = headers.get('x-vercel-forwarded-for') ?? '';
    const visitor = isIP(address)
      ? createHmac('sha256', salt).update(address).digest('hex')
      : 'unknown';
    const key = group + ':' + visitor;
    const current = counts.get(key) ?? 0;
    const total = counts.get(group) ?? 0;
    if (current >= limits[group].visitor || total >= limits[group].instance) {
      return Math.ceil((expires - time) / 1000);
    }
    counts.set(key, current + 1);
    counts.set(group, total + 1);
    return null;
  };
}
