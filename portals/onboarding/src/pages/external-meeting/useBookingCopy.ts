import { useMemo } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { captchaCopy } from '@duncit/captcha';
import { bookingCopy } from '@duncit/earn-meeting';

/**
 * The booking's words through the portal's translator: the server catalogue
 * first, the shipped EARN_ROLES / CAPTCHA bundles when a key is missing. The
 * same `bookingCopy` the earnwith island reads, so both say the same thing.
 */
export function useBookingCopy() {
  const { t } = useTranslation();
  return useMemo(() => ({ copy: bookingCopy(t), captcha: captchaCopy(t) }), [t]);
}
