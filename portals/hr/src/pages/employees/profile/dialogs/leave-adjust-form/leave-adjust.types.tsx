import type { LeaveAdjustmentValues } from '@duncit/forms/schemas';

export type LeaveAdjustFormValues = LeaveAdjustmentValues;

export interface LeaveAdjustFormProps {
  /** The paid leave types whose balance can be adjusted. */
  types: readonly { value: string; label: string }[];
  /** Resolves true once saved. */
  onSubmit: (values: LeaveAdjustFormValues) => Promise<boolean>;
  onCancel: () => void;
}
