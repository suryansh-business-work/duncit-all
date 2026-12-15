import type { useTranslation } from '@duncit/app-settings';
import { BANK_RECORD_SOURCES, RECORD_CHECK_META, type RecordCheckStatus } from '@duncit/verification';

type Translate = ReturnType<typeof useTranslation>['t'];

const isStatus = (status: string): status is RecordCheckStatus => status in RECORD_CHECK_META;

/** Every status a stored check can have; NOT_VERIFIED is derived for a record, never stored. */
const STATUSES = (Object.keys(RECORD_CHECK_META) as RecordCheckStatus[]).filter((status) => status !== 'NOT_VERIFIED');

/** What a check is about: a person's own account, or a partner record's saved one. */
export const sourceOptions = (t: Translate) =>
  ['USER', ...BANK_RECORD_SOURCES].map((value) => ({ value, label: t(`finance.bankChecks.source.${value}`) }));

export const statusOptions = (t: Translate) =>
  STATUSES.map((value) => ({ value, label: t(RECORD_CHECK_META[value].labelKey) }));

export const statusLabel = (t: Translate, status: string) =>
  isStatus(status) ? t(RECORD_CHECK_META[status].labelKey) : status;
