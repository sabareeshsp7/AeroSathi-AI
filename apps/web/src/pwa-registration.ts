interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let installEvent: InstallEvent | undefined;
export const hasInstallPrompt = () => Boolean(installEvent);
export function takeInstallPrompt() {
  const event = installEvent;
  installEvent = undefined;
  return event;
}
export function initializePwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event as InstallEvent;
    window.dispatchEvent(new Event('install-ready'));
  });
  window.addEventListener('appinstalled', () => {
    installEvent = undefined;
    window.dispatchEvent(new Event('install-ready'));
  });
  void navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(() => undefined);
}
