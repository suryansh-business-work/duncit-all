import type { CrmTone } from '@duncit/utils';

/** The theme colour each shared tone is drawn in — the same mapping the app's ToneChip uses. */
export const WA_TONE_COLOR = {
  success: 'success',
  error: 'danger',
  warning: 'warning',
  info: 'info',
  default: 'muted',
} as const satisfies Record<CrmTone, string>;
