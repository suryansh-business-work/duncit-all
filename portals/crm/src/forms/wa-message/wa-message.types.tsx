import type { WaMessageFormValues } from './wa-message.schema';

export interface WaMessageFormProps {
  /** The person cannot be written to; every control is off. */
  disabled?: boolean;
  sending?: boolean;
  /** Why the last message was not sent, shown above the fields. */
  error?: string | null;
  /** Enables Write with AI for this lead. */
  leadId?: string;
  /** Text to start from, e.g. a reply AI suggested. A new value replaces what is typed. */
  initialText?: string;
  /** Resolves to whether the message went out; only then the form empties. */
  onSubmit: (values: WaMessageFormValues) => Promise<boolean>;
}

export type { WaMessageFormValues };
