import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { descriptionRule, nameRule } from '../../builder/details-form/details.types';

export const buildCreateSchema = (t: Translate) => z.object({ name: nameRule(t), description: descriptionRule(t) });

export type CreateValues = z.infer<ReturnType<typeof buildCreateSchema>>;

export interface CreateFormProps {
  formId: string;
  onSubmit: (values: CreateValues) => Promise<void>;
}
