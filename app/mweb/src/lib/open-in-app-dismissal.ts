import { logs } from '@duncit/logs';

const DISMISSED_KEY = 'duncit_open_in_app_dismissed';

/** A browser that blocks storage shows the bar again next time; nothing else breaks. */
export function wasOpenInAppDismissed(): boolean {
  try {
    return globalThis.localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberOpenInAppDismissal(): void {
  try {
    globalThis.localStorage.setItem(DISMISSED_KEY, '1');
  } catch (error) {
    logs.mWeb.warn('OpenInAppBanner', 'rememberDismissal', { error });
  }
}
