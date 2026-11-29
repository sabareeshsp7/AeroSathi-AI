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
import { createPublicApiBudget, type PublicApiGroup } from './public-api-budget.js';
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
  const reserve = createPublicApiBudget();

  function limited(group: PublicApiGroup, request: Request) {
    const retryAfter = reserve(group, request.headers);
    return retryAfter === null
      ? null
      : Response.json(
          { code: 'rate_limited' },
          { status: 429, headers: { ...headers, 'retry-after': String(retryAfter) } },
        );
  }

  return async function handle(request: Request) {
    const { pathname, searchParams, origin } = new URL(request.url);
    const directRoute = pathname.replace(/^\/api\//, '');
    const route =
      directRoute === 'handler' ? (searchParams.get('__aerosathi_route') ?? '') : directRoute;
    searchParams.delete('__aerosathi_route');
    const ai = /^ai\/(local\/)?([^/]+)$/.exec(route);
    const mode = AiMode.safeParse(ai?.[2]);
    const requestOrigin = request.headers.get('origin');
    if (request.method === 'POST' && requestOrigin && requestOrigin !== origin)
      return error(403, 'origin_not_allowed');
    try {
      if (request.method === 'GET') {
        if (route === 'health') return Response.json(getHealth(), { headers });
        if (route === 'environment/fires')
          return limited('fires', request) ?? respond(await fires(searchParams));
        if (route === 'community/impact') return Response.json(community.snapshot(), { headers });
        const environmentalRoute = environmental.get(route);
        if (environmentalRoute) return respond(await environmentalRoute(searchParams));
      }
      if (
        request.method === 'POST' &&
        (mode.success || route === 'commute/routes' || route === 'community/impact')
      ) {
        if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? ''))
          return error(415, 'json_required');
        try {
          if (mode.success) {
            const body = await readAiBody(request.body);
            if (ai?.[1]) return respond(await local(mode.data, body));
            return limited('ai', request) ?? respond(await paid(mode.data, body));
          }
          const text = await readBoundedText(request.body, route === 'commute/routes' ? 2048 : 512);
          const data: unknown = JSON.parse(text);
          if (route === 'commute/routes')
            return limited('routing', request) ?? respond(await routing(data));
          return respond(community.contribute(data));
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
