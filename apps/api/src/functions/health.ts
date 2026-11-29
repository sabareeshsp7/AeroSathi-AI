import {
  app,
  type HttpRequest,
  type HttpResponseInit,
  type InvocationContext,
} from '@azure/functions';
import { getHealth } from '../health.js';

export async function health(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  void request;
  void context;
  return { status: 200, jsonBody: getHealth(), headers: { 'cache-control': 'no-store' } };
}

app.http('health', { methods: ['GET'], authLevel: 'anonymous', route: 'health', handler: health });
