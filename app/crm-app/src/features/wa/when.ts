import { displayDateTime } from '@/features/reminders/reminderTime';
import type { Translate } from '@/i18n/fallback';

/** A moment in the platform's format, or a dash when there is none. */
export const waWhen = (t: Translate, iso: string | null | undefined): string =>
  displayDateTime(iso) || t('crmApp.common.dash');
