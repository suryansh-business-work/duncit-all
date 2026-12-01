import type { AiLimitStateKey } from '@duncit/utils';

/** Each state's colour token — the same tones MUI draws with (AI_STATE_TONES). */
export const STATE_COLORS: Readonly<
  Record<AiLimitStateKey, '$success' | '$warning' | '$danger' | '$primary'>
> = {
  OK: '$success',
  NEAR: '$warning',
  REACHED: '$danger',
  BLOCKED: '$danger',
  UNLIMITED: '$primary',
};
