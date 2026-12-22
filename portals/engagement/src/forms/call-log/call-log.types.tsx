import type { EngagementCallLogOutput, EngagementCallLogValues } from '@duncit/forms/schemas';

export type { EngagementCallLogOutput, EngagementCallLogValues };

export interface CallLogFormProps {
  /** Resolves true once the call is saved. */
  onSubmit: (values: EngagementCallLogOutput) => Promise<boolean>;
  onCancel: () => void;
}
