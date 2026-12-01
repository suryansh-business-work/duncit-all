import type { WaPairingValues } from '@duncit/forms/schemas';

/**
 * Linking a WhatsApp account with its number — the shared rule from
 * @duncit/forms/schemas, so the app refuses what the CRM portal refuses.
 */
export { makeWaPairingSchema, type WaPairingValues } from '@duncit/forms/schemas';

export const waPairingDefaults: WaPairingValues = { phone: '' };

export interface WaPairingFormProps {
  submitting: boolean;
  /** Why the code was refused, shown above the field. */
  error: string | null;
  /** A code is already shown: the button asks for a new one. */
  hasCode: boolean;
  onSubmit: (values: WaPairingValues) => Promise<void>;
}
