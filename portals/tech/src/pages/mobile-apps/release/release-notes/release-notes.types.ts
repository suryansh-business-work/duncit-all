import { z } from 'zod';
import { LISTING_LIMITS } from '../../../app-builds/store-listing/store-listing.types';

export const RELEASE_NOTES_MAX = LISTING_LIMITS.whats_new;

export interface ReleaseNotesMessages {
  required: string;
  tooLong: string;
}

/** "What's new": the store's own limit, and the server checks the same on save. */
export const releaseNotesSchema = (m: ReleaseNotesMessages) =>
  z.object({ whats_new: z.string().trim().min(1, m.required).max(RELEASE_NOTES_MAX, m.tooLong) });

export type ReleaseNotesValues = z.infer<ReturnType<typeof releaseNotesSchema>>;
