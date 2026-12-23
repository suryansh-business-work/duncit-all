import type { VenueFeedbackCategory } from '@duncit/gql-types';
import type { VenueFeedbackFormValues } from '@duncit/utils';

// The schema, values, defaults and the input mapper are shared with the native
// app (@duncit/forms/schemas, @duncit/utils); this file keeps only the form's props.
export { makeVenueFeedbackSchema } from '@duncit/forms/schemas';
export { venueFeedbackDefaults, type VenueFeedbackFormValues } from '@duncit/utils';

export interface VenueFeedbackFormProps {
  /** The visit's starting values: blank, or the feedback already given on it. */
  defaultValues: VenueFeedbackFormValues;
  /** Only the categories this venue asks about (no food question at a venue without food). */
  categories: readonly VenueFeedbackCategory[];
  /** Feedback was already given on this visit: sending again updates it. */
  editing: boolean;
  submitting: boolean;
  /** The send failed — already a sentence. */
  error: string | null;
  onDismissError: () => void;
  onSubmit: (values: VenueFeedbackFormValues) => void | Promise<void>;
}
