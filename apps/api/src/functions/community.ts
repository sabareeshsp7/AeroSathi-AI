import { app } from '@azure/functions';
import { communityLedger } from '../environment/community.js';
import { readBoundedText } from '../http-body.js';

const ledger = communityLedger();
const headers = { 'cache-control': 'no-store' };
app.http('community-aggregate', {
  route: 'community/impact',
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  handler: async (request) => {
    if (request.method === 'GET') return { status: 200, jsonBody: ledger.snapshot(), headers };
    if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type') ?? '')) {
      return { status: 415, jsonBody: { code: 'json_required' }, headers };
    }
    try {
      const text = await readBoundedText(request.body, 512);
      return { ...ledger.contribute(JSON.parse(text) as unknown), headers };
    } catch (error) {
      return {
        status: error instanceof RangeError ? 413 : 400,
        jsonBody: {
          code: error instanceof RangeError ? 'payload_too_large' : 'invalid_contribution',
        },
        headers,
      };
    }
  },
});
