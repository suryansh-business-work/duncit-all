import { useCallback } from 'react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '../i18n/useTranslation';
import { commentAge } from './commentLogic';

/**
 * How a comment's time reads: "5 min ago" from the admin's clock, and the full
 * date and time in the admin-configured zone for the tooltip and the screen reader.
 */
export function useCommentTime() {
  const { t } = useTranslation();
  const { now, formatDateTime } = useDateFormat({ timeZoneAware: true });
  return useCallback(
    (iso: string) => {
      const age = commentAge(now(), new Date(iso));
      return { label: t(`learning.comments.${age.key}`, { vars: { count: age.count } }), title: formatDateTime(iso) };
    },
    [formatDateTime, now, t],
  );
}
