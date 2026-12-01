import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';

export interface SwitchFormValues {
  reason: string;
}

/** The server's own limits for the reason. */
export const REASON = { min: 3, max: 300 } as const;

export const switchSchema = (t: Translate = fallbackT) =>
  z.object({
    reason: z
      .string()
      .trim()
      .min(REASON.min, t('marketing.websiteExperience.safety.reasonShort'))
      .max(REASON.max, t('marketing.websiteExperience.error.tooLong', { vars: { max: String(REASON.max) } })),
  });

export interface SwitchFormProps {
  /** What pressing it does. */
  turnsOn: boolean;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (values: SwitchFormValues) => void;
  onCancel: () => void;
}
