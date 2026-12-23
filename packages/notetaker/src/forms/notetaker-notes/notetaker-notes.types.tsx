import type { NotetakerNotesShape, NotetakerNotesValues } from '@duncit/forms/schemas';

/** The shared rule (@duncit/forms/schemas): the notes' summary and lists, each line within its limit, empty lines dropped. */
export { NOTETAKER_NOTE_LISTS, makeNotetakerNotesSchema, toNotetakerNotesInput, toNotetakerNotesValues, type NotetakerNoteList } from '@duncit/forms/schemas';

export type NotetakerNotesFormValues = NotetakerNotesValues;

/** The Summary tab and the Action items tab each edit one part of the same notes, and save them whole. */
export interface NotetakerNotesFormProps {
  notes: NotetakerNotesShape;
  submitting?: boolean;
  onSubmit: (notes: NotetakerNotesShape) => void | Promise<void>;
}
