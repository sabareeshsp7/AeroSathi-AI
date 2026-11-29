export function permission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function'
    ? 'unsupported'
    : Notification.permission;
}
export async function requestAlertPermission() {
  if (permission() !== 'default') return permission();
  try {
    return await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}
