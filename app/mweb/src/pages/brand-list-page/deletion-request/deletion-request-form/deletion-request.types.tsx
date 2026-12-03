import type { DeletionRequestValues } from '@duncit/forms/schemas';

export type DeletionRequestFormValues = DeletionRequestValues;

export interface DeletionRequestFormProps {
  /** The first and last day the server allows (yyyy-MM-dd). */
  earliest: string;
  latest: string;
  defaultValues: DeletionRequestFormValues;
  busy: boolean;
  /** The server's refusal, shown above the fields. */
  apiError: string | null;
  onSubmit: (values: DeletionRequestFormValues) => void;
  onCancel: () => void;
}
