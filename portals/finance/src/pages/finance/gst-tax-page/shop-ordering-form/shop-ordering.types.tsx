import type { ShopOrderingValues } from '@duncit/forms/schemas';

export type { ShopOrderingValues };

export interface ShopOrderingFormProps {
  /** What Finance has saved: the form opens on it and re-opens on it after a save. */
  values: ShopOrderingValues;
  /** The pod shop takes orders now, as the server reads it. */
  open: boolean;
  busy: boolean;
  errorMessage?: string | null;
  onSubmit: (values: ShopOrderingValues) => Promise<void> | void;
}
