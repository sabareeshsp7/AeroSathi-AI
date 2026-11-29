import type { Sample } from '@aerosathi/contracts';
import { ErrorState, LoadingSkeleton } from '../components';
import { ApiError, labels, localTime } from './api';
import { useLanguage } from '../locale-core';

type QueryState = {
  isPending: boolean;
  isError: boolean;
  data: unknown;
  error: unknown;
  refetch: () => Promise<unknown>;
};

export function PanelState({ query, label }: { query: QueryState; label: string }) {
  const { t } = useLanguage();
  if (query.isPending) return <LoadingSkeleton label={t('Loading') + ' · ' + t(label)} />;
  if (!query.isError) return null;
  const code = query.error instanceof ApiError ? query.error.code : '';
  const description =
    code === 'not_configured'
      ? 'This provider is not configured on the server.'
      : code === 'rate_limited'
        ? 'The provider has reached its request limit. Try again later.'
        : 'The API or its upstream provider could not return data.';
  return (
    <ErrorState
      title={'Unable to refresh ' + label}
      description={description + (query.data ? ' Previously retrieved data is shown.' : '')}
      {...(code === 'rate_limited' || code === 'not_configured'
        ? {}
        : { onRetry: () => void query.refetch() })}
    />
  );
}

const pollutantKeys = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3'];

export function Readings({
  data,
  timezone,
  pollutants = false,
}: {
  data: Sample[];
  timezone: string;
  pollutants?: boolean;
}) {
  const { t } = useLanguage();
  const available = data.filter((row) => !row.missing && row.value !== null && row.unit?.trim());
  const parameters = [
    ...new Set(
      pollutants
        ? [...pollutantKeys, ...available.map((row) => row.parameter)]
        : available.map((row) => row.parameter),
    ),
  ].filter((parameter) => available.some((row) => row.parameter === parameter));
  if (!parameters.length) return <p>{t('No readings returned.')}</p>;
  return (
    <div className="reading-grid">
      {parameters.map((parameter) => {
        const row = available
          .filter((row) => row.parameter === parameter)
          .sort(
            (a, b) =>
              Number(a.missing) - Number(b.missing) || b.timestamp.localeCompare(a.timestamp),
          )[0];
        return (
          <article className="reading-card" key={parameter}>
            <h3>{t(labels[parameter] ?? parameter)}</h3>
            <p className="reading-value">
              {row?.value} {row?.unit}
            </p>
            {row && (
              <p className="small">
                {t(row.dataType)} · {localTime(row.timestamp, timezone)}
                {row.freshness === 'stale' ? ' · ' + t('stale') : ''}
                {row.cacheStatus === 'cached' ? ' · ' + t('cached') : ''}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Sources({ data, timezone }: { data: Sample[]; timezone: string }) {
  const { t } = useLanguage();
  const distinct = new Map(
    data.map((row) => [
      JSON.stringify([row.sourceUrl, row.retrievedAt, row.dataType, row.cacheStatus]),
      row,
    ]),
  );
  return (
    <section className="panel">
      <h2>{t('Data sources and freshness')}</h2>
      {!distinct.size ? (
        <p>Source and freshness details appear when readings are available.</p>
      ) : (
        <ul>
          {[...distinct.values()].map((row, index) => (
            <li key={index}>
              {row.attribution}
              {' · '}
              {t(row.dataType)} · {t(row.cacheStatus === 'cached' ? 'cached' : 'Retrieved')}{' '}
              {localTime(row.retrievedAt, timezone)} ({timezone})
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
