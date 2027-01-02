import type { Translate } from '../../i18n/fallback';

/** "View N available coupons", or nothing when there are none to view. */
export function couponsAvailableLabel(t: Translate, count: number): string | undefined {
  if (count === 0) return undefined;
  return count === 1
    ? t('mweb.checkout.couponsAvailableOne')
    : t('mweb.checkout.couponsAvailableMany', { count });
}
