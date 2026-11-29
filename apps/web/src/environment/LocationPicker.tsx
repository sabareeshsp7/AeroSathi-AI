import { useLanguage } from '../locale-core';
import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { environmentalQuery, locations, type Place } from './api';

export function LocationPicker({
  place,
  onSelect,
  overview = false,
}: {
  place: Place;
  onSelect: (place: Place) => void;
  overview?: boolean;
}) {
  const { t } = useLanguage();
  const id = useId();
  const request = useRef(0);
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const active = debounced.length >= 2 && debounced === text.trim();
  const search = useQuery(
    environmentalQuery('locations/search', { q: debounced }, locations, active, 3_600_000),
  );
  function locate() {
    if (!navigator.geolocation) {
      setMessage('Device location is unavailable. Search for a city instead.');
      return;
    }
    const token = ++request.current;
    setMessage('Waiting for device location permission…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request.current !== token) return;
        onSelect({
          name: 'Device location',
          latitude: Number(coords.latitude.toFixed(2)),
          longitude: Number(coords.longitude.toFixed(2)),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        setText('');
        setMessage('Approximate device location selected for this session.');
      },
      () => {
        if (request.current === token)
          setMessage(
            'Device location is unavailable or permission was denied. Search for a city instead.',
          );
      },
      { timeout: 8000, maximumAge: 300_000, enableHighAccuracy: false },
    );
  }
  return (
    <section className="panel location-picker" aria-label={t('Dashboard location')}>
      <div className="dashboard-heading">
        <div>
          {overview ? (
            <>
              <p className="eyebrow">Local air outlook</p>
              <h1>{place.name}</h1>
            </>
          ) : (
            <h2>{place.name}</h2>
          )}
          <p>
            {t('Local time zone')}: {place.timezone}
          </p>
        </div>
        <button className="button" type="button" onClick={locate}>
          {t('Use device location')}
        </button>
      </div>
      <div className="search-field">
        <label htmlFor={id}>{t('Search for a city')}</label>
        <input
          id={id}
          type="search"
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="e.g. Bengaluru"
        />
      </div>
      {active && search.isPending && <p role="status">{t('Searching cities…')}</p>}
      {active && search.isError && (
        <p role="alert">
          City search is unavailable.{' '}
          <button type="button" onClick={() => void search.refetch()}>
            Retry search
          </button>
        </p>
      )}
      {active &&
        search.isSuccess &&
        (search.data.data.length ? (
          <ul className="city-results">
            {search.data.data.map((result) => (
              <li key={result.id}>
                <button
                  className="button"
                  type="button"
                  onClick={() => {
                    request.current++;
                    setMessage('');
                    setText('');
                    onSelect({
                      name: [result.name, result.admin1, result.country].filter(Boolean).join(', '),
                      latitude: result.latitude,
                      longitude: result.longitude,
                      timezone:
                        result.country_code === 'IN' ? 'Asia/Kolkata' : result.timezone || 'UTC',
                      city: result.country_code === 'IN' ? result.name : undefined,
                    });
                  }}
                >
                  {[result.name, result.admin1, result.country].filter(Boolean).join(', ')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">{t('No matching cities.')}</p>
        ))}
      <details className="location-privacy small">
        <summary>Location privacy</summary>
        <p>
          Device location requires permission. Approximate coordinates are sent to load regional
          data and are kept in this page session.
        </p>
      </details>
      {message && <p role="status">{t(message)}</p>}
    </section>
  );
}
