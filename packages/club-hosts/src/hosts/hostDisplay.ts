import { formatDate } from '@duncit/app-settings';
import type { Translate } from '../i18n/useTranslation';
import type { ClubHostRow } from '../types';

/** The host's last pod as a date, or "No pod yet" for a host who has never run one. */
export const hostLastPodLabel = (lastPodAt: string | null | undefined, t: Translate) =>
  formatDate(lastPodAt) || t('clubAdmin.hosts.noPodYet');

/** This month's pods as "done / target". */
export const hostMonthProgress = (host: Pick<ClubHostRow, 'completed_this_month' | 'monthly_target'>, t: Translate) =>
  t('clubAdmin.hosts.monthProgress', { vars: { done: host.completed_this_month, target: host.monthly_target } });

/** A score of 100% or more meets the month's target. */
export const scoreColor = (score: number) => (score >= 100 ? 'success' : 'warning');
