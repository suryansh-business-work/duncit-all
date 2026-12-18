import { z } from 'zod';
import { VENUE_POS_NOTE_MAX } from '@duncit/utils';
import type { VenueSmartT } from '../../shared/copy';

/** The whole order's note for the kitchen; empty takes it off the bill. */
export const makeNoteSchema = (t: VenueSmartT) =>
  z.object({
    note: z
      .string()
      .trim()
      .max(VENUE_POS_NOTE_MAX, t('venueSmartPos.common.tooLong', { vars: { max: VENUE_POS_NOTE_MAX } })),
  });

export type NoteValues = z.infer<ReturnType<typeof makeNoteSchema>>;
