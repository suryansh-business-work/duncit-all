import type { AisensyNumberValues } from '@duncit/forms/schemas';
import type { AisensyRow } from '../../pages/whatsapp-bots/queries';

/** The shared rule (@duncit/forms/schemas): a name, an optional phone and Project ID, write-only keys. */
export {
  aisensyNumberDefaults,
  aisensyNumberValuesOf,
  makeAisensyNumberSchema,
  toSaveAisensyNumberInput,
} from '@duncit/forms/schemas';

export type AisensyNumberFormValues = AisensyNumberValues;

export interface AisensyNumberFormProps {
  open: boolean;
  /** The number being edited; null adds a new one. */
  number: AisensyRow | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: AisensyNumberFormValues) => void | Promise<void>;
}
