export function dataConfidence(input: {
  kind: 'observed' | 'forecast' | 'estimated';
  valid: number;
  expected: number;
  fresh: boolean;
  cached: boolean;
  uncertaintyKnown?: boolean;
}) {
  const { valid, expected } = input;
  if (
    !Number.isInteger(valid) ||
    !Number.isInteger(expected) ||
    expected <= 0 ||
    valid <= 0 ||
    valid > expected
  ) {
    return {
      level: 'insufficient',
      coverage: null,
      reasons: ['No valid coverage basis.'],
    } as const;
  }
  const coverage = valid / expected;
  const reasons: string[] = [];
  if (!input.fresh) reasons.push('Stale inputs.');
  if (input.cached) reasons.push('Cached retrieval.');
  if (coverage < 1) reasons.push('Incomplete coverage.');
  if (input.kind !== 'observed' && !input.uncertaintyKnown)
    reasons.push('Model uncertainty is not quantified.');
  const level =
    !input.fresh || coverage < 2 / 3
      ? 'low'
      : reasons.length || input.kind !== 'observed'
        ? 'moderate'
        : 'high';
  return { level, coverage, reasons };
}
