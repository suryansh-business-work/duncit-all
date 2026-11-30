import { z } from 'zod';
import type { Translator } from '@duncit/app-settings';

export const duplicateListSchema = (t: Translator['t']) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('marketing.audiences.duplicate.nameRequired'))
      .max(120, t('marketing.audiences.duplicate.nameTooLong')),
  });

export type DuplicateListValues = z.infer<ReturnType<typeof duplicateListSchema>>;
