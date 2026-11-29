import { useLanguage } from '../locale-core';
import { useState } from 'react';
import {
  Activity,
  emissionFactors,
  indiaDay,
  minuteOfDay,
  planDay,
  tripEmissions,
  type Activity as Entry,
  type Member,
  type Sample,
} from '@aerosathi/contracts';
import { LoadingSkeleton, SelectField } from '../components';
import { localTime } from '../environment/api';
import { Assistant } from '../assistant/Assistant';
import { activityLabels, ageLabels, sensitivityLabels } from '../household/copy';
import { Choice } from '../household/Fields';
import { useLocalProfiles, usePlanningArea, usePlanningClock } from './data';

const empty: Sample[] = [];
const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60].map((value) => String(value).padStart(2, '0')).join(':');
const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
type Draft = Pick<Entry, 'kind' | 'start' | 'durationMinutes'>;

function Timeline({ city, activities }: { city: string; activities: Entry[] }) {
  const { t } = useLanguage();
  const now = usePlanningClock();
  const [date, setDate] = useState(() => indiaDay(Date.now()));
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loaded, setLoaded] = useState(false);
  const data = usePlanningArea(loaded ? city : '', 'forecast');
  const evaluateAt = Math.max(now, data.air.dataUpdatedAt, data.weather.dataUpdatedAt);
  const air = data.air.isError ? empty : (data.air.data?.data ?? empty);
  const weather = data.weather.isError ? empty : (data.weather.data?.data ?? empty);
  const plan = planDay(date, activities, air, weather, evaluateAt);
  function refresh() {
    if (loaded) data.refresh();
    else setLoaded(true);
  }
  return (
    <section className="panel">
      <h2>{t('Daily timeline')}</h2>
      <p>
        Times are in India Standard Time. Changes are draft-only and saved commitments stay intact.
      </p>
      <div className="row">
        <label className="household-field">
          Planning date
          <input
            type="date"
            value={date}
            min={indiaDay(now)}
            max={indiaDay(now + 2 * 86_400_000)}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value);
            }}
          />
        </label>
        <button className="button" type="button" disabled={data.pending} onClick={refresh}>
          {loaded ? 'Refresh forecasts' : 'Load forecasts for ' + city}
        </button>
      </div>
      {data.pending && <LoadingSkeleton label="Loading pollution and weather forecasts" />}
      {data.missingLocation && (
        <p role="status">The city could not be matched to an Indian forecast location.</p>
      )}
      {data.broken && (
        <p className="dashboard-banner" role="status">
          A forecast provider is unavailable. Time recommendations require fresh pollution and
          weather data.
        </p>
      )}
      {loaded &&
        !data.pending &&
        !data.broken &&
        !data.missingLocation &&
        (!plan.hasPollution || !plan.hasWeather) && (
          <p className="dashboard-banner" role="status">
            Fresh hourly pollution or precipitation data is missing. No lower-pollution times are
            suggested.
          </p>
        )}
      {plan.schedule.length === 0 && (
        <p>
          No saved activities for this date. Add work, school, exercise, or other activities in{' '}
          <a href="/my-family">My Family</a>.
        </p>
      )}
      <ol className="routine-timeline">
        {plan.schedule.map(({ activity, index, carry, start }) => {
          const key = date + ':' + index;
          const draft = drafts[key];
          const choices = !carry && !data.pending ? plan.suggestions(activity, index) : [];
          const baseline =
            activity.kind === 'exercise' && !carry
              ? plan.compare(start, activity.durationMinutes)
              : null;
          const parsedDraft = draft ? Activity.safeParse({ ...activity, ...draft }) : null;
          const draftStart = draft ? minuteOfDay(draft.start) : NaN;
          const overlapsDraft =
            draft &&
            (plan.overlaps(draftStart, draft.durationMinutes, index) ||
              Object.entries(drafts).some(
                ([otherKey, other]) =>
                  otherKey !== key &&
                  otherKey.startsWith(date + ':') &&
                  draftStart < minuteOfDay(other.start) + other.durationMinutes &&
                  draftStart + draft.durationMinutes > minuteOfDay(other.start),
              ));
          const estimate =
            !overlapsDraft &&
            parsedDraft?.success &&
            draft &&
            draft.kind === 'exercise' &&
            draftStart + draft.durationMinutes <= 1440
              ? plan.compare(draftStart, draft.durationMinutes)
              : null;
          const row = (baseline?.evidence ?? choices[0]?.estimate.evidence)?.[0];
          return (
            <li key={key + ':' + carry} className="routine-event">
              <h3>
                {carry ? 'Continued from yesterday' : clock(start)} ·{' '}
                {activityLabels[activity.kind]}
              </h3>
              <p>
                Original: {activity.durationMinutes} min ·{' '}
                {activity.flexibility === 'fixed' || carry ? 'Fixed on this timeline' : 'Flexible'}
              </p>
              {activity.kind === 'exercise' && !carry && (
                <p>
                  Original outdoor PM2.5 proxy:{' '}
                  {baseline
                    ? formatted.format(baseline.value) + ' ' + baseline.unit
                    : 'Unavailable'}
                </p>
              )}
              {row && (
                <p className="small">
                  <span>{row.attribution}</span> · Regional model forecast · Retrieved{' '}
                  {localTime(row.retrievedAt, 'Asia/Kolkata')} IST
                  {row.cacheStatus === 'cached' ? ' · Cached' : ''}
                </p>
              )}
              {activity.flexibility === 'flexible' && !carry && (
                <>
                  {choices.length ? (
                    <ul className="routine-alternatives">
                      {choices.map((choice) => (
                        <li key={choice.period}>
                          <strong>
                            {t(choice.period)} · {clock(choice.start)}
                          </strong>
                          <p>
                            {formatted.format(choice.estimate.value)} vs{' '}
                            {formatted.format(choice.baseline.value)} {choice.estimate.unit} for the
                            original duration. The model indicates a lower PM2.5 proxy and no rain
                            in the covered period.
                          </p>
                          <button
                            type="button"
                            className="button"
                            onClick={() =>
                              setDrafts((previous) => ({
                                ...previous,
                                [key]: {
                                  kind: activity.kind,
                                  start: clock(choice.start),
                                  durationMinutes: activity.durationMinutes,
                                },
                              }))
                            }
                          >
                            Use {choice.period.toLowerCase()} draft
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    loaded &&
                    activity.kind === 'exercise' &&
                    !data.pending && (
                      <p>
                        No supported lower-pollution time for this activity. Consider reducing,
                        postponing, or choosing an indoor alternative if pollution remains elevated.
                      </p>
                    )
                  )}
                  {!draft ? (
                    <button
                      className="button"
                      type="button"
                      onClick={() =>
                        setDrafts((previous) => ({
                          ...previous,
                          [key]: {
                            start: activity.start,
                            kind: activity.kind,
                            durationMinutes: activity.durationMinutes,
                          },
                        }))
                      }
                    >
                      Edit draft alternative
                    </button>
                  ) : (
                    <>
                      <div className="household-grid">
                        <Choice
                          label="Draft activity"
                          value={draft.kind}
                          options={activityLabels}
                          onChange={(kind) =>
                            setDrafts((previous) => ({ ...previous, [key]: { ...draft, kind } }))
                          }
                        />
                        <label className="household-field">
                          Draft start
                          <input
                            type="time"
                            value={draft.start}
                            onChange={(event) =>
                              setDrafts((previous) => ({
                                ...previous,
                                [key]: { ...draft, start: event.target.value },
                              }))
                            }
                          />
                        </label>
                        <label className="household-field">
                          Draft duration (minutes)
                          <input
                            type="number"
                            min="5"
                            max="1440"
                            value={draft.durationMinutes || ''}
                            onChange={(event) =>
                              setDrafts((previous) => ({
                                ...previous,
                                [key]: {
                                  ...draft,
                                  durationMinutes: event.target.valueAsNumber || 0,
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                      {!parsedDraft?.success || draftStart + draft.durationMinutes > 1440 ? (
                        <p role="status">
                          Enter a valid draft time and duration within the selected day.
                        </p>
                      ) : overlapsDraft ? (
                        <p role="status">
                          This draft overlaps another activity. Choose another time.
                        </p>
                      ) : (
                        <p>
                          Draft outdoor PM2.5 proxy:{' '}
                          {estimate
                            ? formatted.format(estimate.value) + ' ' + estimate.unit
                            : 'Unavailable'}
                          .
                          {estimate && !plan.rainKnown(draftStart, draft.durationMinutes)
                            ? ' Dry weather is not confirmed for this draft.'
                            : ''}
                        </p>
                      )}
                      <button
                        type="button"
                        className="button"
                        onClick={() =>
                          setDrafts((previous) => {
                            const next = { ...previous };
                            delete next[key];
                            return next;
                          })
                        }
                      >
                        Discard draft
                      </button>
                    </>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p>
        PM2.5 proxy sums hourly outdoor model concentration × time. It is not inhaled dose. A lower
        value does not establish safe conditions.
      </p>
      <p>
        Changing exercise time alone does not demonstrate an emissions reduction. Consider a nearby
        activity or a shared trip when feasible; emissions savings are unquantified.
      </p>
    </section>
  );
}

function CommuteOptimization({ member }: { member: Member }) {
  if (member.commuteMode === 'none' || member.distanceKm === null) return null;
  const roundTripKm = member.distanceKm * 2;
  const mappedMode =
    member.commuteMode === 'public_transit'
      ? 'bus'
      : member.commuteMode === 'walk' ||
          member.commuteMode === 'cycle' ||
          member.commuteMode === 'car'
        ? member.commuteMode
        : null;
  const currentEmissions = mappedMode
    ? tripEmissions(
        {
          mode: mappedMode,
          distanceKm: roundTripKm,
          durationMinutes: 60,
          occupancy: 1,
          convenience: 'unspecified',
          outdoorMinutes: null,
        },
        true,
      )
    : null;
  const busEmissions = tripEmissions(
    {
      mode: 'bus',
      distanceKm: roundTripKm,
      durationMinutes: 60,
      occupancy: 1,
      convenience: 'unspecified',
      outdoorMinutes: null,
    },
    true,
  );
  return (
    <section className="panel" aria-label="Daily commute carbon context">
      <h3>Daily commute emissions context</h3>
      <p>
        Round-trip distance: <strong>{formatted.format(roundTripKm)} km</strong> (mode:{' '}
        {member.commuteMode.replace('_', ' ')}).
      </p>
      {currentEmissions !== null ? (
        <p>
          Estimated round-trip operational proxy:{' '}
          <strong>{formatted.format(currentEmissions)} kg CO2e</strong> (estimated ·{' '}
          {mappedMode === 'walk' || mappedMode === 'cycle'
            ? 'zero tailpipe emissions'
            : emissionFactors.car.region}
          ).
          {mappedMode === 'car' && busEmissions !== null && (
            <>
              {' '}
              Switching to bus proxy is estimated at{' '}
              <strong>{formatted.format(busEmissions)} kg CO2e</strong> (~
              {formatted.format(currentEmissions - busEmissions)} kg CO2e lower), though outdoor
              wait exposure depends on local conditions.
            </>
          )}
        </p>
      ) : (
        <p>
          No standard emission factor is configured for this mode. Compare specific trips and
          exposure tradeoffs in <a href="/smart-commute">Smart Commute</a>.
        </p>
      )}
      <p className="small">
        Proxy factors exclude upstream fuel and vehicle manufacture; compare outdoor exposure
        separately in <a href="/smart-commute">Smart Commute</a>.
      </p>
    </section>
  );
}

export function Routine() {
  const { t } = useLanguage();
  const households = useLocalProfiles();
  const [profileId, setProfile] = useState('');
  const [memberId, setMember] = useState('0');
  const profile =
    households?.profiles.find((item) => item.id === profileId) ?? households?.profiles[0];
  const member = profile?.members[Number(memberId)];
  return (
    <>
      {!households && <LoadingSkeleton label="Loading local household schedules" />}
      {households?.unavailable && (
        <p role="alert">The browser could not read saved household profiles.</p>
      )}
      {profile && (
        <section className="panel">
          <h2>{t('Choose a member')}</h2>
          <div className="row">
            <SelectField
              label="Routine household"
              value={profile.id}
              onChange={(event) => {
                setProfile(event.target.value);
                setMember('0');
              }}
            >
              {households?.profiles.map((item, i) => (
                <option key={item.id} value={item.id}>
                  Household {i + 1} · {item.city}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Routine member"
              value={memberId}
              onChange={(event) => setMember(event.target.value)}
            >
              {profile.members.map((item, i) => (
                <option key={i} value={i}>
                  Member {i + 1} · {ageLabels[item.ageGroup]}
                </option>
              ))}
            </SelectField>
          </div>
          {member && (
            <p>
              {sensitivityLabels[member.sensitivity]}.{' '}
              {member.sensitivity === 'extra_caution' || member.ageGroup !== 'adult'
                ? 'Keep a backup option and check current conditions before leaving.'
                : 'Compare the forecast and check conditions before leaving.'}
            </p>
          )}
        </section>
      )}
      {households && !profile && (
        <section className="panel">
          <h2>{t('No saved routine')}</h2>
          <p>
            Create a household and add activities in <a href="/my-family">My Family</a>.
          </p>
        </section>
      )}
      {profile && member && (
        <>
          <CommuteOptimization member={member} />
          <Timeline
            key={profile.id + ':' + memberId}
            city={profile.city}
            activities={member.activities}
          />
        </>
      )}
      <details className="panel">
        <summary>Get a grounded AI explanation for your routine</summary>
        <Assistant
          key={profile ? profile.id + ':' + profile.city : 'general'}
          initialMode="daily-plan"
          initialCity={profile?.city ?? ''}
        />
      </details>
    </>
  );
}
