import { permission, requestAlertPermission } from './permission';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useLanguage, translate, type Locale } from '../locale-core';
import { current, series, defaultPlace, queryPoint } from '../environment/api';
import {
  AlertEntry,
  Preferences,
  defaults,
  evaluate,
  freshForecast,
  quietHours,
  type ForecastSnapshot,
} from './rules';

const prefsKey = 'aerosathi.alertPreferences';
const logKey = 'aerosathi.alertHistory';
const seenKey = 'aerosathi.alertSeen';
const places = {
  Delhi: defaultPlace,
  Mumbai: {
    name: 'Mumbai',
    city: 'Mumbai',
    latitude: 19.076,
    longitude: 72.8777,
    timezone: 'Asia/Kolkata',
  },
  Bengaluru: {
    name: 'Bengaluru',
    city: 'Bengaluru',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: 'Asia/Kolkata',
  },
  Kolkata: {
    name: 'Kolkata',
    city: 'Kolkata',
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: 'Asia/Kolkata',
  },
};
function load<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(key));
}
const preferences = () => load(prefsKey, Preferences, defaults);
const history = () => load(logKey, z.array(AlertEntry), []);
function useStored<T>(key: string, read: () => T) {
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => setState(read());
    window.addEventListener(key, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(key, update);
      window.removeEventListener('storage', update);
    };
  }, [key, read]);
  return state;
}
async function notify(entry: AlertEntry, locale: Locale) {
  if (permission() !== 'granted') return;
  const title = translate(locale, entry.kind);
  const body = entry.detail || translate(locale, 'Review your daily plan.');
  try {
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) await worker.showNotification(title, { body, tag: entry.key, lang: locale });
    else new Notification(title, { body, tag: entry.key, lang: locale });
  } catch {
    /* The in-app entry remains available. */
  }
}
async function pull<T>(path: string, params: string, schema: z.ZodType<T>, signal: AbortSignal) {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
  const response = await fetch(base + '/' + path + '?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Unavailable');
  return schema.parse(await response.json());
}
export function AlertsRuntime() {
  const { locale } = useLanguage();
  const p = useStored(prefsKey, preferences);
  useEffect(() => {
    if (!p.aqi && !p.severe && !p.forecast && !p.reminder) return;
    const abort = new AbortController();
    let previous: ForecastSnapshot = {};
    let previousAt = 0;
    function record(entries: AlertEntry[]) {
      if (!entries.length || abort.signal.aborted) return;
      const append = () => {
        if (abort.signal.aborted) return;
        try {
          const seen = new Set(load(seenKey, z.array(z.string()), []));
          const newEntries = entries.filter((entry) => !seen.has(entry.key));
          if (!newEntries.length) return;
          save(logKey, [...newEntries, ...history()].slice(0, 100));
          save(seenKey, [...seen, ...newEntries.map((entry) => entry.key)].slice(-250));
          for (const entry of newEntries) {
            if (p.browser && !quietHours(entry.at, p.quietStart, p.quietEnd))
              void notify(entry, locale);
          }
        } catch {
          /* Storage blocked. Avoid delivering duplicate system alerts. */
        }
      };
      if (navigator.locks) void navigator.locks.request(logKey, append).catch(() => undefined);
      else append();
    }
    async function poll() {
      if (!navigator.onLine || (!p.aqi && !p.severe && !p.forecast)) return;
      const params = new URLSearchParams(queryPoint(places[p.city])).toString();
      const [air, forecast] = await Promise.allSettled([
        p.aqi || p.severe ? pull('air-quality/current', params, current, abort.signal) : null,
        p.forecast ? pull('air-quality/forecast', params, series, abort.signal) : null,
      ]);
      if (abort.signal.aborted) return;
      const now = Date.now();
      const latest =
        forecast.status === 'fulfilled' ? freshForecast(forecast.value?.data ?? [], now) : {};
      record(
        evaluate(
          p,
          now,
          air.status === 'fulfilled' && air.value?.mode !== 'stale' ? (air.value?.data ?? []) : [],
          now - previousAt < 2 * 3_600_000 ? previous : {},
          latest,
        ),
      );
      if (Object.keys(latest).length) {
        previous = latest;
        previousAt = now;
      }
    }
    const remind = () => record(evaluate(p, Date.now(), [], {}, {}));
    remind();
    void poll();
    const polling = window.setInterval(() => void poll(), 300_000);
    const reminders = window.setInterval(remind, 30_000);
    window.addEventListener('online', poll);
    return () => {
      abort.abort();
      clearInterval(polling);
      clearInterval(reminders);
      window.removeEventListener('online', poll);
    };
  }, [p, locale]);
  return null;
}
export function Alerts() {
  const { locale, t } = useLanguage();
  const [draft, set] = useState(preferences);
  const alerts = useStored(logKey, history);
  const [browser, setBrowser] = useState(permission);
  const [message, setMessage] = useState('');
  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    set((previous) => ({ ...previous, [key]: value }));
  }
  function persist(value: Preferences) {
    try {
      save(prefsKey, Preferences.parse(value));
      setMessage('Saved');
    } catch {
      setMessage('Preferences could not be saved.');
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    persist(draft);
  }
  async function toggleBrowser() {
    const result = draft.browser ? permission() : await requestAlertPermission();
    setBrowser(result);
    const enabled = !draft.browser && result === 'granted';
    update('browser', enabled);
    persist({ ...preferences(), browser: enabled });
  }
  return (
    <div className="alerts-grid">
      <section className="panel">
        <h2>{t('Alert preferences')}</h2>
        <p>{t('Alerts are checked while AeroSathi is running. Times are in IST.')}</p>
        <p>{t('Alerts require fresh data on the selected AQI scale.')}</p>
        <p>{t('Browser notifications are silent during quiet hours. Alerts still appear here.')}</p>
        <form onSubmit={submit} className="alerts-form">
          <label>
            {t('Location')}{' '}
            <select
              value={draft.city}
              onChange={(e) => update('city', e.target.value as Preferences['city'])}
            >
              {Object.keys(places).map((city) => (
                <option key={city}>{city}</option>
              ))}
            </select>
          </label>
          <label>
            {t('AQI standard')}{' '}
            <select
              value={draft.standard}
              onChange={(e) => update('standard', e.target.value as Preferences['standard'])}
            >
              <option>US</option>
              <option>Indian</option>
            </select>
          </label>
          {(
            [
              ['aqi', 'AQI threshold'],
              ['severe', 'Severe pollution'],
              ['forecast', 'Forecast change'],
              ['reminder', 'Daily routine reminder'],
            ] as const
          ).map(([key, label]) => (
            <label className="consent-check" key={key}>
              <input
                type="checkbox"
                checked={draft[key]}
                onChange={(e) => update(key, e.target.checked)}
              />
              {t(label)}
            </label>
          ))}
          {(
            [
              ['threshold', 'AQI threshold'],
              ['delta', 'PM2.5 change threshold (µg/m³)'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {t(label)}
              <input
                type="number"
                required
                min={1}
                max={500}
                value={Number.isNaN(draft[key]) ? '' : draft[key]}
                onChange={(e) => update(key, e.target.valueAsNumber)}
              />
            </label>
          ))}
          {(
            [
              ['reminderTime', 'Reminder time'],
              ['quietStart', 'Quiet hours start'],
              ['quietEnd', 'Quiet hours end'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {t(label)}
              <input
                type="time"
                required
                value={draft[key]}
                onChange={(e) => update(key, e.target.value)}
              />
            </label>
          ))}
          <div className="row">
            <button className="button primary">{t('Save preferences')}</button>
            {browser !== 'unsupported' && (
              <button className="button" type="button" onClick={() => void toggleBrowser()}>
                {t(
                  draft.browser ? 'Disable browser notifications' : 'Enable browser notifications',
                )}
              </button>
            )}
          </div>
        </form>
        <p role="status">
          {t(
            browser === 'unsupported'
              ? 'Browser notifications unavailable'
              : browser === 'denied'
                ? 'Browser permission denied'
                : message,
          )}
        </p>
      </section>
      <section className="panel">
        <h2>{t('Notification center')}</h2>
        {alerts.length ? (
          <>
            <ul aria-live="polite">
              {alerts.map((entry) => (
                <li key={entry.key}>
                  <strong>{t(entry.kind)}</strong>
                  <p>
                    {entry.detail || t('Review your daily plan.')}
                    {entry.status ? ' · ' + t(entry.status) : ''}
                    {' · '}
                    <time dateTime={new Date(entry.at).toISOString()}>
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                        timeZone: 'Asia/Kolkata',
                      }).format(entry.at)}
                    </time>{' '}
                    IST
                  </p>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="button"
              onClick={() => {
                try {
                  save(logKey, []);
                } catch {
                  setMessage('History could not be cleared.');
                }
              }}
            >
              {t('Clear history')}
            </button>
          </>
        ) : (
          <p role="status">{t('No alerts yet.')}</p>
        )}
      </section>
    </div>
  );
}
