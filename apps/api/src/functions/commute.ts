import { app } from '@azure/functions';
import { readBoundedText } from '../http-body.js';
import { routeHandler } from '../transport/routing.js';
import { mayUseProtectedRoute, protectedAuthLevel } from '../linked-auth.js';

const handle = routeHandler(
  process.env.ORS_ROUTING_ENABLED === 'true' ? process.env.OPENROUTESERVICE_API_KEY : undefined,
);
app.http('commute-routes', {
  route: 'commute/routes',
  methods: ['POST'],
  authLevel: protectedAuthLevel,
  handler: async (request) => {
    const headers = { 'cache-control': 'no-store' };
    if (!mayUseProtectedRoute(request.headers))
      return { status: 403, jsonBody: { code: 'reviewer_required' }, headers };
    if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? '')) {
      return { status: 415, jsonBody: { code: 'json_required' }, headers };
    }
    try {
      const text = await readBoundedText(request.body, 2048);
      return { ...(await handle(JSON.parse(text) as unknown)), headers };
    } catch (error) {
      return {
        status: error instanceof RangeError ? 413 : 400,
        jsonBody: { code: 'invalid_route_request' },
        headers,
      };
    }
  },
});
