import type { ChipProps } from '@mui/material';
import type { SocialBoostStatus, SocialBoostVerdict } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/app-settings';

type Translate = ReturnType<typeof useTranslation>['t'];

export const STATUS_KEY: Record<SocialBoostStatus, string> = {
  CREATING: 'marketing.boosts.status.creating',
  PAUSED: 'marketing.boosts.status.paused',
  STARTING: 'marketing.boosts.status.starting',
  ACTIVE: 'marketing.boosts.status.active',
  FAILED: 'marketing.boosts.status.failed',
  ENDED: 'marketing.boosts.status.ended',
};

export const STATUS_COLOR: Record<SocialBoostStatus, ChipProps['color']> = {
  CREATING: 'default',
  PAUSED: 'warning',
  STARTING: 'info',
  ACTIVE: 'success',
  FAILED: 'error',
  ENDED: 'default',
};

export const VERDICT_KEY: Record<SocialBoostVerdict, string> = {
  NOT_STARTED: 'marketing.boosts.verdict.notStarted',
  IN_REVIEW: 'marketing.boosts.verdict.inReview',
  REJECTED: 'marketing.boosts.verdict.rejected',
  TOO_EARLY: 'marketing.boosts.verdict.tooEarly',
  GOOD: 'marketing.boosts.verdict.good',
  AVERAGE: 'marketing.boosts.verdict.average',
  POOR: 'marketing.boosts.verdict.poor',
};

export const VERDICT_COLOR: Record<SocialBoostVerdict, ChipProps['color']> = {
  NOT_STARTED: 'default',
  IN_REVIEW: 'info',
  REJECTED: 'error',
  TOO_EARLY: 'default',
  GOOD: 'success',
  AVERAGE: 'warning',
  POOR: 'error',
};

export const goalOptions = (t: Translate) => [
  { value: 'REACH', label: t('marketing.boosts.goalReach') },
  { value: 'TRAFFIC', label: t('marketing.boosts.goalTraffic') },
];

export const statusOptions = (t: Translate) => Object.entries(STATUS_KEY).map(([value, key]) => ({ value, label: t(key) }));

/** `CLICK_COST_GOOD` → `clickCostGood`: the server's codes, as the bundle names them. */
const camel = (code: string) => code.toLowerCase().replaceAll(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());

/** A reason or next step in the reader's words; a code a newer server adds is shown as it is. */
export function noteText(t: Translate, group: 'reason' | 'next', note: { code: string; value: string }): string {
  const key = `marketing.boosts.${group}.${camel(note.code)}`;
  const text = t(key, { vars: { value: note.value } });
  return text === key ? note.code : text;
}
