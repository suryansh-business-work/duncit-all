import type { StudioLoginSlidesValues } from '@duncit/forms/schemas';

export interface StudioLoginFormProps {
  /** The app's name, for the copy ("the Venue Studio sign-in screen"). */
  name: string;
  initialValues: StudioLoginSlidesValues;
  saving: boolean;
  /** The server's refusal of the last save, if any. */
  error: string | null;
  onSubmit: (values: StudioLoginSlidesValues) => Promise<void>;
}
