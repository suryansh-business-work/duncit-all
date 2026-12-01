import type { RowRange } from '@duncit/utils';

import type { Translate } from '../schemas/translate';

/** The surface's own translator; a plural picks its form from `count`. */
export type RowRangeTranslate = (key: string, options?: Parameters<Translate>[1] & { count?: number }) => string;

export interface RowRangeFormProps {
  /** Id the dialog's submit button points at. */
  formId: string;
  /** How many rows the view has. */
  total: number;
  t: RowRangeTranslate;
  onSubmit: (range: RowRange) => void;
}

export interface SelectRowsDialogProps {
  open: boolean;
  total: number;
  t: RowRangeTranslate;
  onClose: () => void;
  onSelect: (range: RowRange) => void;
}
