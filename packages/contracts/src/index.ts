import { z } from 'zod';

export { Coordinates, Sample, type Point } from './environment.js';
export * from './intelligence/index.js';
export * from './household.js';
export * from './ai.js';
export * from './planning.js';
export * from './indoor.js';
export * from './transport.js';
export * from './regional.js';
export * from './impact.js';

export const DataStateSchema = z.enum([
  'observed',
  'forecast',
  'estimated',
  'cached',
  'unavailable',
]);
export type DataState = z.infer<typeof DataStateSchema>;

export const ProvenanceSchema = z.object({
  state: DataStateSchema,
  sourceName: z.string().min(1),
  sourceUrl: z.url(),
  retrievedAt: z.iso.datetime(),
  effectiveAt: z.iso.datetime().optional(),
  limitations: z.array(z.string()).default([]),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('aerosathi-api'),
  timestamp: z.iso.datetime(),
  phase: z.literal('12'),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
