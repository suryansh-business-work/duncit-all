import type { StatusColorMap } from '@duncit/ui';
import type { useTranslation } from '@duncit/app-settings';

export type Translate = ReturnType<typeof useTranslation>['t'];
type KeyMap = Readonly<Record<string, string>>;

/**
 * Codes the server sends, each with the key its label lives under. Written
 * out rather than composed so the key gate can see every key is rendered.
 */
export const STATE_KEYS: KeyMap = {
  CREATED: 'waDelivery.state.CREATED',
  QUEUED: 'waDelivery.state.QUEUED',
  SUBMITTED: 'waDelivery.state.SUBMITTED',
  SENT: 'waDelivery.state.SENT',
  DELIVERED: 'waDelivery.state.DELIVERED',
  READ: 'waDelivery.state.READ',
  REPLIED: 'waDelivery.state.REPLIED',
  FAILED: 'waDelivery.state.FAILED',
  REJECTED: 'waDelivery.state.REJECTED',
  SKIPPED: 'waDelivery.state.SKIPPED',
  EXPIRED: 'waDelivery.state.EXPIRED',
  UNKNOWN: 'waDelivery.state.UNKNOWN',
};

export const VERIFICATION_KEYS: KeyMap = {
  PROVIDER_CONFIRMED: 'waDelivery.verification.PROVIDER_CONFIRMED',
  SUBMITTED_ONLY: 'waDelivery.verification.SUBMITTED_ONLY',
  NOT_SENT: 'waDelivery.verification.NOT_SENT',
};

export const RETRY_BLOCK_KEYS: KeyMap = {
  NOT_FAILED: 'waDelivery.drawer.retryBlock.NOT_FAILED',
  ONE_TIME_CODE: 'waDelivery.drawer.retryBlock.ONE_TIME_CODE',
  CAMPAIGN_RECIPIENT: 'waDelivery.drawer.retryBlock.CAMPAIGN_RECIPIENT',
  OTHER_PROVIDER: 'waDelivery.drawer.retryBlock.OTHER_PROVIDER',
};

export const LEVEL_KEYS: KeyMap = {
  OK: 'waDelivery.health.level.OK',
  WARN: 'waDelivery.health.level.WARN',
  FAIL: 'waDelivery.health.level.FAIL',
};

export const HEALTH_CHECK_KEYS: KeyMap = {
  SECRET_CONFIGURED: 'waDelivery.health.check.SECRET_CONFIGURED',
  PROJECT_API_CONFIGURED: 'waDelivery.health.check.PROJECT_API_CONFIGURED',
  RECEIPTS_ARRIVING: 'waDelivery.health.check.RECEIPTS_ARRIVING',
  PROCESSING_FAILURES: 'waDelivery.health.check.PROCESSING_FAILURES',
  REJECTED_POSTS: 'waDelivery.health.check.REJECTED_POSTS',
  RECONCILER: 'waDelivery.health.check.RECONCILER',
};

export const PREFLIGHT_CHECK_KEYS: KeyMap = {
  CAMPAIGN: 'waDelivery.preflight.check.CAMPAIGN',
  TEMPLATE_APPROVED: 'waDelivery.preflight.check.TEMPLATE_APPROVED',
  NUMBER: 'waDelivery.preflight.check.NUMBER',
  CONSENT: 'waDelivery.preflight.check.CONSENT',
  PARAMS: 'waDelivery.preflight.check.PARAMS',
};

export const WEBHOOK_RESULT_KEYS: KeyMap = {
  ACCEPTED: 'waDelivery.webhook.resultLabel.ACCEPTED',
  REJECTED: 'waDelivery.webhook.resultLabel.REJECTED',
};

export const PROCESSING_KEYS: KeyMap = {
  RECEIVED: 'waDelivery.webhook.processingLabel.RECEIVED',
  PROCESSED: 'waDelivery.webhook.processingLabel.PROCESSED',
  DUPLICATE: 'waDelivery.webhook.processingLabel.DUPLICATE',
  UNMATCHED: 'waDelivery.webhook.processingLabel.UNMATCHED',
  FAILED: 'waDelivery.webhook.processingLabel.FAILED',
};

/** Green only once WhatsApp has reported it; accepted-but-silent stays neutral. */
export const DELIVERY_COLORS: StatusColorMap = {
  DELIVERED: 'success',
  READ: 'success',
  REPLIED: 'success',
  SUBMITTED: 'info',
  SENT: 'info',
  FAILED: 'error',
  REJECTED: 'error',
  EXPIRED: 'warning',
  SKIPPED: 'warning',
  UNKNOWN: 'warning',
};

export const LEVEL_COLORS: StatusColorMap = { OK: 'success', WARN: 'warning', FAIL: 'error' };

export const PROCESSING_COLORS: StatusColorMap = {
  PROCESSED: 'success',
  RECEIVED: 'info',
  UNMATCHED: 'warning',
  FAILED: 'error',
};

/** The label for a code; a code this build does not know shows as itself. */
export const labelOf = (t: Translate, keys: KeyMap, code: string): string => {
  const key = keys[code];
  return key ? t(key) : code;
};

/** Filter options for a table column: every known code, labelled. */
export const optionsOf = (t: Translate, keys: KeyMap) => Object.keys(keys).map((value) => ({ value, label: labelOf(t, keys, value) }));

/** A rate the server already gives as a percentage, to one decimal. */
export const percent = (t: Translate, value: number) => t('waDelivery.stats.percent', { vars: { value: value.toFixed(1) } });

/** The message of an Apollo or plain error, for a toast. */
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
