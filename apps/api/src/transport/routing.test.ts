import { expect, it, vi } from 'vitest';
import { routeHandler } from './routing.js';

const input = {
  from: { latitude: 28.61234, longitude: 77.211 },
  to: { latitude: 28.64321, longitude: 77.22 },
  modes: ['walk', 'cycle', 'car'],
  publicPointsConfirmed: true,
};

it('posts rounded longitude/latitude to the official host and preserves per-mode availability', async () => {
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    String(url).includes('cycling')
      ? new Response(null, { status: 404 })
      : Response.json({
          features: [{ properties: { summary: { distance: 3000, duration: 1800 } } }],
        }),
  );
  expect(await routeHandler('fake-key', fetcher)(input)).toMatchObject({
    status: 200,
    jsonBody: {
      data: [
        { mode: 'walk', distanceKm: 3, durationMinutes: 30 },
        { mode: 'car', distanceKm: 3, durationMinutes: 30 },
      ],
      unavailable: ['cycle'],
    },
  });
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson',
    expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'fake-key' }),
      body: JSON.stringify({
        coordinates: [
          [77.211, 28.612],
          [77.22, 28.643],
        ],
        instructions: false,
      }),
    }),
  );
});

it('requires public-point confirmation and stops further calls on a provider cooldown', async () => {
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 429, headers: { 'retry-after': '10' } }),
  );
  const handle = routeHandler('fake-key', fetcher);
  expect((await routeHandler(undefined, fetcher)(input)).status).toBe(503);
  expect((await handle({ ...input, publicPointsConfirmed: false })).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  expect((await handle({ ...input, modes: ['walk'] })).status).toBe(200);
  expect((await handle({ ...input, modes: ['walk'] })).status).toBe(429);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
