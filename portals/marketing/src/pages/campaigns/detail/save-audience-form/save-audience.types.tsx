import { z } from 'zod';
import type { T } from '../../labels';
import { NAME_MAX, NAME_MIN } from '../../wizard/schema';

export interface SaveAudienceValues {
  name: string;
}

export const saveAudienceSchema = (t: T) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(NAME_MIN, t('marketing.campaigns.basics.nameShort', { vars: { min: NAME_MIN } }))
      .max(NAME_MAX, t('marketing.campaigns.basics.nameLong', { vars: { max: NAME_MAX } })),
  });

export interface SaveAudienceFormProps {
  defaultName: string;
  busy: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (values: SaveAudienceValues) => void;
}
