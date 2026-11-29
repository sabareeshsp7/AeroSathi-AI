/**
 * @module components
 * @description Shared presentational primitives for AeroSathi AI.
 *
 * All five required UI states are represented:
 * - **Loading**: `LoadingSkeleton`
 * - **Success**: `MetricCard`, `PollutantCard`, `ForecastChart`, `RecommendationCard`
 * - **Empty**: `EmptyState`, `ForecastChart` (zero-point fallback)
 * - **Error**: `ErrorState` (with optional retry action)
 * - **Degraded / unavailable**: `DataUnavailable`
 *
 * Accessibility:
 * - Every interactive element meets the 44 × 44 px minimum touch target.
 * - `role="alert"` is used for error states; `role="status"` for loading.
 * - All form controls are labelled via `SelectField`'s linked `<label>`.
 * - `aria-hidden` is applied only to purely decorative elements.
 */
import { useLanguage } from './locale-core';
import { useId, type ReactNode, type Ref, type SelectHTMLAttributes } from 'react';

type Copy = { title: string; description?: string | undefined };

/** Page-level heading rendered above each workspace panel. */
export function PageHeader({ title, description }: Copy) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </header>
  );
}

export function MetricCard({
  title,
  value,
  children,
}: {
  title: string;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      <p className="metric">{value}</p>
      {children}
    </article>
  );
}

/**
 * AQI badge that always displays the index standard so values are never
 * misread across incompatible scales (Indian CPCB ≠ US AQI ≠ European AQI).
 */
export function AQIBadge({
  value,
  standard,
  category,
}: {
  value: number;
  standard: string;
  category: string;
}) {
  const { t } = useLanguage();
  return (
    <span className="badge">
      {standard} AQI · {value} · {t(category)}
    </span>
  );
}

export function PollutantCard({
  name,
  value,
  unit,
  children,
}: {
  name: string;
  value: number;
  unit: string;
  children: ReactNode;
}) {
  return (
    <MetricCard title={name} value={`${value} ${unit}`}>
      {children}
    </MetricCard>
  );
}

export function SourceBadge({ name, url }: { name: string; url: string }) {
  return (
    <a className="badge" href={url}>
      {name}
    </a>
  );
}

/**
 * Provenance badge that labels whether data was freshly retrieved or served
 * from cache.  Wraps the timestamp in a semantic `<time>` element so assistive
 * technology can announce it correctly.
 */
export function FreshnessIndicator({
  timestamp,
  cached = false,
}: {
  timestamp: string;
  cached?: boolean;
}) {
  return (
    <span className="badge">
      {cached ? 'Cached · ' : 'Retrieved · '}
      <time dateTime={timestamp}>{timestamp}</time>
    </span>
  );
}

/**
 * Accessible forecast table with an inline `<meter>` bar for each row.
 * Returns `EmptyState` when `points` is empty or contains no finite values,
 * preventing blank charts from being mistaken for real data.
 *
 * Data-integrity: filters out non-finite and negative values before rendering.
 */
export function ForecastChart({
  title,
  unit,
  points,
  children,
}: {
  title: string;
  unit: string;
  points: readonly { time: string; value: number }[];
  children: ReactNode;
}) {
  const valid = points.filter(({ value }) => Number.isFinite(value) && value >= 0);
  if (!valid.length)
    return (
      <EmptyState
        title="No forecast values"
        description="No forecast values are available for this period."
      />
    );
  const max = Math.max(1, ...valid.map(({ value }) => value));
  return (
    <figure className="panel">
      <figcaption>
        <strong>{title}</strong> · Forecast ({unit})
      </figcaption>
      {children}
      <table className="forecast">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Value ({unit})</th>
          </tr>
        </thead>
        <tbody>
          {valid.map(({ time, value }) => (
            <tr key={time}>
              <th scope="row">{time}</th>
              <td>
                <div className="forecast-value">
                  <meter aria-hidden="true" max={max} value={value} />
                  {value}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function RecommendationCard({ title, description, impact }: Copy & { impact: string }) {
  const { t } = useLanguage();
  return (
    <article className="panel">
      <h2>{title}</h2>
      <p>{description}</p>
      <p>
        <strong>{t('Estimated impact')}</strong> {impact}
      </p>
    </article>
  );
}

export function LoadingSkeleton({ label = 'Loading' }: { label?: string }) {
  const { t } = useLanguage();
  return (
    <div className="panel" role="status">
      <span>{t(label)}</span>
      <div className="skeleton" aria-hidden="true" />
    </div>
  );
}

export function EmptyState({ title, description }: Copy) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}

/**
 * Error boundary fallback for recoverable API failures.
 * Includes an optional retry button; omit `onRetry` for non-retriable errors
 * (e.g. `not_configured`).
 */
export function ErrorState({ title, description, onRetry }: Copy & { onRetry?: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="panel">
      <div role="alert">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          {t('Retry')}
        </button>
      )}
    </section>
  );
}

export function DataUnavailable({ description }: { description: string }) {
  return (
    <section className="panel unavailable">
      <p className="eyebrow">Unavailable</p>
      <h2>Integration pending</h2>
      <p>{description}</p>
    </section>
  );
}

export function Disclaimer({ children }: { children: ReactNode }) {
  return (
    <aside className="panel" aria-label="Disclaimer">
      {children}
    </aside>
  );
}

export function Modal({
  title,
  children,
  dialogRef,
}: {
  title: string;
  children: ReactNode;
  dialogRef: Ref<HTMLDialogElement>;
}) {
  const { t } = useLanguage();
  const titleId = useId();
  return (
    <dialog ref={dialogRef} aria-labelledby={titleId}>
      <header className="row dialog-header">
        <h2 id={titleId}>{title}</h2>
        <form method="dialog">
          <button className="button" type="submit">
            {t('Close')}
          </button>
        </form>
      </header>
      {children}
    </dialog>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & { label: string }) {
  const id = useId();
  const { t } = useLanguage();
  return (
    <div className="field">
      <label htmlFor={id}>{t(label)}</label>
      <select {...props} id={id}>
        {children}
      </select>
    </div>
  );
}
