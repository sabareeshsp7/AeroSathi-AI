import {
  HealthResponseSchema,
  type HealthResponse,
} from '../../../packages/contracts/src/index.js';

export function getHealth(now = new Date()): HealthResponse {
  return HealthResponseSchema.parse({
    status: 'ok',
    service: 'aerosathi-api',
    timestamp: now.toISOString(),
    phase: '12',
  });
}
