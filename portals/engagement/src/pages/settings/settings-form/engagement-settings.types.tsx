import type { EngagementSettingsOutput, EngagementSettingsValues } from '@duncit/forms/schemas';

export type { EngagementSettingsOutput, EngagementSettingsValues };

export interface EngagementSettingsFormProps {
  initial: EngagementSettingsOutput;
  /** Resolves true once saved. */
  onSubmit: (values: EngagementSettingsOutput) => Promise<boolean>;
}
