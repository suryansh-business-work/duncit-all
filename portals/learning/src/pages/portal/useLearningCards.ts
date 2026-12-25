import { STAFF_LEARNING_CARDS } from '../../lib/queries';
import type { LearningCard, LearningLanguage } from '../../lib/types';
import { STAFF_PAGE_SIZE, useStaffPages, type StaffPages } from '../../lib/useStaffPages';

export interface LearningCardsRequest {
  portal: string;
  language: LearningLanguage;
  /** Server search over titles, descriptions and playlist names; '' for none. */
  search?: string;
  /** Only this playlist's videos ("unfiled" for those in none). */
  playlistSlug?: string;
}

/** The variables of `StaffLearningCards`, one builder so a cached answer can be read back. */
export const cardVariables = ({ portal, language, search = '', playlistSlug }: Readonly<LearningCardsRequest>) => ({
  portal,
  search: search === '' ? null : search,
  language,
  ...(playlistSlug ? { playlist_slug: playlistSlug } : {}),
});

/** The first-page variables, as the cache keys the whole answer. */
export const firstPageVariables = (request: Readonly<LearningCardsRequest>) => ({ ...cardVariables(request), page: 1, page_size: STAFF_PAGE_SIZE });

/** One portal's videos as cards, one per video in the chosen language, every page of them. */
export function useLearningCards(request: Readonly<LearningCardsRequest>, skip = false): StaffPages<LearningCard> {
  return useStaffPages<LearningCard>(STAFF_LEARNING_CARDS, cardVariables(request), { skip });
}
