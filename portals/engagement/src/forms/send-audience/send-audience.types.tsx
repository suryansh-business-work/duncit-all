import type { EngagementAudienceValues } from '@duncit/forms/schemas';

export type { EngagementAudienceValues };

export interface SendAudienceFormProps {
  /** The name the audience starts with; the desk can change it. */
  defaultName: string;
  /** Resolves true once the audience is made. */
  onSubmit: (values: EngagementAudienceValues) => Promise<boolean>;
  onCancel: () => void;
}
