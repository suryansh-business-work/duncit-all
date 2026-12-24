import { STAFF_LEARNING_CARDS } from '../../lib/queries';
import type { LearningCard, LearningLanguage } from '../../lib/types';
import { useStaffPages, type StaffPages } from '../../lib/useStaffPages';

/** One portal's videos as cards, one per video in the chosen language, every page of them. */
export function useLearningCards(portal: string, search: string, language: LearningLanguage): StaffPages<LearningCard> {
  return useStaffPages<LearningCard>(STAFF_LEARNING_CARDS, { portal, search: search === '' ? null : search, language });
}
