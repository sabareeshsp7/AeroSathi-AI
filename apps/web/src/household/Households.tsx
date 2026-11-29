import { useEffect, useRef, useState } from 'react';
import { MAX_HOUSEHOLDS, type Household, type HouseholdStore } from '@aerosathi/contracts';
import { LoadingSkeleton, Modal } from '../components';
import { PrivacyPanel } from './PrivacyPanel';
import { ProfileCards } from './ProfileCards';
import { Wizard } from './Wizard';
import { eraseHouseholds, HouseholdConflict, persistHouseholds, readHouseholds } from './storage';

export function Households({ privacyOnly = false }: { privacyOnly?: boolean }) {
  const [state, setState] = useState<HouseholdStore>();
  const [selection, setSelection] = useState('');
  const [draft, setDraft] = useState<Household | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'all' } | { kind: 'profile'; id: string }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef(false);
  const selected = state?.profiles.find((item) => item.id === selection) ?? state?.profiles[0];

  useEffect(() => {
    let canceled = false;
    void readHouseholds()
      .then((result) => {
        if (!canceled) setState(result);
      })
      .catch(() => {
        if (!canceled)
          setProblem('Household storage could not be read. Retry or delete local household data.');
      });
    return () => {
      canceled = true;
    };
  }, []);

  async function run(
    operation: () => Promise<HouseholdStore>,
    success: string,
    after?: () => void,
  ) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setProblem('');
    setMessage('');
    try {
      setState(await operation());
      setMessage(success);
      after?.();
    } catch (error) {
      if (error instanceof HouseholdConflict) {
        setDraft(undefined);
        setState(undefined);
        setProblem(
          'Saved data changed in another tab. Reload saved household data before editing again.',
        );
      } else {
        setProblem(
          'Household data could not be updated. Check browser storage permissions and try again.',
        );
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  function ask(action: NonNullable<typeof confirm>) {
    setConfirm(action);
    dialog.current?.showModal();
  }
  async function save(profile: Household) {
    if (!state) return;
    const exists = state.profiles.some((item) => item.id === profile.id);
    const profiles = exists
      ? state.profiles.map((item) => (item.id === profile.id ? profile : item))
      : [...state.profiles, profile];
    await run(
      () => persistHouseholds({ ...state, profiles }),
      'Household saved locally.',
      () => {
        setSelection(profile.id);
        setDraft(undefined);
      },
    );
  }
  function remove() {
    dialog.current?.close();
    if (confirm?.kind === 'all') {
      void run(eraseHouseholds, 'All local household data and cloud consent were cleared.', () => {
        setDraft(undefined);
        setSelection('');
      });
    } else if (confirm?.kind === 'profile' && state) {
      const id = confirm.id;
      void run(
        () =>
          persistHouseholds({
            ...state,
            profiles: state.profiles.filter((profile) => profile.id !== id),
          }),
        'Household deleted.',
        () => setSelection(''),
      );
    }
    setConfirm(undefined);
  }

  return (
    <div className="household-page">
      {!privacyOnly && (
        <p>Personalize planning for your household. Profiles are stored on this device.</p>
      )}
      {!state && !problem && !message && <LoadingSkeleton label="Loading households" />}
      {problem && (
        <div className="panel" role="alert">
          <p>{problem}</p>
          {!state && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void run(readHouseholds, 'Saved household data reloaded.')}
            >
              Reload saved household data
            </button>
          )}
        </div>
      )}
      {message && (
        <p className="household-status" role="status">
          {message}
        </p>
      )}
      {!privacyOnly &&
        state &&
        (draft !== undefined ? (
          <Wizard
            key={draft?.id ?? 'new'}
            profile={draft}
            busy={busy}
            cancel={() => setDraft(undefined)}
            save={save}
          />
        ) : (
          <section className="panel">
            <h2>Saved households</h2>
            {state.profiles.length ? (
              <ul className="household-list">
                {state.profiles.map((item, index) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="button"
                      aria-pressed={selected?.id === item.id}
                      onClick={() => setSelection(item.id)}
                    >
                      Household {index + 1} · {item.city} ({item.members.length})
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No profiles saved. Create a household to tailor your planning.</p>
            )}
            <div className="row">
              {state.profiles.length < MAX_HOUSEHOLDS ? (
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => {
                    setMessage('');
                    setDraft(null);
                  }}
                >
                  Add household
                </button>
              ) : (
                <p>The limit is {MAX_HOUSEHOLDS} saved households.</p>
              )}
              {selected && (
                <>
                  <button
                    type="button"
                    className="button"
                    disabled={busy}
                    onClick={() => {
                      setMessage('');
                      setDraft(selected);
                    }}
                  >
                    Edit household
                  </button>
                  <button
                    type="button"
                    className="button danger"
                    disabled={busy}
                    onClick={() => ask({ kind: 'profile', id: selected.id })}
                  >
                    Delete household
                  </button>
                </>
              )}
            </div>
          </section>
        ))}
      {!privacyOnly && selected && draft === undefined && <ProfileCards profile={selected} />}
      {draft === undefined && (state || problem) && (
        <PrivacyPanel
          privacy={state?.privacy}
          profile={selected}
          busy={busy}
          onChange={async (privacy) => {
            if (state)
              await run(
                () => persistHouseholds({ ...state, privacy }),
                privacy.cloudConsent ? 'Cloud AI preference saved.' : 'Cloud AI consent revoked.',
              );
          }}
          onErase={() => ask({ kind: 'all' })}
        />
      )}
      <Modal
        dialogRef={dialog}
        title={confirm?.kind === 'all' ? 'Delete all household data?' : 'Delete this household?'}
      >
        <p>
          {confirm?.kind === 'all'
            ? 'This clears saved profiles and cloud consent from this browser.'
            : 'This removes the selected profile from this browser.'}
        </p>
        <button type="button" className="button danger" disabled={busy} onClick={remove}>
          Confirm deletion
        </button>
      </Modal>
    </div>
  );
}
