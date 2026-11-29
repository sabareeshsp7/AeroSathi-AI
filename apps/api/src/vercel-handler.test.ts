import { expect, it } from 'vitest';
import { createVercelHandler } from './vercel-handler.js';

const origin = 'https://example.test';
const handle = createVercelHandler({ AI_CLOUD_ENABLED: 'true' });
const request = (path: string, init?: RequestInit) => new Request(origin + '/api/' + path, init);

it('serves public JSON and rejects invalid environmental queries', async () => {
  expect((await handle(request('health'))).status).toBe(200);
  expect((await handle(request('handler?__aerosathi_route=health'))).status).toBe(200);
  expect((await handle(request('air-quality/current'))).status).toBe(400);
  expect((await handle(request('unknown'))).status).toBe(404);
});

it('accepts a public Azure request and reports an unconfigured provider safely', async () => {
  const reply = await handle(
    request('ai/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ cloud: true, topic: 'aqi' }),
    }),
  );
  expect(reply.status).toBe(200);
  expect(await reply.json()).toMatchObject({ reason: 'ai_unavailable', recommendations: [] });
});

it('disables the reviewer endpoint and rejects cross-origin writes', async () => {
  expect((await handle(request('reviewer', { method: 'POST' }))).status).toBe(404);
  const response = await handle(
    request('ai/chat', { method: 'POST', headers: { origin: 'https://other.test' } }),
  );
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ code: 'origin_not_allowed' });
});

it('rate-limits public AI requests with a retry hint', async () => {
  const isolated = createVercelHandler({});
  const chat = () =>
    isolated(
      request('ai/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }),
    );
  for (let count = 0; count < 6; count++) expect((await chat()).status).toBe(200);
  const blocked = await chat();
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  expect(await blocked.json()).toEqual({ code: 'rate_limited' });
});

it('enforces JSON and request size on the public local assistant', async () => {
  const chat = (body: string, contentType: string) =>
    handle(
      request('ai/local/chat', { method: 'POST', headers: { 'content-type': contentType }, body }),
    );
  expect((await chat('{}', 'text/plain')).status).toBe(415);
  expect((await chat('x'.repeat(48_001), 'application/json')).status).toBe(413);
  expect((await chat('{', 'application/json')).status).toBe(400);
});
