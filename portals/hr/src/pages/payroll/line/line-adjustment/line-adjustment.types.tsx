import type { PayrollAdjustmentValues } from '@duncit/forms/schemas';

export type LineAdjustmentValues = PayrollAdjustmentValues;

export interface LineAdjustmentFormProps {
  /** The salary's currency, shown beside the amount. */
  currency: string;
  /** Resolves true once added; the form then clears for the next one. */
  onSubmit: (values: LineAdjustmentValues) => Promise<boolean>;
  onCancel: () => void;
}
