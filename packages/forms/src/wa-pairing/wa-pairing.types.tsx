import type { Translate } from '../schemas/translate';
import type { WaPairingValues } from '../schemas/wa-pairing';

export type WaPairingFormValues = WaPairingValues;

export interface WaPairingFormProps {
  /** The surface's own translator: the labels and the schema's sentences come from `crmWaGen.accounts.*`. */
  t: Translate;
  submitting?: boolean;
  /** Why the code was refused, shown above the field. */
  error?: string | null;
  /** A code is already shown: the button asks for a new one. */
  hasCode?: boolean;
  onSubmit: (values: WaPairingFormValues) => void | Promise<void>;
}
