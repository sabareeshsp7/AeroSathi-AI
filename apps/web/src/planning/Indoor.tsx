import { useLanguage } from '../locale-core';
import { useState, type FormEvent } from 'react';
import {
  HouseholdBasics,
  indoorGuidance,
  indoorMeasurement,
  indoorSources,
  purifierSizing,
  SmokeSource,
  type Home,
  type IndoorProfile,
} from '@aerosathi/contracts';
import { Assistant } from '../assistant/Assistant';
import { LoadingSkeleton, SelectField } from '../components';
import { localTime } from '../environment/api';
import { purifierLabels, smokeLabels, ventilationLabels } from '../household/copy';
import { Choice } from '../household/Fields';
import { useLocalProfiles, usePlanningArea, usePlanningClock } from './data';

const cookingLabels = {
  none: 'No cooking in this space',
  occasionally: 'Occasionally',
  daily: 'Daily',
};
const exhaustLabels = {
  ducted: 'Vents outdoors',
  recirculating: 'Recirculating hood',
  none: 'No exhaust',
  unknown: 'Unknown',
};
const emptyHome: Home = { ventilation: 'unknown', purifier: 'unknown', smokeSources: [] };
const formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

function Sizing() {
  const { t } = useLanguage();
  const [area, setArea] = useState('');
  const [height, setHeight] = useState('');
  const [changes, setChanges] = useState('4');
  const result = purifierSizing({
    areaM2: Number(area),
    ceilingM: Number(height),
    targetAch: Number(changes),
  });
  return (
    <section className="panel">
      <h2>{t('Purifier sizing calculator')}</h2>
      <p>
        Estimated clean air delivery rate (CADR) equals room volume × your target equivalent air
        changes per hour.
      </p>
      <div className="household-grid">
        <label className="household-field">
          Floor area (m²)
          <input
            type="number"
            min="0.1"
            max="1000"
            step="any"
            value={area}
            onChange={(event) => setArea(event.target.value)}
          />
        </label>
        <label className="household-field">
          Ceiling height (m)
          <input
            type="number"
            min="0.1"
            max="20"
            step="any"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
          />
        </label>
        <label className="household-field">
          Target equivalent air changes per hour
          <input
            type="number"
            min="0.1"
            max="20"
            step="any"
            value={changes}
            onChange={(event) => setChanges(event.target.value)}
          />
        </label>
      </div>
      <p>
        The starting target of 4 is an editable sizing assumption, not a health threshold or outdoor
        ventilation requirement.
      </p>
      {result ? (
        <output className="dashboard-banner" aria-live="polite">
          Room volume {formatter.format(result.volumeM3)} m³ · Calculated particle CADR{' '}
          {formatter.format(result.flowM3h)} m³/h ({formatter.format(result.flowCfm)} cfm)
        </output>
      ) : (
        <p role="status">
          Enter positive room dimensions and a target within the displayed input limits.
        </p>
      )}
      <p>
        This calculation assumes a well-mixed room and the purifier’s rated airflow at the chosen
        speed. Leakage, airflow, filter condition and fan speed affect actual performance. This is
        not a measurement.
      </p>
      <span>{indoorSources.filtration.title}</span>
    </section>
  );
}

function Sensor() {
  const { t } = useLanguage();
  const now = usePlanningClock();
  const [value, setValue] = useState('');
  const [time, setTime] = useState('');
  const timestamp = Date.parse(time ? time + '+05:30' : '');
  const reading =
    value.trim() && Number.isFinite(timestamp)
      ? indoorMeasurement(
          { pm25: Number(value), measuredAt: new Date(timestamp).toISOString() },
          now,
        )
      : null;
  return (
    <section className="panel">
      <h2>{t('Optional indoor sensor reading')}</h2>
      <div className="household-grid">
        <label className="household-field">
          Indoor sensor PM2.5 (µg/m³)
          <input
            type="number"
            min="0"
            max="10000"
            step="any"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <label className="household-field">
          Measured at (IST)
          <input
            type="datetime-local"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
      </div>
      {reading ? (
        <p role="status">
          {reading.pm25} µg/m³ · {reading.dataType} ·{' '}
          {localTime(reading.measuredAt, 'Asia/Kolkata')} IST
          {reading.stale ? ' · Older reading' : ''}
        </p>
      ) : (
        <p>
          {value || time
            ? 'Enter a valid reading and a measurement time that is not in the future.'
            : 'No indoor measurement provided.'}
        </p>
      )}
      <p>
        Entries stay in this page session. One sensor value represents its own location and time.
        Indoor AQI is not calculated.
      </p>
    </section>
  );
}

function HomeGuidance({ initial, initialCity }: { initial: Home; initialCity: string }) {
  const { t } = useLanguage();
  const now = usePlanningClock();
  const [home, setHome] = useState(initial);
  const [cooking, setCooking] = useState<IndoorProfile['cooking']>('none');
  const [exhaust, setExhaust] = useState<IndoorProfile['exhaust']>('unknown');
  const [occupancy, setOccupancy] = useState('1');
  const [severeAdvisory, setSevere] = useState(false);
  const [city, setCity] = useState(initialCity);
  const [lookup, setLookup] = useState('');
  const [cityError, setCityError] = useState(false);
  const data = usePlanningArea(lookup, 'current');
  const response = data.broken ? undefined : data.outdoor.data;
  const outdoor = response?.data.find(
    (row) =>
      row.aqiStandard === 'US' &&
      row.dataType === 'estimated' &&
      !row.missing &&
      row.freshness === 'recent' &&
      row.value !== null &&
      Math.max(now, data.outdoor.dataUpdatedAt) - Date.parse(row.timestamp) <= 7_200_000,
  );
  const guidance = indoorGuidance({
    ...home,
    cooking,
    exhaust,
    occupancy: Number(occupancy),
    severeAdvisory,
    outdoor:
      outdoor?.value != null && outdoor.value > 150
        ? 'elevated_model'
        : response?.mode === 'estimated' || response?.mode === 'observed'
          ? 'regional_context'
          : 'unavailable',
  });

  function checkOutdoor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = HouseholdBasics.shape.city.safeParse(city);
    setCityError(!result.success);
    if (!result.success) {
      setLookup('');
      return;
    }
    if (lookup === result.data) data.refresh();
    else setLookup(result.data);
  }
  return (
    <>
      <section className="panel">
        <h2>{t('Home conditions')}</h2>
        <p>
          Use household details as a starting point. Changes, room inputs and sensor readings stay
          in this page session.
        </p>
        <div className="household-grid">
          <Choice
            label="Ventilation options"
            value={home.ventilation}
            options={ventilationLabels}
            onChange={(ventilation) => setHome({ ...home, ventilation })}
          />
          <Choice
            label="Air purifier availability"
            value={home.purifier}
            options={purifierLabels}
            onChange={(purifier) => setHome({ ...home, purifier })}
          />
          <Choice
            label="Cooking frequency"
            value={cooking}
            options={cookingLabels}
            onChange={setCooking}
          />
          <Choice
            label="Cooking exhaust type"
            value={exhaust}
            options={exhaustLabels}
            onChange={setExhaust}
          />
          <label className="household-field">
            Typical room occupancy
            <input
              type="number"
              min="1"
              max="50"
              value={occupancy}
              onChange={(event) => setOccupancy(event.target.value)}
            />
          </label>
        </div>
        <fieldset className="household-checklist">
          <legend>Indoor smoke sources</legend>
          {SmokeSource.options.map((source) => (
            <label key={source}>
              <input
                type="checkbox"
                checked={home.smokeSources.includes(source)}
                onChange={(event) =>
                  setHome({
                    ...home,
                    smokeSources: event.target.checked
                      ? [...home.smokeSources, source]
                      : home.smokeSources.filter((item) => item !== source),
                  })
                }
              />{' '}
              {smokeLabels[source]}
            </label>
          ))}
        </fieldset>
        <label className="consent-check">
          <input
            type="checkbox"
            checked={severeAdvisory}
            onChange={(event) => setSevere(event.target.checked)}
          />{' '}
          An official severe pollution or smoke advisory is in effect here
        </label>
        {Number(occupancy) > 1 && (
          <p>
            For shared rooms, check how to maintain required ventilation and avoid overheating if
            you reduce outside-air intake during smoke.
          </p>
        )}
      </section>
      <section className="panel">
        <h2>{t('Outdoor context for ventilation')}</h2>
        <form className="row" onSubmit={checkOutdoor}>
          <label className="household-field">
            Outdoor city
            <input
              required
              maxLength={80}
              value={city}
              onChange={(event) => setCity(event.target.value)}
            />
          </label>
          <button className="button" type="submit" disabled={data.pending}>
            Check outdoor conditions
          </button>
        </form>
        {cityError && <p role="alert">Enter an Indian city name without an address.</p>}
        {data.pending && <LoadingSkeleton label="Checking outdoor air data" />}
        {(data.broken ||
          data.missingLocation ||
          response?.mode === 'unavailable' ||
          response?.mode === 'stale') && (
          <p role="status">
            Recent outdoor conditions are unavailable for {lookup}. Check a current local bulletin
            before changing ventilation.
          </p>
        )}
        {outdoor && (
          <p>
            {lookup} · US AQI regional model estimate {outdoor.value} ·{' '}
            {localTime(outdoor.timestamp, 'Asia/Kolkata')} IST
            {outdoor.cacheStatus === 'cached' ? ' · Cached' : ''} ·{' '}
            <span>{outdoor.attribution}</span>
          </p>
        )}
        {response?.mode === 'observed' && (
          <p>
            {lookup} · Outdoor station observations are available. See the{' '}
            <a href="/dashboard">environmental dashboard</a> for their units, time and source.
          </p>
        )}
        <p>
          Outdoor conditions provide context only. They do not measure indoor pollution or establish
          a suitable window-opening time.
        </p>
      </section>
      <section className="panel">
        <h2>{t('Indoor recommendations')}</h2>
        {!guidance.length ? (
          <p role="alert">Enter a room occupancy between 1 and 50 to review recommendations.</p>
        ) : (
          <div className="indoor-guidance">
            {guidance.map((item) => (
              <article key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <span>{indoorSources[item.source].title}</span>
              </article>
            ))}
          </div>
        )}
      </section>
      <Sizing />
      <Sensor />
      <details className="panel">
        <summary>Get a grounded AI explanation about indoor air</summary>
        <Assistant
          key={lookup || initialCity}
          initialMode="indoor-guidance"
          initialCity={lookup || initialCity}
        />
      </details>
    </>
  );
}

export function Indoor() {
  const { t } = useLanguage();
  const profiles = useLocalProfiles();
  const [selected, setSelected] = useState('');
  const profile = profiles?.profiles.find((item) => item.id === selected);
  return (
    <>
      <section className="panel">
        <h2>{t('Indoor air planner')}</h2>
        <SelectField
          label="Use saved home details"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Enter details manually</option>
          {profiles?.profiles.map((item, i) => (
            <option key={item.id} value={item.id}>
              Household {i + 1} · {item.city}
            </option>
          ))}
        </SelectField>
        {profiles?.unavailable && (
          <p role="status">Saved profiles are unavailable. You can enter home details manually.</p>
        )}
      </section>
      <HomeGuidance
        key={profile?.id ?? 'manual'}
        initial={profile?.home ?? emptyHome}
        initialCity={profile?.city ?? ''}
      />
    </>
  );
}
