import { app } from '@azure/functions';
import { firmsHandler } from '../environment/firms.js';
import { mayUseProtectedRoute, protectedAuthLevel } from '../linked-auth.js';

const handle = firmsHandler(
  process.env.FIRMS_ENABLED === 'true' ? process.env.NASA_FIRMS_MAP_KEY : undefined,
);
app.http('environment-fires', {
  route: 'environment/fires',
  methods: ['GET'],
  authLevel: protectedAuthLevel,
  handler: async (request) => {
    const headers = { 'cache-control': 'no-store' };
    if (!mayUseProtectedRoute(request.headers))
      return { status: 403, jsonBody: { code: 'reviewer_required' }, headers };
    return { ...(await handle(request.query)), headers };
  },
});
