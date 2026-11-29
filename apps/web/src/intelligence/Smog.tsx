import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FireResult, regionalContext } from '@aerosathi/contracts';
import { environmentalQuery, labels, localTime, series, current } from '../environment/api';
import { PanelState } from '../environment/panels';
import { usePlanningArea, usePlanningClock } from '../planning/data';
import { ForecastInput } from '../transport/Inputs';
import { DataTrust } from './DataTrust';

const firesEnabled = import.meta.env.VITE_FIRMS_AVAILABLE === 'true';
const timezone = 'Asia/Kolkata';
function time(stamp: string) {
  return localTime(stamp, timezone) + ' IST';
}

export function Smog() {
  const [city, setCity] = useState('');
  const now = usePlanningClock();
  const location = usePlanningArea(city, 'forecast', false);
  const point = location.point;
  const coords = point ? { lat: point.latitude.toFixed(3), lon: point.longitude.toFixed(3) } : {};
  const weather = useQuery(environmentalQuery('weather/current', coords, series, !!point));
  const air = useQuery(
    environmentalQuery('air-quality/current', point ? { ...coords, city } : {}, current, !!point),
  );
  const fire = useQuery({
    ...environmentalQuery(
      'environment/fires',
      coords,
      FireResult,
      Boolean(point && firesEnabled),
      600_000,
    ),
    retry: false,
  });
  const clock = Math.max(now, weather.dataUpdatedAt, location.air.dataUpdatedAt);
  const context = regionalContext(
    weather.isError ? [] : (weather.data?.data ?? []),
    location.air.isError ? [] : (location.air.data?.data ?? []),
    clock,
  );
  function load(value: string) {
    if (value !== city) setCity(value);
    else {
      location.refresh();
      if (point) {
        void weather.refetch();
        void air.refetch();
        if (firesEnabled) void fire.refetch();
      }
    }
  }
  return (
    <>
      <section className="panel">
        <h2>Regional environmental context</h2>
        <p>
          Compare conditions that can affect dispersion with regional air forecasts and satellite
          detections. Each source has a different footprint and update schedule.
        </p>
        <ForecastInput city={city} load={load} />
        {location.missingLocation && (
          <p role="status">No matching Indian city was found. Try a nearby city.</p>
        )}
        {location.broken && (
          <p role="status">The city lookup or pollution forecast is unavailable.</p>
        )}
        {location.pending && <p role="status">Loading regional context…</p>}
      </section>
      <section className="panel">
        <h2>Dispersion and pollution outlook</h2>
        {point && <PanelState query={weather} label="weather conditions" />}
        <div className="reading-grid">
          {context.current.map(({ parameter, row }) => (
            <article className="reading-card" key={parameter}>
              <h3>{labels[parameter] ?? parameter}</h3>
              <p className="reading-value">
                {row?.value != null ? row.value + ' ' + row.unit : 'Unavailable'}
              </p>
              {row && (
                <p className="small">
                  Model estimate · {time(row.timestamp)}
                  {row.cacheStatus === 'cached' ? ' · Cached' : ''}
                </p>
              )}
            </article>
          ))}
        </div>
        <p>
          PM2.5 forecast trend:{' '}
          <strong>
            {context.trend.direction === 'insufficient' ? 'Unavailable' : context.trend.direction}
          </strong>{' '}
          · {context.coverage} of 6 upcoming hourly values available. Uncertainty is not quantified.
        </p>
        {context.forecastSource && (
          <p>
            <span>{context.forecastSource.attribution}</span> · Forecast retrieved{' '}
            {time(context.forecastSource.retrievedAt)}
          </p>
        )}
        <p>
          <span>Weather model source: Open-Meteo</span>. Wind direction refers to where the wind
          comes from. Humidity and fog can reduce visibility.
        </p>
        <h3>Smog persistence estimate</h3>
        <p>
          {context.persistence.level.replaceAll('_', ' ')}
          {context.persistence.signals.length ? ' · ' + context.persistence.signals.join(', ') : ''}
          . {context.persistence.limitation}
        </p>
        <p>
          Weak winds and a shallow mixing layer can limit dispersion. These regional signals cannot
          identify the source of pollution.
        </p>
      </section>
      <section className="panel">
        <h2>Recent satellite hotspots</h2>
        <p>
          <span>NASA FIRMS</span> · NOAA-20 VIIRS near-real-time active fire product. Confidence
          describes the detection, not its contribution to local pollution.
        </p>
        {!firesEnabled ? (
          <p>Satellite lookup requires an authorized FIRMS connection.</p>
        ) : !point ? (
          <p>Choose a city to load detections.</p>
        ) : (
          <>
            <PanelState query={fire} label="NASA FIRMS detections" />
            {fire.data && (
              <>
                <p>
                  Retrieved {time(fire.data.retrievedAt)}
                  {fire.data.cached ? ' · Cached' : ''}. Region: {fire.data.bounds.join(', ')}{' '}
                  (west, south, east, north).
                </p>
                {fire.data.data.length ? (
                  <div className="regional-scroll">
                    <table className="forecast">
                      <caption>Latest acquired thermal detections, up to 100</caption>
                      <thead>
                        <tr>
                          <th scope="col">Acquired</th>
                          <th scope="col">Coordinates</th>
                          <th scope="col">Confidence</th>
                          <th scope="col">Sensor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fire.data.data.map((row, index) => (
                          <tr key={index}>
                            <td>{time(row.acquiredAt)}</td>
                            <td>
                              {row.latitude.toFixed(3)}, {row.longitude.toFixed(3)}
                            </td>
                            <td>{row.confidence ?? 'Unavailable'}</td>
                            <td>
                              {row.satellite} {row.instrument}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No valid detections were returned for this region in the past 48 hours.</p>
                )}
                {(fire.data.omitted > 0 || fire.data.invalidRows > 0) && (
                  <p>
                    {fire.data.omitted} older detections omitted; {fire.data.invalidRows} invalid
                    records excluded.
                  </p>
                )}
              </>
            )}
          </>
        )}
        <p>
          Cloud, satellite passes, and reporting delays limit coverage. A hotspot may be a thermal
          anomaly, and nearby detections or prevailing winds alone cannot establish the origin of
          local pollution.
        </p>
      </section>
      {point && (
        <>
          <PanelState query={air} label="current air quality" />
          <DataTrust rows={air.data?.data ?? []} point={point} now={clock} timezone={timezone} />
        </>
      )}
    </>
  );
}
