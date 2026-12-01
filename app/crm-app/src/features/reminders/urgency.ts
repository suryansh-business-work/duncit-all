import { crmDueUrgency, type CrmDueUrgency } from '@duncit/utils';

import type { Translate } from '@/i18n/fallback';

/** How a due time reads: the portal calendar's colours, and the same in words, so colour is never the only cue. */
export const URGENCY: Record<CrmDueUrgency, { color: string; key: string }> = {
  overdue: { color: '$danger', key: 'crm.a11y.overdue' },
  soon: { color: '$warning', key: 'crm.a11y.dueSoon' },
  later: { color: '$success', key: 'crm.components.upcoming' },
  done: { color: '$muted', key: 'crm.components.done' },
};

export interface DueUrgency {
  color: string;
  label: string;
}

/** A due time's colour and words: overdue, due within a day, upcoming or done. */
export function dueUrgency(due: Date, done: boolean, t: Translate): DueUrgency {
  const { color, key } = URGENCY[crmDueUrgency(due, done)];
  return { color, label: t(key) };
}
