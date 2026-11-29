import { expect, it } from 'vitest';
import { createVercelHandler } from './vercel-handler.js';

const origin = 'https://example.test';
const code = 'test-reviewer-code-that-is-at-least-32-bytes';
const handle = createVercelHandler({ AEROSATHI_REVIEWER_KEY: code });
const request = (path: string, init?: RequestInit) => new Request(origin + '/api/' + path, init);

it('serves public JSON and rejects invalid environmental queries', async () => {
  expect((await handle(request('health'))).status).toBe(200);
  expect((await handle(request('handler?__aerosathi_route=health'))).status).toBe(200);
  expect((await handle(request('air-quality/current'))).status).toBe(400);
  expect((await handle(request('unknown'))).status).toBe(404);
});

it('requires reviewer credentials and ignores forged Azure principal headers', async () => {
  const reply = await handle(
    request('ai/chat', {
      method: 'POST',
      headers: { 'x-ms-client-principal': 'forged' },
      body: '{}',
    }),
  );
  expect(reply.status).toBe(403);
  expect(await reply.json()).toEqual({ code: 'reviewer_required' });
});

it('sets a secure session cookie only for a valid same-origin reviewer login', async () => {
  const login = (body: string, source: string) =>
    handle(request('reviewer', { method: 'POST', headers: { origin: source }, body }));
  expect((await login(code, 'https://other.test')).status).toBe(403);
  expect((await login('incorrect', origin)).status).toBe(403);
  const valid = await login(code, origin);
  expect(valid.status).toBe(200);
  const cookie = valid.headers.get('set-cookie') ?? '';
  expect(cookie).toContain('Secure; HttpOnly; SameSite=Strict');
  expect(await (await handle(request('reviewer', { headers: { cookie } }))).json()).toEqual({
    authenticated: true,
  });
  expect((await login('', origin)).headers.get('set-cookie')).toContain('Max-Age=0');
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
