import type { ZodType } from 'zod';
import { readUpstreamText } from '../http-body.js';

export type Provider =
  | 'cpcb'
  | 'openaq'
  | 'open-meteo-air'
  | 'open-meteo-weather'
  | 'open-meteo-geocoding'
  | 'open-meteo-archive';
const hosts: Record<Provider, string> = {
  cpcb: 'api.data.gov.in',
  openaq: 'api.openaq.org',
  'open-meteo-air': 'air-quality-api.open-meteo.com',
  'open-meteo-weather': 'api.open-meteo.com',
  'open-meteo-geocoding': 'geocoding-api.open-meteo.com',
  'open-meteo-archive': 'archive-api.open-meteo.com',
};
export type Snapshot<T> = { data: T; retrievedAt: string; cached: boolean };
type Failure = 'not_configured' | 'rate_limited' | 'upstream_error' | 'invalid_response';
export class ProviderError extends Error {
  constructor(public code: Failure) {
    super(code);
  }
}

export function createClient(
  fetcher: typeof fetch = fetch,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
) {
  const cache = new Map<string, Snapshot<unknown>>();
  const pending = new Map<string, Promise<Snapshot<unknown>>>();
  const cooldown = new Map<Provider, number>();
  const status = new Map<Provider, { state: 'ok' | Failure; checkedAt: string }>();

  async function load<T>(
    provider: Provider,
    url: URL,
    schema: ZodType<T>,
    headers: HeadersInit | undefined,
  ): Promise<Snapshot<T>> {
    for (let attempt = 0; ; attempt++) {
      if ((cooldown.get(provider) ?? 0) > Date.now()) throw new ProviderError('rate_limited');
      const signal = AbortSignal.timeout(provider === 'cpcb' ? 5000 : 2500);
      try {
        const response = await fetcher(url, {
          headers: headers ?? {},
          signal,
          redirect: 'error',
        });
        if (response.status === 429) {
          const retry = response.headers.get('retry-after');
          const milliseconds =
            retry === null
              ? 60_000
              : /^\d+$/.test(retry)
                ? Number(retry) * 1000
                : Date.parse(retry) - Date.now();
          cooldown.set(
            provider,
            Date.now() + Math.min(86_400_000, Math.max(1000, milliseconds || 60_000)),
          );
          throw new ProviderError('rate_limited');
        }
        if (response.status >= 500 || response.status === 408) throw new Error('retryable');
        if (!response.ok) throw new ProviderError('upstream_error');
        const body: unknown = await readUpstreamText(response, 2_097_152)
          .then(JSON.parse)
          .catch((error: unknown) => {
            if (signal.aborted) throw error;
            throw new ProviderError('invalid_response');
          });
        const parsed = schema.safeParse(body);
        if (!parsed.success) throw new ProviderError('invalid_response');
        return { data: parsed.data, retrievedAt: new Date().toISOString(), cached: false };
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (attempt >= 2) throw new ProviderError('upstream_error');
        await sleep(150 * 2 ** attempt + Math.random() * 75);
      }
    }
  }

  async function get<T>(
    provider: Provider,
    path: string,
    query: Record<string, string>,
    schema: ZodType<T>,
    options: { headers?: HeadersInit; ttl?: number } = {},
  ): Promise<Snapshot<T>> {
    const origin = 'https://' + hosts[provider];
    const url = new URL(path, origin);
    if (!path.startsWith('/') || url.origin !== origin || url.username || url.password || url.hash)
      throw new ProviderError('invalid_response');
    url.search = new URLSearchParams(query).toString();
    const key = url.href;
    const cached = cache.get(key) as Snapshot<T> | undefined;
    if (cached && Date.now() - Date.parse(cached.retrievedAt) < (options.ttl ?? 120_000))
      return { ...cached, cached: true };
    const active = pending.get(key) as Promise<Snapshot<T>> | undefined;
    if (active) return active;
    if (pending.size >= 32) throw new ProviderError('rate_limited');
    const request = load(provider, url, schema, options.headers)
      .then((result) => {
        status.set(provider, { state: 'ok', checkedAt: result.retrievedAt });
        cache.delete(key);
        cache.set(key, result);
        if (cache.size > 256) {
          const oldest = cache.keys().next().value;
          if (oldest) cache.delete(oldest);
        }
        return result;
      })
      .catch((error: unknown) => {
        if (error instanceof ProviderError)
          status.set(provider, { state: error.code, checkedAt: new Date().toISOString() });
        throw error;
      })
      .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }

  return { get, status };
}
export type Client = ReturnType<typeof createClient>;
