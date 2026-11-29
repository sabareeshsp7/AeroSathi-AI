import { createHash } from 'node:crypto';
import { CommunityConsent } from '../../../../packages/contracts/src/impact.js';
import { indiaDay } from '../../../../packages/contracts/src/planning.js';

type Ledger = { day: string; count: number; reports: Set<string> };
export function communityLedger() {
  let current: Ledger | undefined;
  let closed: { count: number; reports: number } | undefined;
  function roll(now: number) {
    const day = indiaDay(now);
    if (current?.day !== day) {
      closed =
        current?.day === indiaDay(now - 86_400_000)
          ? { count: current.count, reports: current.reports.size }
          : undefined;
      current = { day, count: 0, reports: new Set() };
    }
    return current;
  }
  return {
    contribute(input: unknown, now = Date.now()) {
      const parsed = CommunityConsent.safeParse(input);
      if (!parsed.success) return { status: 400, jsonBody: { code: 'invalid_contribution' } };
      const ledger = roll(now);
      const key = createHash('sha256').update(parsed.data.nonce).digest('hex');
      if (ledger.reports.has(key)) return { status: 200, jsonBody: { accepted: true } };
      if (ledger.reports.size >= 2000)
        return { status: 429, jsonBody: { code: 'capacity_reached' } };
      ledger.reports.add(key);
      ledger.count += parsed.data.count;
      return { status: 200, jsonBody: { accepted: true } };
    },
    snapshot(now = Date.now()) {
      roll(now);
      const day = indiaDay(now - 86_400_000);
      if (!closed || closed.reports < 5)
        return { day, state: 'suppressed', reportFloor: null, actionFloor: null };
      return {
        day,
        state: 'available',
        reportFloor: Math.floor(closed.reports / 5) * 5,
        actionFloor: Math.floor(closed.count / 5) * 5,
      };
    },
  };
}
