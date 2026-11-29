import { describe, expect, it } from 'vitest';
import { retrieveKnowledge } from './knowledge.js';

describe('grounded knowledge retrieval', () => {
  it('returns topic-relevant documents and prioritizes required citations', () => {
    const docs = retrieveKnowledge('indoor', ['epa-home-filtration']);
    expect(docs.length).toBeGreaterThanOrEqual(3);
    expect(docs[0]?.id).toBe('epa-home-filtration');
    for (const doc of docs) {
      expect(doc.url).toMatch(/^https:\/\//);
      expect(['India', 'Global', 'United States']).toContain(doc.geography);
    }
  });

  it('includes required citations even when tagged under another topic', () => {
    const docs = retrieveKnowledge('commute', ['cpcb-national-aqi']);
    expect(docs.some((doc) => doc.id === 'cpcb-national-aqi')).toBe(true);
    expect(docs[0]?.id).toBe('cpcb-national-aqi');
  });
});
