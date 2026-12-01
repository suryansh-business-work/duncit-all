import type { WaAiMessageValues } from '@duncit/forms/schemas';

export interface WaAiWriteFormProps {
  busy: boolean;
  /** A draft was already written, so the button offers another one. */
  again: boolean;
  onSubmit: (values: WaAiMessageValues) => void;
}
