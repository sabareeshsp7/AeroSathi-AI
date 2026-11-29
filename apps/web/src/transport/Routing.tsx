import { useState, type FormEvent } from 'react';
import { RouteRequest, RouteResults } from '@aerosathi/contracts';
import type { z } from 'zod';
import { NumberInput } from './Inputs';
import { numeric } from './data';

type Result = z.infer<typeof RouteResults>;
export type RouteRow = Result['data'][number];
const routingEnabled = import.meta.env.VITE_ORS_ROUTING_AVAILABLE === 'true';
const names = { walk: 'Walking', cycle: 'Cycling', car: 'Driving' };

export function Routing({
  onApplyRoute,
}: {
  onApplyRoute: (side: 'before' | 'after', route: RouteRow) => void;
}) {
  const [coordinates, setCoordinates] = useState({
    fromLatitude: '',
    fromLongitude: '',
    toLatitude: '',
    toLongitude: '',
  });
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [routes, setRoutes] = useState<Result>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = RouteRequest.safeParse({
      from: {
        latitude: numeric(coordinates.fromLatitude),
        longitude: numeric(coordinates.fromLongitude),
      },
      to: {
        latitude: numeric(coordinates.toLatitude),
        longitude: numeric(coordinates.toLongitude),
      },
      modes: ['walk', 'cycle', 'car'],
      publicPointsConfirmed: confirmed,
    });
    if (!body.success) {
      setError('Enter valid coordinates for both public points and confirm sharing.');
      return;
    }
    setPending(true);
    setError('');
    setRoutes(undefined);
    setConfirmed(false);
    try {
      const response = await fetch('/api/commute/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body.data),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(response.status === 429 ? 'limit' : 'unavailable');
      setRoutes(RouteResults.parse(await response.json()));
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message === 'limit'
          ? 'The routing request limit was reached. Try later or enter trip details manually.'
          : 'Routing is unavailable or unauthorized. Enter trip details manually.',
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <details className="panel">
      <summary>Look up walking, cycling, or driving routes</summary>
      <p>
        Approximate public-landmark coordinates are sent to HeiGIT when you request routes. Use
        public points, and leave out home addresses, work addresses, and personal location history.
      </p>
      {!routingEnabled ? (
        <p>
          Route lookup requires an authorized routing connection. Enter trip details manually below.
        </p>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={pending} className="scenario-form">
            <div className="household-grid">
              {(['fromLatitude', 'fromLongitude', 'toLatitude', 'toLongitude'] as const).map(
                (field) => {
                  const latitude = field.endsWith('Latitude');
                  return (
                    <NumberInput
                      key={field}
                      value={coordinates[field]}
                      update={(value) => {
                        setCoordinates({ ...coordinates, [field]: value });
                        setRoutes(undefined);
                      }}
                      label={
                        (field.startsWith('from') ? 'Start ' : 'End ') +
                        (latitude ? 'latitude' : 'longitude')
                      }
                      min={latitude ? -90 : -180}
                      max={latitude ? 90 : 180}
                    />
                  );
                },
              )}
            </div>
            <label className="consent-check">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />{' '}
              I confirm these are public points and agree to share them for routing.
            </label>
            <button className="button" type="submit" disabled={!confirmed}>
              {pending ? 'Finding routes…' : 'Find routes'}
            </button>
          </fieldset>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {routes && (
        <>
          {!routes.data.length && <p>No route was returned. Enter trip details manually.</p>}
          {routes.unavailable.length > 0 && (
            <p role="status">
              Unavailable modes: {routes.unavailable.map((mode) => names[mode]).join(', ')}.
            </p>
          )}
          <ul>
            {routes.data.map((route) => (
              <li key={route.mode}>
                <strong>{names[route.mode]}</strong> · {route.distanceKm.toFixed(2)} km ·{' '}
                {route.durationMinutes.toFixed(1)} min (estimated)
                <div className="row">
                  <button
                    type="button"
                    className="button"
                    onClick={() => onApplyRoute('before', route)}
                  >
                    Use {names[route.mode].toLowerCase()} before
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => onApplyRoute('after', route)}
                  >
                    Use {names[route.mode].toLowerCase()} after
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p>
            Retrieved{' '}
            {new Date(routes.retrievedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}{' '}
            IST. Route estimates do not include traffic, transit schedules or street-level
            pollution.
          </p>
          <p>
            © <span>openrouteservice / HeiGIT</span> · Map data ©{' '}
            <span>OpenStreetMap contributors</span>
          </p>
        </>
      )}
    </details>
  );
}
