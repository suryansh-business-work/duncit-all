import type { StudioLoginSlidesValues } from '@duncit/forms/schemas';

export interface StudioLoginFormProps {
  /** What these pictures are for, shown above them. */
  intro: string;
  /** What the app shows while none are set. */
  emptyText: string;
  /** How many it takes; a login slider's limit when left out. */
  max?: number;
  /** Prefix of the form's test ids. */
  testId?: string;
  initialValues: StudioLoginSlidesValues;
  saving: boolean;
  /** The server's refusal of the last save, if any. */
  error: string | null;
  onSubmit: (values: StudioLoginSlidesValues) => Promise<void>;
}
