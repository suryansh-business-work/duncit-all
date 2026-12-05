import { SUPPORT_FLAGS } from '@duncit/utils';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';

/**
 * Whether a resolved ticket or support chat may be re-opened and rated (Tech ›
 * Feature Flags › Support). Read on by default, like every Support flag, so a
 * flag list still loading never hides the action; the server refuses both with
 * FEATURE_DISABLED when they are off.
 */
export function useSupportTicketFlags(): { reopenOn: boolean; ratingOn: boolean } {
  const reopenOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_REOPEN, true);
  const ratingOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_RATING, true);
  return { reopenOn, ratingOn };
}
