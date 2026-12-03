import type { ConnectionFormValues, IntegrationProvider } from '@duncit/forms/schemas';

export type { ConnectionFormValues };

export interface ConnectionFormProps {
  provider: IntegrationProvider;
  defaultValues: ConnectionFormValues;
  /** A production secret is saved: blank secret fields keep it. */
  hasSecret: boolean;
  /** A sandbox secret is saved (ShipRocket). */
  hasSandboxSecret: boolean;
  busy: boolean;
  /** The server's refusal, shown above the fields. */
  apiError: string | null;
  onSave: (values: ConnectionFormValues) => void;
  onCancel: () => void;
}
