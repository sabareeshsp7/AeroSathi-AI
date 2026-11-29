import { useEffect, useState, type FormEvent } from 'react';
import {
  AiRequest,
  AiResponse,
  CONSENT_VERSION,
  MinimizedHousehold,
  classifyAirQuestion,
  airQuestionFocus,
  formatIndianTime,
  prepareCloudHousehold,
  type AiMode,
  type AiTopic,
  type HouseholdStore,
} from '@aerosathi/contracts';
import { LoadingSkeleton, SelectField } from '../components';
import { labels } from '../environment/api';
import { readHouseholds } from '../household/storage';
import { useLanguage, type Locale } from '../locale-core';
import { Speech } from './Speech';

const questions = [
  'What does the local AQI tell me?',
  'When is the lower-pollution window?',
  'How can I reduce indoor smoke?',
  'What commute alternatives can I compare?',
];
const modes: Record<AiMode, string> = {
  chat: 'Chat',
  recommendations: 'Recommendations',
  'daily-plan': 'Daily plan',
  'indoor-guidance': 'Indoor guidance',
};
const cloudAvailable = import.meta.env.VITE_AI_CLOUD_AVAILABLE === 'true';
const originLabels: Record<AiResponse['origin'], string> = {
  'rule-based': 'Rule-based guidance',
  'azure-openai': 'Azure OpenAI',
  gemini: 'Gemini fallback · public context only',
};
const reasons: Record<NonNullable<AiResponse['reason']>, string> = {
  cloud_disabled: 'These suggestions use local rules and cited public guidance.',
  ai_unavailable: 'Cloud AI is temporarily unavailable. Rule-based guidance is shown below.',
  budget_exhausted: 'Cloud AI reached its request limit. Rule-based guidance is shown below.',
  unsupported_question:
    'Try a question about local air quality, forecast timing, commuting, or indoor air. This assistant does not provide medical advice.',
};
const urgentGuidance: Record<Locale, string> = {
  en: 'If anyone is experiencing chest pain, severe breathlessness, or a medical emergency, seek urgent medical care or call India emergency services (112 / 108) immediately.',
  hi: 'यदि किसी को सीने में दर्द, सांस लेने में गंभीर कठिनाई या आपात स्थिति है, तो तुरंत चिकित्सा सहायता लें या आपातकालीन सेवा (112 / 108) पर कॉल करें।',
  kn: 'ಯಾರಿಗಾದರೂ ಎದೆ ನೋವು, ತೀವ್ರ ಉಸಿರಾಟದ ತೊಂದರೆ ಅಥವಾ ವೈದ್ಯಕೀಯ ತುರ್ತು ಪರಿಸ್ಥಿತಿ ಇದ್ದರೆ ತಕ್ಷಣ ವೈದ್ಯಕೀಯ ಸಹಾಯ ಪಡೆಯಿರಿ ಅಥವಾ 112 / 108 ಗೆ ಕರೆ ಮಾಡಿ.',
  ta: 'யாருக்கேனும் மார்பு வலி, கடுமையான மூச்சுத் திணறல் அல்லது மருத்துவ அவசரநிலை இருந்தால் உடனடியாக மருத்துவ உதவி பெறுங்கள் அல்லது 112 / 108 எண்ணை அழைக்கவும்.',
};
const urgentPattern =
  /chest pain|breathless\w*|inhaler|emergency|सीने में दर्द|आपात|दवा|ಎದೆ ನೋವು|ತುರ್ತು|ಔಷಧ|மார்பு வலி|அவசர|மருந்து/i;

async function ask(mode: AiMode, request: AiRequest) {
  const response = await fetch('/api/ai/' + mode, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(48_000),
  });
  if (!response.ok)
    throw new Error(response.status === 429 ? 'rate_limited' : 'assistant_unavailable');
  return AiResponse.parse(await response.json());
}

function Answer({ reply, locale }: { reply: AiResponse; locale: Locale }) {
  const { t } = useLanguage();
  return (
    <section className="panel assistant-reply">
      <h3>{t(originLabels[reply.origin])}</h3>
      {reply.answer && <p lang={locale}>{reply.answer}</p>}
      {reply.reason && <p>{t(reasons[reply.reason])}</p>}
      {reply.reason === 'unsupported_question' && (
        <p className="dashboard-banner" role="alert" lang={locale}>
          {urgentGuidance[locale]}
        </p>
      )}
      <p>{reply.location ?? t('General guidance')}</p>
      {reply.recommendations.map((rec) => (
        <article className="assistant-card" key={rec.title}>
          <h4 lang={locale}>{rec.title}</h4>
          <p>
            <strong>{t('Action')}</strong> <span lang={locale}>{rec.activity}</span>
          </p>
          <p lang={locale}>{rec.explanation}</p>
          <p>
            <strong>{t('For')}</strong>{' '}
            {rec.affectedProfile.length
              ? rec.affectedProfile.map(t).join(', ')
              : t('General household planning')}
          </p>
          {rec.timing && (
            <p>
              <strong>{t('Relatively lower forecast period')}</strong>{' '}
              {formatIndianTime(rec.timing.start)} – {formatIndianTime(rec.timing.end)} IST
            </p>
          )}
          <p>
            <strong>{t('Alternative')}</strong> <span lang={locale}>{rec.alternative}</span>
          </p>
          <p>
            <strong>{t('Expected impact')}</strong> <span lang={locale}>{rec.impact}</span>
          </p>
          {rec.evidence.length > 0 ? (
            <ul aria-label={t('Outdoor environmental evidence')}>
              {rec.evidence.map((fact) => (
                <li key={fact.id}>
                  {fact.standard ? fact.standard + ' AQI' : t(labels[fact.label] ?? fact.label)}:{' '}
                  {fact.value} {fact.standard ? '' : fact.unit}
                  {' · '}
                  {t(fact.dataType)}
                  {fact.cached && ' · ' + t('cached')} · {formatIndianTime(fact.timestamp)} IST
                  {' · '}
                  {fact.source}
                  {' · ' + t('Retrieved') + ' '}
                  {formatIndianTime(fact.retrievedAt)} IST
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('No quantitative environmental evidence is attached to this action.')}</p>
          )}
          <details>
            <summary>{t('Assumptions and limitations')}</summary>
            <ul>
              {rec.limitations.map((line) => (
                <li key={line} lang={locale}>
                  {line}
                </li>
              ))}
            </ul>
          </details>
          <ul className="assistant-sources" aria-label={t('Source citations')}>
            {rec.citationIds.map((id) => {
              const source = reply.sources.find((item) => item.id === id);
              return (
                source && (
                  <li key={id}>
                    <a href={source.url} rel="noopener noreferrer">
                      {source.title}
                    </a>
                    <span>
                      {' '}
                      · {t(source.geography)} · {t('Reviewed')} {source.reviewedOn} · {source.id}
                    </span>
                  </li>
                )
              );
            })}
          </ul>
        </article>
      ))}
    </section>
  );
}

export function Assistant({
  initialMode = 'chat',
  initialCity = '',
  embedded = false,
}: {
  initialMode?: AiMode;
  initialCity?: string;
  embedded?: boolean;
}) {
  const { locale, t } = useLanguage();
  const [mode, setMode] = useState<AiMode>(initialMode);
  const [question, setQuestion] = useState('');
  const [city, setCity] = useState(initialCity);
  const [households, setHouseholds] = useState<HouseholdStore>();
  const [profileId, setProfileId] = useState('');
  const [includeProfile, setIncludeProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [turns, setTurns] = useState<{ question: string; reply: AiResponse; locale: Locale }[]>([]);
  const lastTurn = turns.at(-1);
  useEffect(() => {
    let active = true;
    if (cloudAvailable)
      void readHouseholds()
        .then((store) => {
          if (active) setHouseholds(store);
        })
        .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const topic: AiTopic =
      mode === 'chat'
        ? classifyAirQuestion(question)
        : mode === 'daily-plan'
          ? 'schedule'
          : mode === 'indoor-guidance'
            ? 'indoor'
            : embedded
              ? 'aqi'
              : 'outdoor';
    const userQuestion = mode === 'chat' ? question.trim() : t(modes[mode]);
    const focus = mode === 'chat' ? airQuestionFocus(question) : undefined;
    const cloud = true;
    setBusy(true);
    setProblem('');
    setIncludeProfile(false);
    try {
      let personalization: AiRequest['personalization'];
      if (cloud && includeProfile && profileId) {
        const fresh = await readHouseholds();
        const profile = fresh.profiles.find((item) => item.id === profileId);
        const selected = MinimizedHousehold.safeParse(
          prepareCloudHousehold(profile, fresh.privacy, true),
        );
        if (!selected.success) {
          setHouseholds(fresh);
          setProblem(
            'Household consent was revoked or the profile is unavailable. Confirm a new request without the profile.',
          );
          return;
        }
        personalization = {
          consentVersion: CONSENT_VERSION,
          confirmed: true,
          profile: selected.data,
        };
      }
      const request = AiRequest.safeParse({
        topic,
        ...(mode === 'chat' ? { question: userQuestion } : {}),
        ...(focus ? { focus } : {}),
        locale,
        cloud,
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(personalization ? { personalization } : {}),
      });
      if (!request.success) {
        setProblem('Enter a city name only, or leave the city blank for general guidance.');
        return;
      }
      const reply = await ask(mode, request.data);
      if (reply.origin !== 'azure-openai' || !reply.answer) {
        setProblem(
          reply.reason === 'budget_exhausted'
            ? 'Azure OpenAI reached its request limit. Try again later.'
            : 'Azure OpenAI could not produce an answer. Try again later.',
        );
        return;
      }
      setTurns((previous) => [...previous.slice(-7), { question: userQuestion, reply, locale }]);
      setQuestion('');
    } catch (error) {
      setProblem(
        error instanceof Error && error.message === 'rate_limited'
          ? 'The assistant reached its request limit. Wait a few minutes and try again.'
          : 'Azure OpenAI could not be reached. Check your connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="assistant">
      <section className="panel">
        <h2>{embedded ? t('AI air briefing') : t('Ask about air quality')}</h2>
        <p>
          Azure OpenAI receives your question and available environmental evidence for the selected
          city. Leave personal details such as addresses and medical information out of your
          question.
        </p>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <div className="row">
              <SelectField
                label={t('Assistant mode')}
                value={mode}
                onChange={(event) => setMode(event.target.value as AiMode)}
              >
                {Object.entries(modes).map(([key, name]) => (
                  <option key={key} value={key}>
                    {t(name)}
                  </option>
                ))}
              </SelectField>
            </div>
            {(!embedded || !initialCity) && (
              <label className="household-field">
                {t('Indian city (optional)')}
                <input
                  value={city}
                  maxLength={80}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="e.g. Delhi"
                />
              </label>
            )}
            {mode === 'chat' && (
              <>
                <label className="household-field">
                  {t('Your question')}
                  <textarea
                    value={question}
                    maxLength={400}
                    required
                    rows={3}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Ask about AQI, a forecast, commuting, or indoor air."
                  />
                </label>
                <div className="row" aria-label={t('Suggested questions')}>
                  {questions.map((item) => (
                    <button
                      type="button"
                      className="button"
                      key={t(item)}
                      onClick={() => setQuestion(t(item))}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!embedded && (
              <Speech
                onText={(text) => {
                  setMode('chat');
                  setQuestion(text);
                }}
                answer={lastTurn?.reply.answer}
                answerLocale={lastTurn?.locale}
              />
            )}
            {cloudAvailable && (
              <>
                {households?.privacy.cloudConsent && households.profiles.length > 0 && (
                  <>
                    <SelectField
                      label="Saved household"
                      value={profileId}
                      onChange={(event) => {
                        setProfileId(event.target.value);
                        setIncludeProfile(false);
                      }}
                    >
                      <option value="">No household</option>
                      {households.profiles.map((item, i) => (
                        <option key={item.id} value={item.id}>
                          Household {i + 1} · {item.city}
                        </option>
                      ))}
                    </SelectField>
                    {profileId && (
                      <label className="consent-check">
                        <input
                          type="checkbox"
                          checked={includeProfile}
                          onChange={(event) => setIncludeProfile(event.target.checked)}
                        />
                        Include minimized household preferences in this request. Exact schedules and
                        profile identifiers stay on this device.
                      </label>
                    )}
                  </>
                )}
              </>
            )}
            <button className="button primary" type="submit">
              {t(busy ? 'Checking sources…' : 'Get guidance')}
            </button>
          </fieldset>
        </form>
      </section>
      {busy && <LoadingSkeleton label="Checking environmental data and guidance" />}
      {mode === 'chat' && urgentPattern.test(question) && (
        <p className="dashboard-banner" role="alert" lang={locale}>
          {urgentGuidance[locale]}
        </p>
      )}
      {problem && (
        <p className="dashboard-banner" role="alert">
          {problem}
        </p>
      )}
      <div
        className="assistant-turns"
        role="log"
        aria-label={t('Conversation')}
        aria-live="polite"
        aria-relevant="additions"
      >
        {turns.map((turn, index) => (
          <div className="assistant-turn" key={index + ':' + turn.question}>
            <p className="assistant-question">
              <strong>{t('You')}</strong> {turn.question}
            </p>
            <Answer reply={turn.reply} locale={turn.locale} />
          </div>
        ))}
      </div>
      {turns.length > 0 && (
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            setTurns([]);
          }}
        >
          {t('Clear conversation')}
        </button>
      )}
    </div>
  );
}
