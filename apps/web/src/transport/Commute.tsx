import { useState } from 'react';
import {
  emissionFactors,
  indiaDay,
  outdoorScenario,
  Trip,
  tripEmissions,
  type TravelMode,
} from '@aerosathi/contracts';
import { Choice } from '../household/Fields';
import { localTime } from '../environment/api';
import { ComparisonChart, ScenarioExplanation } from './Compare';
import { ForecastInput, ForecastState, NumberInput } from './Inputs';
import { Routing, type RouteRow } from './Routing';
import { istStart, numeric, useTransportForecast } from './data';

const modes = {
  walk: 'Walking',
  cycle: 'Cycling',
  car: 'Petrol car',
  bus: 'Local bus (manual)',
  other_transit: 'Other public transport (manual)',
};
const convenience = {
  unspecified: 'Not specified',
  easy: 'Easy',
  manageable: 'Manageable',
  difficult: 'Difficult',
};
type Draft = {
  mode: TravelMode;
  distance: string;
  duration: string;
  people: string;
  outdoor: string;
  time: string;
  convenience: keyof typeof convenience;
  routed: boolean;
};
const blank = (mode: TravelMode): Draft => ({
  mode,
  distance: '',
  duration: '',
  people: '1',
  outdoor: '',
  time: '',
  convenience: 'unspecified',
  routed: false,
});
const labelOf = { before: 'Before trip', after: 'After trip' };

function TripEditor({
  side,
  value,
  update,
}: {
  side: keyof typeof labelOf;
  value: Draft;
  update: (next: Draft) => void;
}) {
  const prefix = side === 'before' ? 'Before ' : 'After ';
  return (
    <fieldset className="panel scenario-trip">
      <legend>{labelOf[side]}</legend>
      <Choice
        label={prefix + 'transport mode'}
        value={value.mode}
        options={modes}
        onChange={(mode) => update({ ...blank(mode), time: value.time })}
      />
      <NumberInput
        label={prefix + 'distance (km)'}
        value={value.distance}
        max={1000}
        update={(distance) => update({ ...value, distance, routed: false })}
      />
      <NumberInput
        label={prefix + 'duration (minutes)'}
        value={value.duration}
        max={720}
        update={(duration) => update({ ...value, duration, routed: false })}
      />
      <NumberInput
        label={prefix + 'occupants'}
        value={value.people}
        min={1}
        max={value.mode === 'car' ? 9 : 200}
        integer
        update={(people) => update({ ...value, people })}
      />
      <label className="household-field">
        {prefix}departure (IST)
        <input
          type="time"
          value={value.time}
          onChange={(event) => update({ ...value, time: event.target.value })}
        />
      </label>
      <NumberInput
        label={prefix + 'outdoor minutes from departure'}
        value={value.outdoor}
        max={720}
        integer
        update={(outdoor) => update({ ...value, outdoor })}
      />
      <Choice
        label={prefix + 'convenience'}
        value={value.convenience}
        options={convenience}
        onChange={(choice) => update({ ...value, convenience: choice })}
      />
      <p>
        {value.routed
          ? 'HeiGIT route estimate · OpenStreetMap data'
          : 'Manually entered trip assumptions'}
      </p>
      {value.mode === 'bus' && (
        <p>
          The bus factor already includes average occupancy. Your entered number describes the trip.
        </p>
      )}
      {value.mode === 'other_transit' && (
        <p>No verified transit factor is available for this mode.</p>
      )}
    </fieldset>
  );
}

function parsedTrip(draft: Draft) {
  return Trip.safeParse({
    mode: draft.mode,
    distanceKm: numeric(draft.distance),
    durationMinutes: numeric(draft.duration),
    occupancy: numeric(draft.people),
    convenience: draft.convenience,
    outdoorMinutes: draft.outdoor ? numeric(draft.outdoor) : null,
  });
}

export function Commute({
  activeModes = false,
  showRouting = true,
}: {
  activeModes?: boolean;
  showRouting?: boolean;
}) {
  const [before, setBefore] = useState(() => blank('car'));
  const [after, setAfter] = useState(() => blank(activeModes ? 'walk' : 'bus'));
  const [assumption, setAssumption] = useState(false);
  const [date, setDate] = useState(() => indiaDay(Date.now()));
  const [city, setCity] = useState('');
  const weather = useTransportForecast(city);
  const a = parsedTrip(before);
  const b = parsedTrip(after);
  const numbers = (field: 'distanceKm' | 'durationMinutes') => ({
    before: a.success ? a.data[field] : null,
    after: b.success ? b.data[field] : null,
  });
  const emissions = {
    before: a.success ? tripEmissions(a.data, assumption) : null,
    after: b.success ? tripEmissions(b.data, assumption) : null,
  };
  const aProxy = a.success
    ? outdoorScenario(weather.rows, istStart(date, before.time), a.data.outdoorMinutes, weather.now)
    : null;
  const bProxy = b.success
    ? outdoorScenario(weather.rows, istStart(date, after.time), b.data.outdoorMinutes, weather.now)
    : null;
  const exposure = { before: aProxy?.value ?? null, after: bProxy?.value ?? null };
  const evidence = aProxy?.evidence[0] ?? bProxy?.evidence[0];
  function applyRoute(side: 'before' | 'after', route: RouteRow) {
    const update = side === 'before' ? setBefore : setAfter;
    update((previous) => ({
      ...blank(route.mode),
      time: previous.time,
      distance: String(Number(route.distanceKm.toFixed(3))),
      duration: String(Number(route.durationMinutes.toFixed(2))),
      routed: true,
    }));
  }
  return (
    <>
      <section className="panel">
        <h2>Compare one-way trips</h2>
        <p>
          Choose two modes or compare the same mode with different occupancy. Bus and other public
          transport use your distance, journey time, and occupancy because no verified local transit
          feed is configured.
        </p>
        <label className="consent-check">
          <input
            type="checkbox"
            checked={assumption}
            onChange={(event) => setAssumption(event.target.checked)}
          />{' '}
          Use UK 2026 reference factors as illustrative proxies for an average petrol car and local
          bus.
        </label>
        <label className="household-field">
          Travel date (IST)
          <input
            type="date"
            value={date}
            min={indiaDay(weather.now)}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <ForecastInput
          city={city}
          load={(value) => {
            if (value === city) weather.refresh();
            else setCity(value);
          }}
        />
        <ForecastState data={weather} city={city} />
      </section>
      {showRouting && <Routing onApplyRoute={applyRoute} />}
      <div className="scenario-grid">
        <TripEditor side="before" value={before} update={setBefore} />
        <TripEditor side="after" value={after} update={setAfter} />
      </div>
      {(!a.success || !b.success) && (
        <p role="status">
          For each trip, enter distance, duration, and occupancy. Outdoor minutes are optional and
          cannot exceed the trip duration.
        </p>
      )}
      <section className="panel">
        <h2>Trip comparison</h2>
        <p>
          {modes[before.mode]} ({convenience[before.convenience]}) → {modes[after.mode]} (
          {convenience[after.convenience]}). Convenience is your assessment.
        </p>
        <div className="scenario-grid">
          <ComparisonChart title="Travel distance" unit="km" values={numbers('distanceKm')} />
          <ComparisonChart
            title="Estimated travel duration"
            unit="min"
            values={numbers('durationMinutes')}
          />
          <ComparisonChart
            title="Operational emissions per traveller"
            unit="kg CO₂e"
            values={emissions}
          />
          <ComparisonChart
            title="Regional outdoor PM2.5 exposure proxy"
            unit="µg·h/m³"
            values={exposure}
          />
        </div>
        {evidence && (
          <p>
            <span>{evidence.attribution}</span> · Regional forecast retrieved{' '}
            {localTime(evidence.retrievedAt, 'Asia/Kolkata')} IST
            {evidence.cacheStatus === 'cached' ? ' · Cached' : ''}.
          </p>
        )}
        <p>
          Exposure covers the entered outdoor minutes from departure, using a single regional model
          grid. It excludes cabin conditions and cannot estimate roadside concentrations. Forecast
          uncertainty is not quantified.
        </p>
        <p>
          Human-powered walking and cycling have zero direct transport emissions within this
          operational boundary. Manufacturing, food, fuel supply and infrastructure are excluded.
        </p>
        {assumption && (
          <details>
            <summary>Emission factors, scope and assumptions</summary>
            <ul>
              {Object.values(emissionFactors).map((factor) => (
                <li key={factor.id}>
                  <span>{factor.id}</span> · {factor.year} · {factor.region} · {factor.value}{' '}
                  {factor.unit}. {factor.boundary} {factor.occupancy}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <ScenarioExplanation
        key={JSON.stringify([emissions, exposure])}
        emissions={emissions}
        exposure={exposure}
        coverage={aProxy && bProxy ? 'one_trip' : 'unavailable'}
      />
    </>
  );
}
