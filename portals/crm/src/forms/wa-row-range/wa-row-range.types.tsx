import type { WaRowRange } from '@duncit/utils';

export interface WaRowRangeFormProps {
  /** Id the dialog's submit button points at. */
  formId: string;
  /** How many rows the view has. */
  total: number;
  onSubmit: (range: WaRowRange) => void;
}
