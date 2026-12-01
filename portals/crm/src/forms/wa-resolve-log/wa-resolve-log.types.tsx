import type { WaResolveLogFormValues } from './wa-resolve-log.schema';

export interface WaResolveLogFormProps {
  /** How many logs are being marked. */
  count: number;
  busy: boolean;
  error?: string | null;
  onSubmit: (values: WaResolveLogFormValues) => void;
}

export type { WaResolveLogFormValues };
