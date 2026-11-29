import { useState } from 'react';
import { useLanguage } from '../locale-core';
import { AiResponse, change, type ScenarioFacts } from '@aerosathi/contracts';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
type Pair = { before: number | null; after: number | null };
function display(value: number | null, unit: string) {
  if (value === null) return 'Unavailable';
  if (value > 0 && value < 0.01) return '<0.01 ' + unit;
  return number.format(value) + ' ' + unit;
}
export function ComparisonChart({
  title,
  unit,
  values,
}: {
  title: string;
  unit: string;
  values: Pair;
}) {
  const delta = change(values.before, values.after);
  const max = Math.max(values.before ?? 0, values.after ?? 0, 0.0001);
  return (
    <figure className="scenario-chart">
      <figcaption>
        <strong>{title}</strong>
      </figcaption>
      {(
        [
          ['Before', values.before],
          ['After', values.after],
        ] as const
      ).map(([label, value]) => (
        <div className="scenario-bar-group" key={label}>
          <div className="row">
            <span>{label}</span>
            <strong>{display(value, unit)}</strong>
          </div>
          {value !== null && (
            <div className="scenario-track" aria-hidden="true">
              <div
                className={label === 'Before' ? 'baseline-bar' : 'alternative-bar'}
                style={{ width: (value / max) * 100 + '%' }}
              />
            </div>
          )}
        </div>
      ))}
      <p>
        {delta
          ? delta.delta === 0
            ? 'No estimated change.'
            : `${display(Math.abs(delta.delta), unit)} ${delta.delta < 0 ? 'lower' : 'higher'}${delta.percent === null ? ' · Percentage unavailable from a zero baseline' : ' (' + number.format(Math.abs(delta.percent)) + '%)'}.`
          : 'Change unavailable because one or both values are missing.'}
      </p>
    </figure>
  );
}

function direction(pair: Pair): ScenarioFacts['emissions'] {
  const result = change(pair.before, pair.after);
  return !result
    ? 'unavailable'
    : result.delta < 0
      ? 'lower'
      : result.delta > 0
        ? 'higher'
        : 'unchanged';
}
const cloudAvailable = import.meta.env.VITE_AI_CLOUD_AVAILABLE === 'true';

export function ScenarioExplanation({
  emissions,
  exposure,
  coverage,
}: {
  emissions: Pair;
  exposure: Pair;
  coverage: ScenarioFacts['coverage'];
}) {
  const { locale, t } = useLanguage();
  const [reply, setReply] = useState<AiResponse>();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const facts: ScenarioFacts = {
    emissions: direction(emissions),
    outdoorProxy: direction(exposure),
    coverage,
  };
  const available = facts.emissions !== 'unavailable' || facts.outdoorProxy !== 'unavailable';
  async function explain() {
    setPending(true);
    setFailure(false);
    setReply(undefined);
    setConfirmed(false);
    try {
      const response = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cloud: true, topic: 'commute', scenario: facts, locale }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) throw new Error('unavailable');
      const result = AiResponse.parse(await response.json());
      if (result.origin !== 'azure-openai' || !result.answer) throw new Error('unavailable');
      setReply(result);
    } catch {
      setFailure(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel">
      <h2>{t('Trade-offs')}</h2>
      <p>
        Operational emissions and the outdoor PM2.5 proxy measure different things. A lower-carbon
        choice can still increase time in outdoor pollution.
      </p>
      {cloudAvailable && available && (
        <>
          <label className="consent-check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={pending}
              onChange={(event) => setConfirmed(event.target.checked)}
            />{' '}
            Share only the direction of each change and coverage for a grounded explanation.
          </label>
          <button
            type="button"
            className="button"
            disabled={!confirmed || pending}
            onClick={() => void explain()}
          >
            {pending ? 'Getting explanation…' : 'Explain trade-offs with AI'}
          </button>
        </>
      )}
      {failure && (
        <p role="status">
          Cloud explanation unavailable. The deterministic comparison is still available.
        </p>
      )}
      {reply && (
        <div>
          <p>Azure OpenAI</p>
          <p>{reply.answer}</p>
          {reply.recommendations.map((item) => (
            <article key={item.title}>
              <h3>{item.title}</h3>
              <p>
                {item.explanation} {item.alternative}
              </p>
              <p>{item.limitations.join(' ')}</p>
              <ul>
                {reply.sources
                  .filter((citation) => item.citationIds.includes(citation.id))
                  .map((citation) => (
                    <li key={citation.id}>
                      <span>{citation.title}</span>
                    </li>
                  ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
