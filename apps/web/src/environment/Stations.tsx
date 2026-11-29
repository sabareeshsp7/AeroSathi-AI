import { lazy, Suspense, useState } from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { SelectField } from '../components';
import { EnvironmentalChart } from './Chart';
import { environmentalQuery, labels, localTime, series, type Station } from './api';
import { PanelState } from './panels';

const StationMap = lazy(() => import('./StationMap'));

function StationHistory({ station, timezone }: { station: Station; timezone: string }) {
  const [sensor, setSensor] = useState('');
  const [days, setDays] = useState('1');
  const [page, setPage] = useState(1);
  const [anchor, setAnchor] = useState(() => Date.now());
  const sensorId = sensor || String(station.sensors[0]?.id ?? '');
  const query = useQuery(
    environmentalQuery(
      'air-quality/history',
      {
        locationId: station.stationId,
        sensorId,
        page: String(page),
        from: new Date(anchor - Number(days) * 86_400_000).toISOString(),
        to: new Date(anchor).toISOString(),
      },
      series,
      Boolean(sensorId),
    ),
  );
  return (
    <section className="panel">
      <h2>Station history</h2>
      <p>
        {station.stationName} · {station.attribution}
      </p>
      {!sensorId ? (
        <p>This station has no published sensors.</p>
      ) : (
        <>
          <div className="row">
            <SelectField
              label="Historical sensor"
              value={sensorId}
              onChange={(event) => {
                setSensor(event.target.value);
                setPage(1);
              }}
            >
              {station.sensors.map((item) => (
                <option key={item.id} value={item.id}>
                  {labels[item.parameter.name] ?? item.parameter.name} · {item.parameter.units} (#
                  {item.id})
                </option>
              ))}
            </SelectField>
            <SelectField
              label="History range"
              value={days}
              onChange={(event) => {
                setDays(event.target.value);
                setPage(1);
              }}
            >
              <option value="1">Past 24 hours</option>
              <option value="3">Past 3 days</option>
              <option value="7">Past 7 days</option>
            </SelectField>
            <button
              className="button"
              type="button"
              onClick={() => {
                setPage(1);
                setAnchor(Date.now());
              }}
            >
              Refresh history
            </button>
          </div>
          <PanelState query={query} label="station history" />
          {query.data && (
            <EnvironmentalChart
              rows={query.data.data}
              title="Observed pollutant history"
              timezone={timezone}
            />
          )}
          <div className="row">
            {page > 1 && (
              <button className="button" type="button" onClick={() => setPage(page - 1)}>
                Previous page
              </button>
            )}
            {query.data && query.data.data.length >= 100 && (
              <button className="button" type="button" onClick={() => setPage(page + 1)}>
                Next page
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function Stations({
  stations,
  timezone,
  selected,
  select,
}: {
  stations: Station[];
  timezone: string;
  selected: string;
  select: (id: string) => void;
}) {
  const [other, setOther] = useState('');
  const station = stations.find((item) => item.stationId === selected) ?? stations[0];
  const comparison = stations.find(
    (item) => item.stationId === other && item.stationId !== station?.stationId,
  );
  const visible = [station, comparison].filter((item): item is Station => Boolean(item));
  const readings = useQueries({
    queries: visible.map((item) =>
      environmentalQuery('air-quality/stations/latest', { locationId: item.stationId }, series),
    ),
  });
  if (!station) return <p>No monitoring stations were returned within the search area.</p>;
  return (
    <>
      <section className="panel">
        <h2>Monitoring stations</h2>
        <p>Markers show reported station locations. Readings represent the monitor site.</p>
        <Suspense fallback={<p role="status">Loading station map…</p>}>
          <StationMap
            key={stations.map((item) => item.stationId).join(',')}
            stations={stations}
            select={select}
          />
        </Suspense>
        <div className="row">
          <SelectField
            label="Monitoring station"
            value={station.stationId}
            onChange={(event) => select(event.target.value)}
          >
            {stations.map((item) => (
              <option key={item.stationId} value={item.stationId}>
                {item.stationName}
              </option>
            ))}
          </SelectField>
          {stations.length > 1 && (
            <SelectField
              label="Compare with"
              value={comparison?.stationId ?? ''}
              onChange={(event) => setOther(event.target.value)}
            >
              <option value="">Select a second station</option>
              {stations
                .filter((item) => item.stationId !== station.stationId)
                .map((item) => (
                  <option key={item.stationId} value={item.stationId}>
                    {item.stationName}
                  </option>
                ))}
            </SelectField>
          )}
        </div>
        <p className="small">
          Compare units, averaging periods, and observation times before interpreting differences.
        </p>
        <div className="station-comparison">
          {visible.map((item, index) => {
            const result = readings[index];
            return (
              <article className="panel" key={item.stationId}>
                <h3>{item.stationName}</h3>
                <p>{item.attribution}</p>
                <p>
                  {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)} · {item.sensors.length}{' '}
                  sensors
                </p>
                {result && <PanelState query={result} label="station readings" />}
                {result?.data &&
                  (result.data.data.length ? (
                    <dl>
                      {result.data.data
                        .filter((row) => !row.missing && row.value !== null && row.unit?.trim())
                        .map((row, i) => (
                          <div key={row.parameter + ':' + i}>
                            <dt>{labels[row.parameter] ?? row.parameter}</dt>
                            <dd>
                              {row.value ?? 'Unavailable'} {row.unit} ·{' '}
                              {localTime(row.timestamp, timezone)}
                              {row.freshness === 'stale' ? ' · Stale' : ''}
                              {row.cacheStatus === 'cached' ? ' · Cached' : ''}
                              {' · '}
                              {row.averagingPeriod ?? 'Period unavailable'}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  ) : (
                    <p>No readings returned.</p>
                  ))}
              </article>
            );
          })}
        </div>
      </section>
      <StationHistory key={station.stationId} station={station} timezone={timezone} />
    </>
  );
}
