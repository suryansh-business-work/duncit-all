import type { Control } from 'react-hook-form';
import type { GstCategoriesOutput, GstCategoriesValues } from '@duncit/forms/schemas';
import type { RhfSelectOption } from '@duncit/forms';

export type { GstCategoriesOutput, GstCategoriesValues };

export type CategoriesControl = Control<GstCategoriesValues, unknown, GstCategoriesOutput>;

export interface CategoryRatesFormProps {
  values: GstCategoriesValues;
  /** The event categories a row can name. */
  categoryOptions: readonly RhfSelectOption[];
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: GstCategoriesOutput) => Promise<void> | void;
}
