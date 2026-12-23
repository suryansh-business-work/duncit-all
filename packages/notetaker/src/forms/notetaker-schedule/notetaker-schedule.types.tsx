import type { NotetakerScheduleValues } from '@duncit/forms/schemas';

/** The shared rule (@duncit/forms/schemas): a title, a Google Meet link, now or a future time, and the consent box ticked. */
export {
  NOTETAKER_LANGUAGES,
  makeNotetakerScheduleSchema,
  notetakerScheduleDefaults,
  toNotetakerScheduleInput,
  type NotetakerScheduleLink,
} from '@duncit/forms/schemas';

export type NotetakerScheduleFormValues = NotetakerScheduleValues;

export interface NotetakerScheduleFormProps {
  open: boolean;
  /** Where the form opens: Join now or Schedule. */
  initial: Partial<NotetakerScheduleFormValues>;
  /** The record the meeting is about, shown above the fields; null = none. */
  aboutLabel?: string | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: NotetakerScheduleFormValues) => void | Promise<void>;
}
