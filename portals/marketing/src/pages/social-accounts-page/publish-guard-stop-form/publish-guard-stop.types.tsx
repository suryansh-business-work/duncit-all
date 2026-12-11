import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialPublishGuard } from '../publish-guard/publishGuard.queries';

/** The server keeps the same bound (social.publishGuard.model.ts GUARD_LIMITS.reasonLength). */
export const STOP_REASON_MAX = 300;

export interface PublishGuardStopValues {
  reason: string;
}

export const publishGuardStopSchema = (t: Translate) =>
  z.object({
    reason: z
      .string()
      .trim()
      .min(1, t('marketing.socialGuard.reasonRequired'))
      .max(STOP_REASON_MAX, t('marketing.socialTasks.tooLong', { vars: { max: STOP_REASON_MAX } })),
  });

export interface PublishGuardStopFormProps {
  guard: SocialPublishGuard;
  /** A manager may stop and start publishing; anyone else sees whether it runs. */
  canEdit: boolean;
  /** Stop with the reason, or (stopped false) start again. */
  onSubmit: (stopped: boolean, reason: string) => Promise<void> | void;
}
