import { app, type HttpRequest } from '@azure/functions';
import { AiMode, type AirFocus } from '../../../../packages/contracts/src/ai.js';
import { loadContext } from '../ai/context.js';
import { createAiEngine } from '../ai/engine.js';
import { configuredProviders } from '../ai/provider.js';
import { aiHandler, readAiBody } from '../ai/routes.js';
import { environment } from '../environment/service.js';
import { mayUseProtectedRoute, protectedAuthLevel } from '../linked-auth.js';

const feeds = environment();
const context = (city?: string, focus?: AirFocus) => loadContext(feeds, city, new Date(), focus);
const cloudEnabled = process.env.AI_CLOUD_ENABLED === 'true';
const paid = aiHandler(
  createAiEngine(
    cloudEnabled ? configuredProviders(process.env, 'azure-only') : [],
    undefined,
    true,
  ),
  context,
  cloudEnabled,
);
const local = aiHandler(createAiEngine([]), context, false);
const headers = { 'cache-control': 'no-store' };

for (const mode of AiMode.options) {
  function handler(handle: typeof paid) {
    return async (request: HttpRequest) => {
      if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? '')) {
        return { status: 415, jsonBody: { code: 'json_required' }, headers };
      }
      let body: string;
      try {
        body = await readAiBody(request.body);
      } catch (error) {
        return error instanceof RangeError
          ? { status: 413, jsonBody: { code: 'payload_too_large' }, headers }
          : { status: 400, jsonBody: { code: 'invalid_json' }, headers };
      }
      try {
        return { ...(await handle(mode, body)), headers };
      } catch {
        return { status: 503, jsonBody: { code: 'assistant_unavailable' }, headers };
      }
    };
  }
  app.http('ai-' + mode, {
    route: 'ai/' + mode,
    methods: ['POST'],
    authLevel: protectedAuthLevel,
    handler: async (request) =>
      mayUseProtectedRoute(request.headers)
        ? handler(paid)(request)
        : { status: 403, jsonBody: { code: 'reviewer_required' }, headers },
  });
  app.http('ai-local-' + mode, {
    route: 'ai/local/' + mode,
    methods: ['POST'],
    authLevel: 'anonymous',
    handler: handler(local),
  });
}
