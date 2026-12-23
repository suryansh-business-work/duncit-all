import { NOTETAKER_NOTE_LISTS, type NotetakerNoteList } from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/**
 * A meeting's notes and action items — the portal's Summary and Action items
 * tabs, with the same rules: the shared schema (@duncit/forms/schemas
 * `makeNotetakerNotesSchema`) and its value / input converters.
 */
export {
  makeNotetakerNotesSchema,
  toNotetakerNotesInput,
  toNotetakerNotesValues,
  type NotetakerNotesValues,
} from '@duncit/forms/schemas';

export const NOTE_LISTS = NOTETAKER_NOTE_LISTS;
export type NoteList = NotetakerNoteList;

/** Each list's heading, as the portal words it (literal keys, so the localization gate sees them). */
const LIST_LABEL: Record<NotetakerNoteList, (t: Translate) => string> = {
  decisions: (t) => t('notetaker.notes.decisions'),
  blockers: (t) => t('notetaker.notes.blockers'),
  requirements: (t) => t('notetaker.notes.requirements'),
  objections: (t) => t('notetaker.notes.objections'),
  commitments: (t) => t('notetaker.notes.commitments'),
  follow_ups: (t) => t('notetaker.notes.follow_ups'),
  completed_work: (t) => t('notetaker.notes.completed_work'),
  outputs: (t) => t('notetaker.notes.outputs'),
};

export const noteListLabel = (list: NotetakerNoteList, t: Translate) => LIST_LABEL[list](t);
