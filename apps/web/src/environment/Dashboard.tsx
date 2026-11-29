import { useLanguage } from '../locale-core';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import {
  displayUsAqi,
  forecastTrend,
  lowerPollutionWindows,
  massConcentration,
  smogPersistence,
  type Sample,
} from '@aerosathi/contracts';
import { AQIBadge, SelectField } from '../components';
import {
  current,
  environmentalQuery,
  labels,
  initialDashboardPlace,
  localTime,
  queryPoint,
  rememberDashboardPlace,
  series,
  stations,
  type Place,
} from './api';
import { EnvironmentalChart } from './Chart';
import { LocationPicker } from './LocationPicker';
import { PanelState, Readings, Sources } from './panels';
import { DataTrust } from '../intelligence/DataTrust';
import { Stations } from './Stations';
import { Assistant } from '../assistant/Assistant';

const indexResponse = z.object({
  data: z
    .object({
      value: z.number().nullable(),
      category: z.string().nullable(),
      asOf: z.iso.datetime(),
      standard: z.literal('Indian CPCB'),
      origin: z.literal('locally_calculated_indicative'),
      dominant: z.array(z.string()),
      unavailableSensors: z.number(),
      station: z.object({
        stationName: z.string(),
        attribution: z.string(),
        sourceUrl: z.url({ protocol: /^https$/ }),
      }),
    })
    .nullable(),
});

function IndicativeIndex({ locationId, timezone }: { locationId: string; timezone: string }) {
  const [requested, setRequested] = useState(false);
  const query = useQuery(
    environmentalQuery(
      'air-quality/stations/indicative-aqi',
      { locationId },
      indexResponse,
      requested,
      300_000,
    ),
  );
  const result = query.data?.data;
  return (
    <div className="aqi-summary">
      {result?.value != null && result.category ? (
        <>
          <AQIBadge value={result.value} category={result.category} standard={result.standard} />
          <p>Locally calculated indicative AQI · {localTime(result.asOf, timezone)}</p>
          <p>
            {result.station.stationName} · {result.station.attribution}
          </p>
          <p>
            Dominant pollutants:{' '}
            {result.dominant.map((name) => labels[name] ?? name).join(', ') || 'Unavailable'}
          </p>
        </>
      ) : (
        <p>
          Indian CPCB AQI unavailable.{' '}
          {query.isSuccess
            ? 'The station did not return sufficient qualifying hourly observations.'
            : 'An indicative calculation needs qualifying hourly observations.'}
        </p>
      )}
      {Boolean(result?.unavailableSensors) && (
        <p role="status">Some station sensor histories could not be retrieved.</p>
      )}
      {requested ? (
        <PanelState query={query} label="indicative AQI" />
      ) : (
        <button className="button" type="button" onClick={() => setRequested(true)}>
          Calculate indicative AQI
        </button>
      )}
    </div>
  );
}

function Forecast({
  rows,
  weather,
  place,
  now,
}: {
  rows: Sample[];
  weather: Sample[];
  place: Place;
  now: number;
}) {
  const { t } = useLanguage();
  const [parameter, setParameter] = useState('pm25');
  const [range, setRange] = useState('24');
  const upcoming = rows.filter((row) => Date.parse(row.timestamp) >= now);
  const withinRange = upcoming.filter(
    (row) => Date.parse(row.timestamp) < now + Number(range) * 3_600_000,
  );
  const available = [
    ...new Set(
      withinRange
        .filter((row) => !row.missing && row.value !== null && row.unit)
        .map((row) => row.parameter),
    ),
  ];
  const active = available.includes(parameter) ? parameter : (available[0] ?? '');
  const chart = upcoming.filter(
    (row) =>
      row.parameter === active && Date.parse(row.timestamp) < now + Number(range) * 3_600_000,
  );
  const normalized = chart.map((row) => ({
    timestamp: row.timestamp,
    value: row.missing ? null : massConcentration(row.value, row.unit),
  }));
  const values = normalized.flatMap(({ value }) => (value === null ? [] : [value]));
  const staleForecast = rows.some((row) => row.freshness === 'stale');
  const trend = forecastTrend(staleForecast ? [] : normalized);
  const windows = lowerPollutionWindows(upcoming, new Date(now).toISOString());
  const first = upcoming.find((row) => row.parameter === 'pm25')?.timestamp;
  const conditions = weather.filter(
    (row) => row.timestamp === first && !row.missing && row.freshness !== 'stale',
  );
  const wind = conditions.find(
    (row) => row.parameter === 'wind_speed_10m' && row.unit === 'km/h',
  )?.value;
  const rain = conditions.find(
    (row) => row.parameter === 'precipitation' && row.unit === 'mm',
  )?.value;
  const visibility = conditions.find(
    (row) => row.parameter === 'visibility' && row.unit === 'm',
  )?.value;
  const smog = smogPersistence({
    ...(wind == null ? {} : { windMps: wind / 3.6 }),
    ...(rain == null ? {} : { precipitationMmPerHour: rain }),
    ...(visibility == null ? {} : { visibilityM: visibility }),
    pm25UgM3: upcoming
      .filter((row) => row.parameter === 'pm25' && row.freshness !== 'stale')
      .slice(0, 6)
      .map((row) => ({ timestamp: row.timestamp, value: massConcentration(row.value, row.unit) })),
  });
  return (
    <>
      <p>
        Regional model grid forecasts. Model uncertainty is unquantified, and conditions can vary
        within each grid cell.
      </p>
      <div className="row">
        {available.length > 0 && (
          <SelectField
            label={t('Forecast pollutant')}
            value={active}
            onChange={(event) => setParameter(event.target.value)}
          >
            {available.map((name) => (
              <option key={name} value={name}>
                {labels[name] ?? name}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          label={t('Forecast range')}
          value={range}
          onChange={(event) => setRange(event.target.value)}
        >
          <option value="24">{t('Next 24 hours')}</option>
          <option value="72">{t('Multi-day')}</option>
        </SelectField>
      </div>
      <EnvironmentalChart
        title={t(range === '24' ? 'Next 24 hours' : 'Multi-day forecast')}
        rows={chart}
        timezone={place.timezone}
      />
      {values.length > 0 && (
        <dl className="forecast-metrics">
          <div>
            <dt>Lowest hourly estimate</dt>
            <dd>{Number(Math.min(...values).toFixed(1))} µg/m³</dd>
          </div>
          <div>
            <dt>Highest hourly estimate</dt>
            <dd>{Number(Math.max(...values).toFixed(1))} µg/m³</dd>
          </div>
          <div>
            <dt>Hours with data</dt>
            <dd>{values.length}</dd>
          </div>
        </dl>
      )}
      <p>
        {t('Forecast trend')}:{' '}
        <strong>
          {t(trend.direction === 'insufficient' ? 'Insufficient data' : trend.direction)}
        </strong>
      </p>
      <h3>{t('Relatively lower-pollution windows')}</h3>
      {windows.length ? (
        <ul>
          {windows.map((window) => (
            <li key={window.start}>
              {localTime(window.start, place.timezone)} – {localTime(window.end, place.timezone)}
              {' · '}
              {window.parameters.map((name) => labels[name] ?? name).join(', ')}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('No relatively lower window was identified from the available forecasts.')}</p>
      )}
      <p>{t('Relatively lower forecast pollution does not establish safe outdoor conditions.')}</p>
      <h3>{t('Smog persistence estimate')}</h3>
      <p>
        {smog.level.replaceAll('_', ' ')}
        {smog.signals.length ? ' · ' + smog.signals.join(', ') : ''}. {smog.limitation}
      </p>
    </>
  );
}

function DashboardContent({ view }: { view: string }) {
  const { t } = useLanguage();
  const [place, setPlace] = useState(initialDashboardPlace);
  const [selected, select] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const client = useQueryClient();
  const point = queryPoint(place);
  const air = useQuery(environmentalQuery('air-quality/current', point, current));
  const weather = useQuery(environmentalQuery('weather/current', point, series));
  const forecast = useQuery(environmentalQuery('air-quality/forecast', point, series));
  const weatherForecast = useQuery(environmentalQuery('weather/forecast', point, series));
  const stationList = useQuery(environmentalQuery('air-quality/stations', point, stations));
  const rows = air.data?.data ?? [];
  const station = rows.find((row) => !row.missing) ?? rows[0];
  const usableCore = new Set(
    rows
      .filter((row) => !row.missing && row.value !== null && row.unit)
      .map((row) => row.parameter),
  );
  const needsRegional = Boolean(
    air.data &&
      air.data.mode !== 'estimated' &&
      (air.data.mode !== 'observed' ||
        ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3'].some((parameter) => !usableCore.has(parameter))),
  );
  const regional = useQuery(
    environmentalQuery('air-quality/regional', point, series, needsRegional),
  );
  const regionalRows = air.data?.mode === 'estimated' ? rows : (regional.data?.data ?? []);
  const modeledIndex = regionalRows.find(
    (row) => row.aqiStandard === 'US' && row.dataType === 'estimated' && !row.missing,
  );
  const usIndex = modeledIndex?.value == null ? null : displayUsAqi(Math.round(modeledIndex.value));
  const locationId =
    station?.provider === 'openaq' && !stationList.isError ? station.stationId : null;
  const anyFetching = [air, weather, forecast, weatherForecast, stationList].some(
    (query) => query.isFetching,
  );
  const stale = [...rows, ...(weather.data?.data ?? [])].some(
    (row) => row.freshness === 'stale' || now - Date.parse(row.timestamp) > 7_200_000,
  );
  return (
    <div className="environment-dashboard">
      <LocationPicker
        place={place}
        overview={view === 'dashboard'}
        onSelect={(next) => {
          select('');
          setPlace(next);
          rememberDashboardPlace(next);
          setNow(Date.now());
        }}
      />
      <div className="dashboard-heading">
        <p aria-live="polite">
          {t(anyFetching ? 'Updating environmental data…' : 'Environmental conditions')}
        </p>
        <button
          type="button"
          className="button primary"
          disabled={anyFetching}
          onClick={() => {
            setNow(Date.now());
            void client.invalidateQueries({ queryKey: ['environment'], type: 'active' });
          }}
        >
          {t('Refresh data')}
        </button>
      </div>
      {(stale || air.data?.mode === 'stale') && (
        <p className="dashboard-banner" role="status">
          {t('Some readings are stale. Check observation times before making plans.')}
        </p>
      )}
      <section className="panel forecast-hero">
        <h2>{t('Pollution forecast')}</h2>
        <PanelState query={forecast} label="pollution forecast" />
        {weatherForecast.isError && (
          <PanelState query={weatherForecast} label="weather forecast context" />
        )}
        {forecast.data && (
          <Forecast
            rows={forecast.data.data}
            weather={weatherForecast.data?.data ?? []}
            place={place}
            now={now}
          />
        )}
      </section>
      <section className="panel dashboard-current" aria-label={t('Current air quality')}>
        <h2>{t('Current air quality')}</h2>
        <PanelState query={air} label="current air quality" />
        {air.data && (
          <>
            {air.data.issues.length > 0 && (
              <details className="provider-details">
                <summary>Provider status</summary>
                <p>
                  Some providers did not return data:{' '}
                  {air.data.issues
                    .map((issue) => issue.provider + ' (' + issue.code.replaceAll('_', ' ') + ')')
                    .join(', ')}
                  .
                </p>
              </details>
            )}
            <p>
              {air.data.mode === 'estimated'
                ? 'Regional model estimates. These values represent a model grid, with limited neighbourhood precision.'
                : station
                  ? `${station.stationName ?? 'Station'} · ${station.attribution} · ${t(station.dataType)}`
                  : 'No current readings are available.'}
            </p>
            {locationId && place.timezone === 'Asia/Kolkata' && air.data.mode === 'observed' ? (
              <IndicativeIndex key={locationId} locationId={locationId} timezone={place.timezone} />
            ) : null}
            {air.data.mode !== 'estimated' && (
              <Readings
                data={rows.filter((row) => !row.aqiStandard && !row.missing && row.unit)}
                timezone={place.timezone}
              />
            )}
          </>
        )}
        {(air.data?.mode === 'estimated' || needsRegional) && (
          <section className="regional-readings" aria-label="Regional air-quality estimates">
            <h3>Regional air-quality estimates</h3>
            <p className="small">
              Open-Meteo model grid · station readings appear separately above when available.
            </p>
            {needsRegional && <PanelState query={regional} label="regional air quality" />}
            {modeledIndex?.value != null && (
              <div className="aqi-summary">
                {usIndex ? (
                  <AQIBadge
                    value={usIndex.value}
                    category={usIndex.category}
                    standard={usIndex.standard}
                  />
                ) : (
                  <p>
                    US AQI model estimate: {modeledIndex.value} (outside the standard display scale)
                  </p>
                )}
                <p>
                  Regional model estimate · {modeledIndex.attribution} ·{' '}
                  {localTime(modeledIndex.timestamp, place.timezone)}
                </p>
              </div>
            )}
            <Readings
              data={regionalRows.filter((row) => !row.aqiStandard && !row.missing)}
              timezone={place.timezone}
            />
          </section>
        )}
      </section>
      {view === 'dashboard' && (
        <div className="dashboard-ai">
          <Assistant key={place.city ?? place.name} initialCity={place.city ?? ''} embedded />
        </div>
      )}
      <section className="panel">
        <h2>{t('Weather and atmospheric conditions')}</h2>
        <p>Open-Meteo model conditions. Availability varies by grid and model.</p>
        <PanelState query={weather} label="weather" />
        {weather.data && (
          <Readings
            data={weather.data.data.filter((row) => !row.missing)}
            timezone={place.timezone}
          />
        )}
      </section>
      <section className="panel">
        <h2>{t('Station data availability')}</h2>
        <PanelState query={stationList} label="monitoring stations" />
        {stationList.isSuccess && (
          <p>
            {stationList.data.data.length} stations returned by OpenAQ within the search radius.
          </p>
        )}
      </section>
      {stationList.data && (
        <Stations
          key={place.latitude + ':' + place.longitude}
          stations={stationList.data.data}
          timezone={place.timezone}
          selected={selected}
          select={select}
        />
      )}
      <DataTrust rows={rows} point={place} now={now} timezone={place.timezone} />
      <Sources
        data={[
          ...rows,
          ...regionalRows,
          ...(forecast.data?.data ?? []),
          ...(weather.data?.data ?? []),
          ...(weatherForecast.data?.data ?? []),
        ]}
        timezone={place.timezone}
      />
      {view !== 'dashboard' && <a href="/dashboard">{t('Return to dashboard')}</a>}
    </div>
  );
}

export function EnvironmentalDashboard({ view }: { view: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { gcTime: 300_000 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <DashboardContent view={view} />
    </QueryClientProvider>
  );
}
