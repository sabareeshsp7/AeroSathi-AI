import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CommunitySnapshot,
  impactProgress,
  indiaDay,
  type CompletedAction,
} from '@aerosathi/contracts';
import { environmentalQuery } from '../environment/api';
import { PanelState } from '../environment/panels';
import { usePlanningClock } from '../planning/data';
import { loadImpact } from './impactStorage';

const reportKey = 'aerosathi.communityDailyReport';
function tokenFor(day: string) {
  const saved = localStorage.getItem(reportKey);
  if (saved?.startsWith(day + ':')) return saved.slice(day.length + 1);
  const nonce = crypto.randomUUID();
  localStorage.setItem(reportKey, day + ':' + nonce);
  return nonce;
}

export function Community() {
  const [rows, setRows] = useState<CompletedAction[]>();
  const [readError, setReadError] = useState(false);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sentDay, setSentDay] = useState('');
  const now = usePlanningClock();
  const day = indiaDay(now);
  const pendingToken = useRef<{ day: string; nonce: string }>(null);
  const community = useQuery(
    environmentalQuery('community/impact', {}, CommunitySnapshot, true, 600_000),
  );
  const count = Math.min(30, impactProgress(rows ?? [], now).week.count);

  useEffect(() => {
    let active = true;
    void loadImpact()
      .then((value) => {
        if (active) setRows(value);
      })
      .catch(() => {
        if (active) setReadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function share() {
    if (!consent || !count || pending || sentDay === day) return;
    setPending(true);
    setMessage('');
    setError('');
    try {
      const freshNow = Date.now();
      const currentDay = indiaDay(freshNow);
      const currentCount = Math.min(30, impactProgress(await loadImpact(), freshNow).week.count);
      if (currentCount !== count || currentDay !== day) {
        setRows(await loadImpact());
        setConsent(false);
        setError('Your local count or reporting day changed. Review the new count before sharing.');
        return;
      }
      if (pendingToken.current?.day !== day) pendingToken.current = { day, nonce: tokenFor(day) };
      const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
      const response = await fetch(base + '/community/impact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ optIn: true, count, nonce: pendingToken.current.nonce }),
      });
      if (!response.ok) throw new Error('unavailable');
      setMessage(
        'Count submitted. Results are released with the next closed-day aggregate if enough reports arrive.',
      );
      setConsent(false);
      setSentDay(day);
    } catch {
      setError(
        'Your count could not be submitted. Check your connection and browser storage, then try again.',
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section className="panel">
        <h2>Community sustainable choices</h2>
        <p>
          These totals describe opt-in reports. They do not estimate unique people, citywide
          participation, or health outcomes.
        </p>
        <PanelState query={community} label="community aggregate" />
        {community.data &&
          (community.data.state === 'available' ? (
            <div className="reading-grid">
              <article className="reading-card">
                <h3>Closed reporting day</h3>
                <p>{community.data.day} IST</p>
              </article>
              <article className="reading-card">
                <h3>Opt-in reports</h3>
                <p>At least {community.data.reportFloor}</p>
              </article>
              <article className="reading-card">
                <h3>Reported choices</h3>
                <p>At least {community.data.actionFloor}</p>
              </article>
            </div>
          ) : (
            <p>
              No aggregate has been released for {community.data.day} IST. Small or missing batches
              are withheld.
            </p>
          ))}
        <p>
          Only the last closed day is shown. Counts are grouped in steps of five. This instance
          stores aggregates temporarily, so a restart can remove them.
        </p>
        <button
          type="button"
          className="button"
          disabled={community.isFetching}
          onClick={() => void community.refetch()}
        >
          Refresh aggregate
        </button>
      </section>
      <section className="panel">
        <h2>Share a count voluntarily</h2>
        <p>
          Only the capped count of confirmed choices from your past seven IST dates and a random
          daily retry token are sent. Dates, activities, health preferences, household details, and
          locations remain local.
        </p>
        <p>
          {readError
            ? 'Local activity data could not be read.'
            : rows
              ? `Your contribution would report ${count} confirmed choices.`
              : 'Reading local activity data…'}
        </p>
        {count === 0 && rows && (
          <p>
            <a href="/my-impact">Log a completed choice</a> to contribute a count.
          </p>
        )}
        <label className="consent-check">
          <input
            type="checkbox"
            checked={consent}
            disabled={!count || pending || sentDay === day}
            onChange={(event) => setConsent(event.target.checked)}
          />{' '}
          I agree to include this count in the community aggregate.
        </label>
        <button
          type="button"
          className="button primary"
          disabled={!count || !consent || pending || sentDay === day}
          onClick={() => void share()}
        >
          {pending ? 'Sharing…' : 'Share count'}
        </button>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        <p>Contributions are merged into an aggregate and cannot be individually withdrawn.</p>
      </section>
    </>
  );
}
