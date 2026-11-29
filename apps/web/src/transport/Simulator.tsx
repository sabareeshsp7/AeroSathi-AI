import { useState } from 'react';
import { indiaDay, outdoorScenario, pairedWeek, type Sample } from '@aerosathi/contracts';
import { Choice } from '../household/Fields';
import { localTime } from '../environment/api';
import { ComparisonChart, ScenarioExplanation } from './Compare';
import { Commute } from './Commute';
import { ForecastInput, ForecastState, NumberInput } from './Inputs';
import { istStart, numeric, useTransportForecast } from './data';

const scenarios = {
  exercise: 'Change outdoor exercise timing',
  duration: 'Reduce outdoor activity duration',
  shared: 'Compare personal vehicle and shared transportation',
  modes: 'Compare walking, cycling, and motorized commuting',
  flexible: 'Shift a flexible daily activity',
  weekly: 'Compare weekly outdoor routines',
};
type Scenario = keyof typeof scenarios;

function Outdoor({ scenario }: { scenario: Exclude<Scenario, 'shared' | 'modes'> }) {
  const [city, setCity] = useState('');
  const forecast = useTransportForecast(city);
  const [date, setDate] = useState(() => indiaDay(Date.now()));
  const [beforeTime, setBeforeTime] = useState('');
  const [afterTime, setAfterTime] = useState('');
  const [beforeMinutes, setBeforeMinutes] = useState('');
  const [afterMinutes, setAfterMinutes] = useState('');
  const reduce = scenario === 'duration';
  const weekly = scenario === 'weekly';
  const minutesA = numeric(beforeMinutes);
  const minutesB =
    scenario === 'exercise' || scenario === 'flexible' ? minutesA : numeric(afterMinutes);
  const timeA = istStart(date, beforeTime);
  const timeB = istStart(date, reduce ? beforeTime : afterTime);
  const invalidLength = reduce && minutesB > minutesA;
  let exposure: { before: number | null; after: number | null } = { before: null, after: null };
  let evidence: Sample | undefined;
  let coverage = 0;
  if (!invalidLength) {
    if (weekly) {
      const week = pairedWeek(
        forecast.rows,
        { start: timeA, minutes: minutesA },
        { start: timeB, minutes: minutesB },
        forecast.now,
        7,
      );
      exposure = { before: week.baseline, after: week.alternative };
      coverage = week.covered;
      evidence = week.source;
    } else {
      const before = outdoorScenario(forecast.rows, timeA, minutesA, forecast.now);
      const after = outdoorScenario(forecast.rows, timeB, minutesB, forecast.now);
      exposure = { before: before?.value ?? null, after: after?.value ?? null };
      evidence = before?.evidence[0] ?? after?.evidence[0];
      coverage = before && after ? 1 : 0;
    }
  }
  const emissions = { before: null, after: null };
  return (
    <>
      <section className="panel">
        <h2>{scenarios[scenario]}</h2>
        <p>
          {weekly
            ? 'Enter two repeating daily alternatives. The comparison sums only days with valid forecast coverage for both alternatives.'
            : reduce
              ? 'Keep the start time and compare a shorter outdoor duration.'
              : 'Keep the activity duration and compare two start times. Move flexible activities only after checking your commitments.'}
        </p>
        <ForecastInput
          city={city}
          load={(value) => {
            if (value === city) forecast.refresh();
            else setCity(value);
          }}
        />
        <ForecastState data={forecast} city={city} />
        <div className="household-grid">
          <label className="household-field">
            {weekly ? 'First day (IST)' : 'Activity date (IST)'}
            <input
              type="date"
              value={date}
              min={indiaDay(forecast.now)}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className="household-field">
            Before start (IST)
            <input
              type="time"
              value={beforeTime}
              onChange={(event) => setBeforeTime(event.target.value)}
            />
          </label>
          {!reduce && (
            <label className="household-field">
              After start (IST)
              <input
                type="time"
                value={afterTime}
                onChange={(event) => setAfterTime(event.target.value)}
              />
            </label>
          )}
          <NumberInput
            label="Before outdoor minutes"
            value={beforeMinutes}
            update={setBeforeMinutes}
            max={1440}
            integer
          />
          {(reduce || weekly) && (
            <NumberInput
              label="After outdoor minutes"
              value={afterMinutes}
              update={setAfterMinutes}
              max={1440}
              integer
            />
          )}
        </div>
        {invalidLength && (
          <p role="alert">Enter an after duration no longer than the original duration.</p>
        )}
      </section>
      <section className="panel">
        <h2>Before and after</h2>
        {weekly && (
          <p role="status">
            Forecast coverage: {coverage} of 7 paired days. Missing days are excluded. No full-week
            projection is made.
          </p>
        )}
        <ComparisonChart
          title={
            weekly ? 'PM2.5 proxy over covered days only' : 'Outdoor PM2.5 concentration-time proxy'
          }
          unit="µg·h/m³"
          values={exposure}
        />
        {evidence && (
          <p>
            <span>{evidence.attribution}</span> · Regional forecast retrieved{' '}
            {localTime(evidence.retrievedAt, 'Asia/Kolkata')} IST
            {evidence.cacheStatus === 'cached' ? ' · Cached' : ''}.
          </p>
        )}
        <p>
          A lower proxy means less estimated outdoor concentration × time under the scenario. It
          does not establish safe conditions or measure inhaled dose. Forecast uncertainty is
          unknown.
        </p>
        <p>
          Emissions change is unavailable for timing and duration alone. Compare transport modes to
          estimate trip emissions.
        </p>
      </section>
      <ScenarioExplanation
        key={JSON.stringify([exposure, coverage])}
        emissions={emissions}
        exposure={exposure}
        coverage={coverage ? (weekly ? 'paired_days' : 'one_trip') : 'unavailable'}
      />
    </>
  );
}

export function Simulator() {
  const [scenario, setScenario] = useState<Scenario>('exercise');
  return (
    <>
      <section className="panel">
        <h2>Choose what to change</h2>
        <p>
          Compare an original plan with one alternative. Calculations update as you edit the
          assumptions.
        </p>
        <Choice
          label="What-if scenario"
          value={scenario}
          options={scenarios}
          onChange={setScenario}
        />
      </section>
      {scenario === 'modes' || scenario === 'shared' ? (
        <Commute key={scenario} activeModes={scenario === 'modes'} showRouting={false} />
      ) : (
        <Outdoor key={scenario} scenario={scenario} />
      )}
    </>
  );
}
