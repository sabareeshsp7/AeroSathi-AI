import { hasInstallPrompt, takeInstallPrompt } from './pwa-registration';
import { useEffect, useState } from 'react';
import { useLanguage } from './locale-core';

export function InstallApp() {
  const { t } = useLanguage();
  const [available, setAvailable] = useState(hasInstallPrompt());
  useEffect(() => {
    const update = () => setAvailable(hasInstallPrompt());
    window.addEventListener('install-ready', update);
    return () => window.removeEventListener('install-ready', update);
  }, []);
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    setStandalone(window.matchMedia?.('(display-mode: standalone)').matches ?? false);
  }, []);
  if (standalone) return null;
  if (!available) return <p>{t('Install from your browser menu when available.')}</p>;
  return (
    <button
      className="button"
      type="button"
      onClick={async () => {
        const event = takeInstallPrompt();
        setAvailable(false);
        try {
          await event?.prompt();
        } catch {
          /* Browser menu may still be available. */
        }
      }}
    >
      {t('Install app')}
    </button>
  );
}
export function OfflineStatus() {
  const { t } = useLanguage();
  const [offline, setOffline] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    const cached = () => setSaved(true);
    update();
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    window.addEventListener('aerosathi-snapshot', cached);
    return () => {
      window.removeEventListener('offline', update);
      window.removeEventListener('online', update);
      window.removeEventListener('aerosathi-snapshot', cached);
    };
  }, []);
  return (
    <div role="status">
      {offline && <p className="dashboard-banner">{t('Offline. Saved readings may be old.')}</p>}
      {saved && <p className="dashboard-banner">{t('Showing older saved environmental data.')}</p>}
    </div>
  );
}
