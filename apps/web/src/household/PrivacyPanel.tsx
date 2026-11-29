import { useState } from 'react';
import {
  CONSENT_VERSION,
  previewCloudHousehold,
  type Household,
  type PrivacySettings,
} from '@aerosathi/contracts';

export function PrivacyPanel({
  privacy,
  profile,
  busy,
  onChange,
  onErase,
}: {
  privacy: PrivacySettings | undefined;
  profile?: Household | undefined;
  busy: boolean;
  onChange: (next: PrivacySettings) => Promise<void>;
  onErase: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const enabled = !!privacy?.cloudConsent;
  const preview = profile ? previewCloudHousehold(profile) : null;
  return (
    <section className="panel privacy-panel">
      <h2>Household privacy</h2>
      <p>
        Saved profiles stay in this browser’s IndexedDB until you delete them or clear site data.
        Device users with access to this browser profile may be able to view them.
      </p>
      <h3>Cloud AI consent</h3>
      <p>
        Cloud sharing is off by default. Cloud AI is unavailable here. If it is added later, each
        request will require a separate confirmation.
      </p>
      <p>
        The minimized preview includes age groups, preferences, home characteristics, and broad
        activity and commute bands. City, profile IDs, and exact schedule times and distances stay
        local.
      </p>
      {preview && (
        <details>
          <summary>Preview minimized cloud fields</summary>
          <pre>{JSON.stringify(preview, null, 2)}</pre>
        </details>
      )}
      {privacy &&
        (enabled ? (
          <>
            <p role="status">Cloud AI preference enabled. No profile has been sent.</p>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                setConfirmed(false);
                void onChange({ cloudConsent: null });
              }}
            >
              Revoke cloud AI consent
            </button>
          </>
        ) : (
          <>
            <p role="status">Cloud AI preference off.</p>
            <label className="consent-check">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={busy}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              I consent to the minimized household fields being eligible for future cloud AI
              requests after I confirm each request.
            </label>
            <button
              className="button"
              type="button"
              disabled={!confirmed || busy}
              onClick={() => {
                setConfirmed(false);
                void onChange({
                  cloudConsent: { version: CONSENT_VERSION, grantedAt: new Date().toISOString() },
                });
              }}
            >
              Save cloud AI preference
            </button>
          </>
        ))}
      <h3>Delete local data</h3>
      <p>Delete all saved household profiles and reset cloud consent on this device.</p>
      <button className="button danger" type="button" disabled={busy} onClick={onErase}>
        Delete all household data
      </button>
    </section>
  );
}
