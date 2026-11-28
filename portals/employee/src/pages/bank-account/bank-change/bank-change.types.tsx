import type { BankChangeOutput, BankChangeValues } from '@duncit/forms/schemas';

export type BankChangeFormValues = BankChangeValues;

/** The API's BankChangeRequestInput, with this dialog's one client_request_id. */
export type BankChangeFormOutput = BankChangeOutput;

export interface BankChangeFormProps {
  onCancel: () => void;
  /** Resolves true once HR has the request. */
  onSubmit: (input: BankChangeFormOutput) => Promise<boolean>;
}
