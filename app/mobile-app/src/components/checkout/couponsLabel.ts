import type { useTranslation } from '@/hooks/useTranslation';

type Translate = ReturnType<typeof useTranslation>['t'];

/** "View N available coupons", or nothing when there are none to view. */
export function couponsAvailableLabel(t: Translate, count: number): string | undefined {
  if (count === 0) return undefined;
  return count === 1
    ? t('mweb.checkout.couponsAvailableOne')
    : t('mweb.checkout.couponsAvailableMany', { count });
}
