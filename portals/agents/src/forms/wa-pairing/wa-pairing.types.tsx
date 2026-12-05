import type { WaPairingValues } from '@duncit/forms/schemas';

/** Linking a WhatsApp number with a code: the shared rule the CRM portal and the Duncit CRM app check with too. */
export { makeWaPairingSchema as waPairingSchema } from '@duncit/forms/schemas';

export type WaPairingFormValues = WaPairingValues;

export interface WaPairingFormProps {
  submitting?: boolean;
  /** Why the code was refused, shown above the field. */
  error?: string | null;
  /** A code is already shown: the button asks for a new one. */
  hasCode?: boolean;
  onSubmit: (values: WaPairingFormValues) => void | Promise<void>;
}
