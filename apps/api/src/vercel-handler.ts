import { timingSafeEqual } from 'node:crypto';
import { AiMode } from '../../../packages/contracts/src/ai.js';
import { loadContext } from './ai/context.js';
import { createAiEngine } from './ai/engine.js';
import { aiOptions, configuredProviders } from './ai/provider.js';
import { aiHandler, readAiBody } from './ai/routes.js';
import { communityLedger } from './environment/community.js';
import { firmsHandler } from './environment/firms.js';
import { environmentalRoutes } from './environment/routes.js';
import { environment } from './environment/service.js';
import { getHealth } from './health.js';
import { readBoundedText } from './http-body.js';
import { routeHandler } from './transport/routing.js';

const headers = { 'cache-control': 'no-store' };
const error = (status: number, code: string) => Response.json({ code }, { status, headers });
const respond = (result: { status: number; jsonBody: unknown }) =>
  Response.json(result.jsonBody, { status: result.status, headers });

export function createVercelHandler(env = process.env) {
  const feeds = environment(undefined, {
    cpcb: env.DATA_GOV_IN_API_KEY,
    openaq: env.OPENAQ_API_KEY,
  });
  const environmental = new Map(Object.entries(environmentalRoutes(feeds)));
  const enabled = env.AI_CLOUD_ENABLED === 'true';
  const engine = createAiEngine(
    enabled ? configuredProviders(env, 'azure-only') : [],
    aiOptions(env),
    true,
  );
  const context: Parameters<typeof aiHandler>[1] = (city, focus) =>
    loadContext(feeds, city, new Date(), focus);
  const paid = aiHandler(engine, context, enabled);
  const local = aiHandler(createAiEngine([]), context, false);
  const fires = firmsHandler(env.FIRMS_ENABLED === 'true' ? env.NASA_FIRMS_MAP_KEY : undefined);
  const routing = routeHandler(
    env.ORS_ROUTING_ENABLED === 'true' ? env.OPENROUTESERVICE_API_KEY : undefined,
  );
  const community = communityLedger();
  const reviewerKey = Buffer.from(env.AEROSATHI_REVIEWER_KEY ?? '');

  function validKey(value: string) {
    const key = Buffer.from(value);
    return (
      reviewerKey.length >= 32 &&
      key.length === reviewerKey.length &&
      timingSafeEqual(key, reviewerKey)
    );
  }

  return async function handle(request: Request) {
    const { pathname, searchParams } = new URL(request.url);
    const directRoute = pathname.replace(/^\/api\//, '');
    const route =
      directRoute === 'handler' ? (searchParams.get('__aerosathi_route') ?? '') : directRoute;
    searchParams.delete('__aerosathi_route');
    const ai = /^ai\/(local\/)?([^/]+)$/.exec(route);
    const mode = AiMode.safeParse(ai?.[2]);
    const session = /(?:^|;\s*)__Host-aerosathi-review=([A-Za-z0-9_-]+)(?:;|$)/.exec(
      request.headers.get('cookie') ?? '',
    );
    const isReviewer = validKey(session?.[1] ?? '');
    const isProtected =
      (mode.success && !ai?.[1]) || route === 'commute/routes' || route === 'environment/fires';
    if (isProtected && !isReviewer) return error(403, 'reviewer_required');
    try {
      if (request.method === 'GET') {
        if (route === 'reviewer') return Response.json({ authenticated: isReviewer }, { headers });
        if (route === 'health') return Response.json(getHealth(), { headers });
        if (route === 'environment/fires') return respond(await fires(searchParams));
        if (route === 'community/impact') return Response.json(community.snapshot(), { headers });
        const environmentalRoute = environmental.get(route);
        if (environmentalRoute) return respond(await environmentalRoute(searchParams));
      }
      if (request.method === 'POST' && route === 'reviewer') {
        if (request.headers.get('origin') !== new URL(request.url).origin)
          return error(403, 'origin_required');
        const key = (await readBoundedText(request.body, 256)).trim();
        if (key && (!/^[A-Za-z0-9_-]+$/.test(key) || !validKey(key)))
          return error(403, 'invalid_access_code');
        const cookie = `__Host-aerosathi-review=${key}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=${key ? 3600 : 0}`;
        return Response.json(
          { authenticated: Boolean(key) },
          { headers: { ...headers, 'set-cookie': cookie } },
        );
      }
      if (
        request.method === 'POST' &&
        (mode.success || route === 'commute/routes' || route === 'community/impact')
      ) {
        if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? ''))
          return error(415, 'json_required');
        try {
          if (mode.success)
            return respond(
              await (ai?.[1] ? local : paid)(mode.data, await readAiBody(request.body)),
            );
          const text = await readBoundedText(request.body, route === 'commute/routes' ? 2048 : 512);
          const data: unknown = JSON.parse(text);
          return respond(
            route === 'commute/routes' ? await routing(data) : community.contribute(data),
          );
        } catch (cause) {
          if (cause instanceof RangeError) return error(413, 'payload_too_large');
          if (cause instanceof SyntaxError) return error(400, 'invalid_json');
          throw cause;
        }
      }
      return error(404, 'route_not_found');
    } catch {
      return error(503, 'service_unavailable');
    }
  };
}
