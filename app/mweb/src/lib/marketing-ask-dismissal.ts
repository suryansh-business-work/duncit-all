import { logs } from '@duncit/logs';

const dismissedKey = (userId: string) => `duncit_marketing_ask_dismissed:${userId}`;

/** A browser that blocks storage asks again next time; nothing else breaks. */
export function wasMarketingAskDismissed(userId: string): boolean {
  try {
    return globalThis.localStorage.getItem(dismissedKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function rememberMarketingAskDismissal(userId: string): void {
  try {
    globalThis.localStorage.setItem(dismissedKey(userId), '1');
  } catch (error) {
    logs.mWeb.warn('MarketingAskBanner', 'rememberDismissal', { error });
  }
}
