import type { Translate } from '@duncit/forms/schemas';
import type { DuncitColumnOption } from '@duncit/table';
import type { StatusColorMap } from '@duncit/ui';

/** Words and colours for the warm-up vocabulary the server sends. */

export const STATUS_KEYS: Readonly<Record<string, string>> = {
  WARMING: 'emailWarmup.status.warming',
  READY: 'emailWarmup.status.ready',
  NEEDS_RECOVERY: 'emailWarmup.status.needsRecovery',
  PAUSED: 'emailWarmup.status.paused',
  ERROR: 'emailWarmup.status.error',
};

export const STATUS_COLORS: StatusColorMap = {
  WARMING: 'info',
  READY: 'success',
  NEEDS_RECOVERY: 'warning',
  PAUSED: 'default',
  ERROR: 'error',
};

export const KIND_KEYS: Readonly<Record<string, string>> = {
  GMAIL: 'emailWarmup.kind.gmail',
  SMTP: 'emailWarmup.kind.smtp',
  SEND: 'emailWarmup.kind.send',
  REPLY: 'emailWarmup.kind.reply',
};

export const SEND_STATUS_KEYS: Readonly<Record<string, string>> = {
  SENT: 'emailWarmup.sendStatus.sent',
  FAILED: 'emailWarmup.sendStatus.failed',
  SKIPPED: 'emailWarmup.sendStatus.skipped',
};

export const SEND_STATUS_COLORS: StatusColorMap = { SENT: 'success', FAILED: 'error', SKIPPED: 'warning' };

export const PLACEMENT_KEYS: Readonly<Record<string, string>> = {
  PENDING: 'emailWarmup.placement.pending',
  INBOX: 'emailWarmup.placement.inbox',
  PROMOTIONS: 'emailWarmup.placement.promotions',
  OTHER_TAB: 'emailWarmup.placement.otherTab',
  SPAM: 'emailWarmup.placement.spam',
  NOT_FOUND: 'emailWarmup.placement.notFound',
};

export const PLACEMENT_COLORS: StatusColorMap = {
  PENDING: 'default',
  INBOX: 'success',
  PROMOTIONS: 'info',
  OTHER_TAB: 'info',
  SPAM: 'error',
  NOT_FOUND: 'warning',
};

/** The label of a server value, or the value itself when it is new to this console. */
export const labelOf = (t: Translate, keys: Readonly<Record<string, string>>, value: string) => (keys[value] ? t(keys[value]) : value);

export const optionsOf = (t: Translate, keys: Readonly<Record<string, string>>, only?: readonly string[]): DuncitColumnOption[] =>
  Object.entries(keys)
    .filter(([value]) => !only || only.includes(value))
    .map(([value, key]) => ({ value, label: t(key) }));

/** Health as the table shows it: a percentage, or a dash until there is enough mail to score. */
export const healthText = (health: number | null) => (health === null ? '—' : `${health}%`);

/** Green from 90, amber from 70, red below. */
export const healthColor = (health: number | null) => {
  if (health === null) return 'text.secondary';
  if (health >= 90) return 'success.main';
  return health >= 70 ? 'warning.main' : 'error.main';
};
