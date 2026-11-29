import { expect, it, vi } from 'vitest';
import { firmsHandler, parseFirms } from './firms.js';
import { communityLedger } from './community.js';

const header = 'latitude,longitude,acq_date,acq_time,satellite,instrument,confidence';
const timestamp = Date.parse('2026-11-29T01:05:00Z');
const bounds: [number, number, number, number] = [76, 27, 78, 29];

it('keeps empty satellite coverage distinct from malformed data and normalizes UTC and confidence', () => {
  expect(parseFirms(header + '\n', bounds, timestamp).data).toEqual([]);
  const record = '28,77,2026-11-29,0045,NOAA-20,VIIRS,n';
  expect(parseFirms(header + '\n' + record + '\n' + record, bounds, timestamp).data).toEqual([
    {
      latitude: 28,
      longitude: 77,
      acquiredAt: '2026-11-29T00:45:00Z',
      confidence: 'nominal',
      satellite: 'NOAA-20',
      instrument: 'VIIRS',
    },
  ]);
  expect(
    parseFirms(header + '\n28,77,2026-11-29,45,NOAA-20,VIIRS,', bounds, timestamp).data[0]
      ?.confidence,
  ).toBeNull();
  expect(() => parseFirms('transaction limit exceeded', bounds, timestamp)).toThrow();
  expect(() =>
    parseFirms(header + '\nabc,77,2026-11-29,45,NOAA-20,VIIRS,n', bounds, timestamp),
  ).toThrow();
});

it('handles FIRMS outages, missing configuration and cooldown without fabricated rows', async () => {
  const query = new URLSearchParams('lat=28&lon=77');
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await firmsHandler(undefined, fetcher)(query)).status).toBe(503);
  const handle = firmsHandler('fixture-key', fetcher);
  expect(await handle(query)).toEqual({ status: 502, jsonBody: { code: 'upstream_error' } });
  expect((await handle(query)).status).toBe(429);
  expect((await handle(query)).status).toBe(429);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0]?.[0]).toBe(
    'https://firms.modaps.eosdis.nasa.gov/api/area/csv/fixture-key/VIIRS_NOAA20_NRT/76,27,78,29/3',
  );
});

it('publishes only a closed coarse batch and deduplicates opted-in retries', () => {
  const ledger = communityLedger();
  const sample = { optIn: true, count: 3, nonce: crypto.randomUUID() };
  expect(ledger.contribute({ ...sample, postcode: '0000' }, timestamp).status).toBe(400);
  expect(ledger.contribute({ ...sample, optIn: false }, timestamp).status).toBe(400);
  ledger.contribute(sample, timestamp);
  ledger.contribute(sample, timestamp);
  for (let i = 0; i < 4; i++)
    ledger.contribute({ ...sample, nonce: crypto.randomUUID() }, timestamp);
  expect(ledger.snapshot(timestamp)).toMatchObject({ state: 'suppressed' });
  expect(ledger.snapshot(timestamp + 86_400_000)).toEqual({
    state: 'available',
    day: '2026-11-29',
    reportFloor: 5,
    actionFloor: 15,
  });
  expect(ledger.snapshot(timestamp + 2 * 86_400_000)).toMatchObject({ state: 'suppressed' });
});
