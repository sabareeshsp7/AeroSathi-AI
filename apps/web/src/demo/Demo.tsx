import { useState } from 'react';
import { change, indoorSources, outdoorExposureProxy, tripEmissions } from '@aerosathi/contracts';
import { PageHeader, SelectField } from '../components';
import { ComparisonChart } from '../transport/Compare';

const scenarios = {
  Delhi: { morning: 120, afternoon: 75 },
  Bengaluru: { morning: 55, afternoon: 35 },
};

export function Demo() {
  const [city, setCity] = useState<keyof typeof scenarios>('Delhi');
  const [minutes, setMinutes] = useState(30);
  const [household, setHousehold] = useState('adult');
  const [occupants, setOccupants] = useState(2);
  const assumption = scenarios[city];
  const exposure = {
    before: outdoorExposureProxy(assumption.morning, 'µg/m³', minutes)?.value ?? null,
    after: outdoorExposureProxy(assumption.afternoon, 'µg/m³', minutes)?.value ?? null,
  };
  const trip = {
    mode: 'car',
    distanceKm: 8,
    durationMinutes: 30,
    outdoorMinutes: null,
    convenience: 'unspecified',
  };
  const emissions = {
    before: tripEmissions({ ...trip, occupancy: 1 }, true),
    after: tripEmissions({ ...trip, occupancy: occupants }, true),
  };
  const delta = change(emissions.before, emissions.after);
  return (
    <main id="main" tabIndex={-1} className="landing">
      <nav className="row" aria-label="Demo navigation">
        <a href="/">AeroSathi AI</a>
        <a href="/dashboard">Open the live-data dashboard</a>
      </nav>
      <PageHeader
        title="Demo mode · illustrative data"
        description="This self-contained walkthrough uses fictional pollution inputs. It can run with the external APIs unavailable."
      />
      <p className="dashboard-banner" role="status">
        All pollution numbers on this page are fictional. There are no live station readings,
        forecasts, or AI outputs in this demo.
      </p>
      <section className="panel">
        <h2>Compare two sample activity windows</h2>
        <div className="row">
          <SelectField
            label="Example city"
            value={city}
            onChange={(event) => setCity(event.target.value as keyof typeof scenarios)}
          >
            <option>Delhi</option>
            <option>Bengaluru</option>
          </SelectField>
          <SelectField
            label="Example household"
            value={household}
            onChange={(event) => setHousehold(event.target.value)}
          >
            <option value="adult">Adults</option>
            <option value="child">Includes a child</option>
            <option value="senior">Includes an older adult</option>
          </SelectField>
        </div>
        <p>
          Fictional PM2.5 concentration for the exercise example in {city}: {assumption.morning}{' '}
          µg/m³ in the morning and {assumption.afternoon} µg/m³ in the afternoon.
        </p>
        <label className="household-field">
          Activity duration in minutes
          <input
            type="range"
            min="5"
            max="60"
            step="5"
            value={minutes}
            onChange={(event) => setMinutes(event.target.valueAsNumber)}
          />
          <output>{minutes} minutes</output>
        </label>
        <ComparisonChart
          title="Illustrative outdoor PM2.5 concentration–time"
          unit="µg·h/m³"
          values={exposure}
        />
        <p>
          Rule-based walkthrough:{' '}
          {household === 'adult'
            ? 'Keep fixed commitments and compare timing for flexible activities.'
            : 'Consider an indoor alternative for strenuous activity when local guidance calls for extra caution.'}{' '}
          Check real local conditions before changing plans.
        </p>
      </section>
      <section className="panel">
        <h2>Compare a solo trip and a shared trip</h2>
        <p>Both scenarios use an assumed 8 km petrol car trip and the UK 2026 operational proxy.</p>
        <SelectField
          label="People in the shared car"
          value={occupants}
          onChange={(event) => setOccupants(Number(event.target.value))}
        >
          <option value={2}>2</option>
          <option value={3}>3</option>
          <option value={4}>4</option>
        </SelectField>
        <ComparisonChart
          title="Illustrative trip emissions per traveller"
          unit="kg CO₂e"
          values={emissions}
        />
        <p>
          Estimated reduction per traveller: {delta ? Math.round(-(delta.percent ?? 0)) : 0}% for
          this scenario. Compare outdoor exposure separately.
        </p>
        <span>UK emission factor and scope</span>
      </section>
      <section className="panel">
        <h2>Indoor guidance example</h2>
        <p>
          Reduce avoidable indoor smoke first. Consider suitable exhaust, ventilation and particle
          filtration according to local conditions. A measured indoor reading requires a sensor.
        </p>
        <span>{indoorSources.sourceControl.title}</span>
      </section>
    </main>
  );
}
