import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Home, Household, HouseholdBasics, MAX_MEMBERS, SmokeSource } from '@aerosathi/contracts';
import { Choice } from './Fields';
import { languageLabels, purifierLabels, smokeLabels, ventilationLabels } from './copy';
import { MemberEditor, type DraftMember } from './MemberEditor';

const steps = ['Household basics', 'Home environment', 'Members and activities'];
function newMember(): DraftMember {
  return {
    ageGroup: '',
    sensitivity: 'unspecified',
    occupation: 'unspecified',
    commuteMode: 'none',
    distanceKm: null,
    activities: [],
  };
}

export function Wizard({
  profile,
  busy,
  cancel,
  save,
}: {
  profile: Household | null;
  busy: boolean;
  cancel: () => void;
  save: (profile: Household) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [city, setCity] = useState(profile?.city ?? '');
  const [language, setLanguage] = useState(profile?.language ?? 'en');
  const [home, setHome] = useState<Household['home']>(
    profile?.home ?? { ventilation: 'unknown', purifier: 'unknown', smokeSources: [] },
  );
  const [members, setMembers] = useState<DraftMember[]>(() => profile?.members ?? [newMember()]);
  const [size, setSize] = useState(String(members.length));
  const [problem, setProblem] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [step]);

  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem('');
    const id = profile?.id ?? crypto.randomUUID();
    if (step === 2) {
      const result = Household.safeParse({ id, city, language, home, members });
      if (!result.success) {
        const issue = result.error.issues[0];
        const member =
          issue?.path[0] === 'members' && typeof issue.path[1] === 'number'
            ? 'Member ' + (issue.path[1] + 1) + ': '
            : '';
        setProblem(member + (issue?.message ?? 'Please review the household details.'));
        return;
      }
      void save(result.data);
      return;
    }
    const result =
      step === 0 ? HouseholdBasics.safeParse({ city, language }) : Home.safeParse(home);
    if (!result.success) {
      setProblem(result.error.issues[0]?.message ?? 'Review the entered information.');
      return;
    }
    if (step === 0 && !profile) {
      const count = Number(size);
      if (!Number.isInteger(count) || count < 1 || count > MAX_MEMBERS) {
        setProblem('Household size must be between 1 and ' + MAX_MEMBERS + '.');
        return;
      }
      setMembers((previous) => Array.from({ length: count }, (_, i) => previous[i] ?? newMember()));
    }
    setStep(step + 1);
  }
  return (
    <section className="panel household-wizard">
      <p className="eyebrow">
        {profile ? 'Edit household' : 'New household'} · Step {step + 1} of {steps.length}
      </p>
      <h2 ref={title} tabIndex={-1}>
        {steps[step]}
      </h2>
      <form onSubmit={next}>
        <fieldset disabled={busy} className="wizard-fields" aria-label={steps[step]}>
          {step === 0 && (
            <div className="household-grid">
              <label className="household-field">
                City
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="e.g. Delhi"
                />
                <span>City name only. Leave out addresses and postcodes.</span>
              </label>
              <Choice
                label="Preferred language"
                options={languageLabels}
                value={language}
                onChange={setLanguage}
              />
              {!profile && (
                <label className="household-field">
                  Household size
                  <input
                    type="number"
                    required
                    min="1"
                    max={MAX_MEMBERS}
                    value={size}
                    onChange={(event) => setSize(event.target.value)}
                  />
                </label>
              )}
            </div>
          )}
          {step === 1 && (
            <>
              <div className="household-grid">
                <Choice
                  label="Home ventilation"
                  value={home.ventilation}
                  options={ventilationLabels}
                  onChange={(ventilation) => setHome({ ...home, ventilation })}
                />
                <Choice
                  label="Air purifier"
                  value={home.purifier}
                  options={purifierLabels}
                  onChange={(purifier) => setHome({ ...home, purifier })}
                />
              </div>
              <fieldset className="household-checklist">
                <legend>Cooking and indoor smoke sources (optional)</legend>
                {SmokeSource.options.map((source) => (
                  <label key={source}>
                    <input
                      type="checkbox"
                      checked={home.smokeSources.includes(source)}
                      onChange={(event) =>
                        setHome({
                          ...home,
                          smokeSources: event.target.checked
                            ? [...home.smokeSources, source]
                            : home.smokeSources.filter((item) => item !== source),
                        })
                      }
                    />{' '}
                    {smokeLabels[source]}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {step === 2 && (
            <>
              <p>
                Use age groups and preferences. Names, birth dates, and medical records are
                unnecessary.
              </p>
              {members.map((member, index) => (
                <MemberEditor
                  key={index}
                  member={member}
                  index={index}
                  update={(changed) =>
                    setMembers((previous) =>
                      previous.map((item, i) => (i === index ? changed : item)),
                    )
                  }
                  {...(members.length > 1
                    ? {
                        remove: () => {
                          setMembers((previous) => {
                            const next = previous.filter((_, i) => i !== index);
                            return next;
                          });
                          setSize(String(members.length - 1));
                        },
                      }
                    : {})}
                />
              ))}
              {members.length < MAX_MEMBERS && (
                <button
                  className="button"
                  type="button"
                  onClick={() => {
                    setMembers((previous) => [...previous, newMember()]);
                    setSize(String(members.length + 1));
                  }}
                >
                  Add member
                </button>
              )}
            </>
          )}
          {problem && (
            <p className="dashboard-banner" role="alert">
              {problem}
            </p>
          )}
          <div className="row wizard-actions">
            <button type="button" className="button" onClick={cancel}>
              Cancel
            </button>
            {step > 0 && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setProblem('');
                  setStep(step - 1);
                }}
              >
                Back
              </button>
            )}
            <button type="submit" className="button primary">
              {busy ? 'Saving…' : step === 2 ? 'Save household locally' : 'Continue'}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
