import type { WaPairingFormValues } from './wa-pairing.schema';

export interface WaPairingFormProps {
  submitting?: boolean;
  /** Why the code was refused, shown above the field. */
  error?: string | null;
  /** A code is already shown: the button asks for a new one. */
  hasCode?: boolean;
  onSubmit: (values: WaPairingFormValues) => void | Promise<void>;
}

export type { WaPairingFormValues };
