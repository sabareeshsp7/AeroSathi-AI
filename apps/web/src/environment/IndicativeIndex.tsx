/**
 * @module IndicativeIndex
 * @description Displays an on-demand, locally calculated Indian CPCB indicative AQI
 * from qualifying hourly station observations, preserving strict standard labeling.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { AQIBadge } from '../components';
import { environmentalQuery, labels, localTime } from './api';
import { PanelState } from './panels';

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

/**
 * Renders an interactive trigger and result summary for a station's indicative Indian CPCB AQI.
 */
export function IndicativeIndex({
  locationId,
  timezone,
}: {
  locationId: string;
  timezone: string;
}) {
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
