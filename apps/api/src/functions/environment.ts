import { app } from '@azure/functions';
import { environmentalRoutes } from '../environment/routes.js';

for (const [route, handler] of Object.entries(environmentalRoutes())) {
  app.http(route.replaceAll('/', '-'), {
    route,
    methods: ['GET'],
    authLevel: 'anonymous',
    handler: async (request) => ({
      ...(await handler(request.query)),
      headers: { 'cache-control': 'no-store' },
    }),
  });
}
