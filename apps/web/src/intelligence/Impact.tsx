import { useEffect, useState, type FormEvent } from 'react';
import {
  actionImpact,
  completedAction,
  impactId,
  impactProgress,
  indiaDay,
  type CompletedAction,
} from '@aerosathi/contracts';
import { LoadingSkeleton } from '../components';
import { usePlanningClock } from '../planning/data';
import { addImpact, clearImpact, loadImpact, removeImpact } from './impactStorage';

const kinds = {
  shared_trip: 'Shared or public transport trip',
  active_trip: 'Walking or cycling trip',
  shorter_outdoor: 'Shortened an outdoor activity',
  shifted_outdoor: 'Moved a flexible outdoor activity',
  other: 'Other sustainable choice',
};
const modes = {
  car: 'Petrol car',
  bus: 'Local bus',
  walk: 'Walk',
  cycle: 'Cycle',
  other_transit: 'Other transit',
};
const formatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
const metric = (value: number | null, unit: string) =>
  value === null ? 'Unavailable' : formatter.format(value) + ' ' + unit;

function ImpactForm({
  now,
  busy,
  save,
}: {
  now: number;
  busy: boolean;
  save: (entry: CompletedAction) => Promise<boolean>;
}) {
  const [transport, setTransport] = useState(false);
  const [exposure, setExposure] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const number = (name: string) => {
      const raw = data.get(name);
      return typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
    };
    const trip = (side: 'baseline' | 'actual') => ({
      mode: data.get(side + '-mode'),
      distanceKm: number(side + '-km'),
      durationMinutes: 0,
      occupancy: number(side + '-people'),
      outdoorMinutes: null,
      convenience: 'unspecified',
    });
    const proxy = (side: 'baseline' | 'actual') => ({
      pm25: number(side + '-pm'),
      minutes: number(side + '-minutes'),
    });
    const entry = completedAction(
      {
        date: data.get('date'),
        time: data.get('time'),
        kind: data.get('kind'),
        completed: data.get('confirmed') === 'on',
        transport: transport
          ? {
              baseline: trip('baseline'),
              actual: trip('actual'),
              useUkProxy: data.get('proxy-factor') === 'on',
            }
          : null,
        exposure: exposure ? { baseline: proxy('baseline'), actual: proxy('actual') } : null,
      },
      Math.max(now, Date.now()),
    );
    if (!entry) {
      setError(
        'Enter a completed date and time in IST, and check the assumptions and confirmation.',
      );
      return;
    }
    setError('');
    if (await save(entry)) {
      form.reset();
      setTransport(false);
      setExposure(false);
    }
  }
  return (
    <section className="panel">
      <h2>Log a completed action</h2>
      <p>
        Add an activity you already completed. Plans and What-If comparisons never enter this log
        automatically.
      </p>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={busy} className="scenario-form">
          <div className="household-grid">
            <label className="household-field">
              Activity completed
              <select name="kind">
                {Object.entries(kinds).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="household-field">
              Completion date (IST)
              <input
                name="date"
                type="date"
                defaultValue={indiaDay(now)}
                max={indiaDay(now)}
                required
              />
            </label>
            <label className="household-field">
              Completion time (IST)
              <input name="time" type="time" required />
            </label>
          </div>
          <label className="consent-check">
            <input
              type="checkbox"
              checked={transport}
              onChange={(event) => setTransport(event.target.checked)}
            />{' '}
            Add a transport comparison
          </label>
          {transport && (
            <>
              <p>
                Compare the usual trip with the trip you took. Only the actual trip is recorded as
                completed.
              </p>
              <div className="scenario-grid">
                {(['baseline', 'actual'] as const).map((side) => (
                  <fieldset className="activity" key={side}>
                    <legend>{side === 'baseline' ? 'Usual trip' : 'Completed trip'}</legend>
                    <label className="household-field">
                      Transport mode
                      <select
                        name={side + '-mode'}
                        defaultValue={side === 'baseline' ? 'car' : 'walk'}
                      >
                        {Object.entries(modes).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="household-field">
                      Distance (km)
                      <input
                        name={side + '-km'}
                        type="number"
                        min="0"
                        max="1000"
                        step="any"
                        required
                      />
                    </label>
                    <label className="household-field">
                      Occupants
                      <input
                        name={side + '-people'}
                        type="number"
                        min="1"
                        max="200"
                        defaultValue={1}
                        required
                      />
                    </label>
                  </fieldset>
                ))}
              </div>
              <label className="consent-check">
                <input name="proxy-factor" type="checkbox" /> Use illustrative UK 2026 operational
                factors for petrol cars and local buses. Bus occupancy is already included in its
                factor.
              </label>
              <a href="/smart-commute">Review commute factor assumptions</a>
            </>
          )}
          <label className="consent-check">
            <input
              type="checkbox"
              checked={exposure}
              onChange={(event) => setExposure(event.target.checked)}
            />{' '}
            Add an outdoor PM2.5 proxy comparison
          </label>
          {exposure && (
            <>
              <p>
                Enter comparable regional PM2.5 estimates and outdoor durations. This calculates
                concentration × time, not personal dose. These inputs are user-entered and
                unverified.
              </p>
              <div className="scenario-grid">
                {(['baseline', 'actual'] as const).map((side) => (
                  <fieldset className="activity" key={side}>
                    <legend>{side === 'baseline' ? 'Usual activity' : 'Completed activity'}</legend>
                    <label className="household-field">
                      Estimated PM2.5 (µg/m³)
                      <input
                        name={side + '-pm'}
                        type="number"
                        min="0"
                        max="10000"
                        step="any"
                        required
                      />
                    </label>
                    <label className="household-field">
                      Outdoor minutes
                      <input name={side + '-minutes'} type="number" min="0" max="1440" required />
                    </label>
                  </fieldset>
                ))}
              </div>
            </>
          )}
          <label className="consent-check">
            <input type="checkbox" name="confirmed" required /> I confirm I completed this activity.
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="button primary" type="submit">
            {busy ? 'Saving…' : 'Log completed action'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}

export function Impact() {
  const [rows, setRows] = useState<CompletedAction[]>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const now = usePlanningClock();
  async function refresh() {
    try {
      setRows(await loadImpact());
      setError('');
    } catch {
      setError(
        'Saved activity data could not be read. Check browser storage permissions or clear the local log.',
      );
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function update(callback: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await callback();
      await refresh();
      setMessage(success);
      return true;
    } catch (failure) {
      setError(
        failure instanceof DOMException && failure.name === 'ConstraintError'
          ? 'An action of this type is already logged for the same date and minute.'
          : 'The local activity log could not be updated.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  const progress = impactProgress(rows ?? [], now);
  return (
    <>
      {!rows && !error && <LoadingSkeleton label="Loading completed activity log" />}
      {error && (
        <p className="dashboard-banner" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="household-status" role="status">
          {message}
        </p>
      )}
      {rows && (
        <>
          <section className="panel">
            <h2>Personal progress</h2>
            <div className="scenario-grid">
              {(
                [
                  ['Last 7 days', progress.week],
                  ['This month', progress.month],
                ] as const
              ).map(([label, result]) => (
                <article className="reading-card" key={label}>
                  <h3>{label} · IST</h3>
                  <p>
                    {result.count} confirmed sustainable {result.count === 1 ? 'choice' : 'choices'}
                  </p>
                  <p>
                    Estimated transport emissions avoided: {metric(result.avoidedKg, 'kg CO₂e')} ·{' '}
                    {result.emissionsCount} with estimates
                  </p>
                  <p>
                    Estimated outdoor proxy change: {metric(result.exposureChange, 'µg·h/m³')} ·{' '}
                    {result.exposureCount} with estimates
                  </p>
                </article>
              ))}
            </div>
            <p>
              Negative emissions avoided means an increase. Negative outdoor proxy change means a
              lower concentration-time estimate. Totals exclude actions with missing estimates.
            </p>
          </section>
          <ImpactForm
            now={now}
            busy={busy}
            save={(entry) => update(() => addImpact(entry), 'Completed action saved locally.')}
          />
        </>
      )}
      <section className="panel">
        <h2>Completed activity log</h2>
        <p>
          Entries remain on this device. Share only a count through{' '}
          <a href="/community">Community</a> if you opt in.
        </p>
        {rows?.length === 0 && <p>No completed actions logged.</p>}
        {rows?.length ? (
          <ul className="local-impact-list">
            {rows.map((entry) => {
              const result = actionImpact(entry);
              return (
                <li key={impactId(entry)}>
                  <div>
                    <strong>{kinds[entry.kind]}</strong>
                    <p>
                      {entry.date} · {entry.time} IST
                    </p>
                    <p>
                      Emissions avoided: {metric(result.avoidedKg, 'kg CO₂e')} · Outdoor proxy
                      change: {metric(result.exposureChange, 'µg·h/m³')}
                    </p>
                  </div>
                  <button
                    className="button danger"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void update(() => removeImpact(impactId(entry)), 'Entry deleted.')
                    }
                  >
                    Delete entry
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {(error || Boolean(rows?.length)) && (
          <button
            className="button danger"
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Delete all completed activities from this browser?'))
                void update(clearImpact, 'Activity log cleared.');
            }}
          >
            Clear local activity log
          </button>
        )}
      </section>
    </>
  );
}
