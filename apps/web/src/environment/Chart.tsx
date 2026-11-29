import { useId } from 'react';
import type { Sample } from '@aerosathi/contracts';
import { labels, localTime } from './api';
import { useLanguage } from '../locale-core';

export function EnvironmentalChart({
  rows,
  title,
  timezone,
}: {
  rows: Sample[];
  title: string;
  timezone: string;
}) {
  const description = useId();
  const fillId = useId();
  const { t } = useLanguage();
  const ordered = [...rows].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const first = ordered.find((row) => row.value !== null && !row.missing && row.unit);
  if (!first) return <p>No values with a known unit are available for this chart.</p>;
  const values = ordered.map((row) => (row.unit === first.unit && !row.missing ? row.value : null));
  const max = Math.max(1, ...values.flatMap((value) => (value === null ? [] : [value])));
  const times = ordered.map((row) => Date.parse(row.timestamp));
  const start = times[0] ?? 0;
  const span = Math.max(1, (times.at(-1) ?? start) - start);
  const connects = (index: number) =>
    index > 0 &&
    values[index - 1] != null &&
    (times[index] ?? 0) - (times[index - 1] ?? 0) === 3_600_000;
  const coordinate = (index: number, value: number) =>
    [48 + (((times[index] ?? start) - start) * 520) / span, 128 - (value / max) * 100] as const;
  const path = values
    .map((value, index) =>
      value === null ? '' : `${connects(index) ? 'L' : 'M'}${coordinate(index, value).join(' ')}`,
    )
    .join(' ');
  return (
    <figure className="environment-chart" aria-describedby={description}>
      <figcaption>
        <strong>{title}</strong>{' '}
        <span>
          · {t(labels[first.parameter] ?? first.parameter)} ({first.unit})
        </span>
      </figcaption>
      <p id={description}>
        {first.attribution} · {t(first.dataType)}
        {first.cacheStatus === 'cached' && ' · ' + t('cached')}
        {first.freshness === 'stale' && ' · ' + t('stale')}
        {' · '}
        {timezone}. The graph connects adjacent hours with data.
      </p>
      <svg viewBox="0 0 592 152" role="img" aria-label={title + ' line chart in ' + first.unit}>
        <defs>
          <linearGradient id={fillId} x2="0" y2="1">
            <stop stopColor="#14b8a6" stopOpacity=".22" />
            <stop offset="1" stopColor="#14b8a6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[28, 53, 78, 103, 128].map((y) => (
          <path key={y} d={`M48 ${y}H568`} stroke="#d7e5e4" fill="none" />
        ))}
        <text x="5" y="32" fontSize="12" fill="#475569">
          {Number(max.toPrecision(4))}
        </text>
        <text x="5" y="128" fontSize="12" fill="#475569">
          0
        </text>
        <g className="chart-series">
          {values.map((value, index) => {
            const previous = values[index - 1];
            if (value === null || previous == null || !connects(index)) return null;
            const [x, y] = coordinate(index, value);
            const [px, py] = coordinate(index - 1, previous);
            return (
              <path key={index} d={`M${px} 128V${py}L${x} ${y}V128Z`} fill={`url(#${fillId})`} />
            );
          })}
          <path d={path} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" />
          {values.map((value, index) => {
            if (value === null) return null;
            const [x, y] = coordinate(index, value);
            return (
              <circle key={index} cx={x} cy={y} r="2.2" fill="#0f766e">
                <title>
                  {localTime(ordered[index]?.timestamp ?? first.timestamp, timezone)} · {value}{' '}
                  {first.unit}
                </title>
              </circle>
            );
          })}
        </g>
      </svg>
      <div className="chart-axis">
        <span>{localTime(ordered[0]?.timestamp ?? first.timestamp, timezone)}</span>
        <span>{localTime(ordered.at(-1)?.timestamp ?? first.timestamp, timezone)}</span>
      </div>
      <details>
        <summary>View chart data</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Local time</th>
                <th scope="col">Value ({first.unit})</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((row, index) =>
                values[index] == null ? null : (
                  <tr key={row.timestamp + ':' + index}>
                    <td>{localTime(row.timestamp, timezone)}</td>
                    <td>{values[index]}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
