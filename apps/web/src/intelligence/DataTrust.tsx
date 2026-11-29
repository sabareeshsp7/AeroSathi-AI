import { useLanguage } from '../locale-core';
import { trustSummary, type Point, type Sample } from '@aerosathi/contracts';
import { labels, localTime } from '../environment/api';

export function DataTrust({
  rows,
  point,
  now,
  timezone,
}: {
  rows: Sample[];
  point: Point;
  now: number;
  timezone: string;
}) {
  const { t } = useLanguage();
  const summary = trustSummary(rows, point, now);
  return (
    <section className="panel">
      <h2>{t('Data Trust')}</h2>
      {!summary ? (
        <p role="status">{t('No current pollutant data is available to assess.')}</p>
      ) : (
        <>
          <dl className="household-facts">
            <div>
              <dt>{t('Source')}</dt>
              <dd>{summary.first.attribution}</dd>
            </div>
            <div>
              <dt>{t('Data type')}</dt>
              <dd>
                {summary.first.dataType === 'observed'
                  ? t('Station observation')
                  : t('Regional model estimate')}
                {summary.first.cacheStatus === 'cached' ? ' · ' + t('cached') : ''}
              </dd>
            </div>
            <div>
              <dt>
                {t(summary.first.dataType === 'observed' ? 'Measurement time' : 'Model valid time')}
              </dt>
              <dd>
                {localTime(summary.first.timestamp, timezone)} ({timezone}) · {summary.ageMinutes}{' '}
                min old at assessment
                {summary.first.freshness === 'stale' || summary.ageMinutes > 120
                  ? ' · ' + t('stale')
                  : ''}
              </dd>
            </div>
            <div>
              <dt>{t('Retrieved')}</dt>
              <dd>
                {localTime(summary.first.retrievedAt, timezone)} ({timezone})
              </dd>
            </div>
            <div>
              <dt>{t('Station distance')}</dt>
              <dd>
                {summary.stationDistance === null
                  ? 'Unavailable for model data or unknown station'
                  : summary.stationDistance.toFixed(1) + ' km straight-line'}
              </dd>
            </div>
            <div>
              <dt>{t('Pollutant completeness')}</dt>
              <dd>
                {summary.available} of 6 core pollutants have a reported concentration and unit.
                {summary.missing.length > 0
                  ? ' Missing or missing units: ' +
                    summary.missing.map((name) => labels[name] ?? name).join(', ') +
                    '.'
                  : ''}
              </dd>
            </div>
          </dl>
          <p>
            Age refers to the representative reading shown. Individual pollutants may have different
            timestamps or periods. Distance and completeness do not establish neighbourhood accuracy
            or personal exposure.
          </p>
        </>
      )}
    </section>
  );
}
