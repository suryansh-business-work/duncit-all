import { formatDate } from '@duncit/datetime';

import { displayDateTime } from '@/features/reminders/reminderTime';
import type { Translate } from '@/i18n/fallback';

/** A moment in the platform's format, or a dash when there is none. */
export const waWhen = (t: Translate, iso: string | null | undefined): string =>
  displayDateTime(iso) || t('crmApp.common.dash');

/** A day in the platform's format, or a dash when there is none. */
export const waDay = (t: Translate, iso: string | null | undefined): string =>
  iso ? formatDate(new Date(iso)) : t('crmApp.common.dash');

export const waYesNo = (t: Translate, yes: boolean): string =>
  yes ? t('crmWa.common.yes') : t('crmWa.common.no');
