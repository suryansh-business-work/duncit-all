import { crmSplitSurveySections, type CrmSurveySection } from '@duncit/utils';

import type { SurveyQuestion } from '@/graphql/onboarding-survey';

export type SurveySection = CrmSurveySection<SurveyQuestion>;

/**
 * Split a flat question list into stepper sections — one step per SECTION
 * heading, the same split the CRM lead survey uses (@duncit/utils). Questions
 * before the first section fall under `fallbackTitle` ('Details' when left out).
 */
export const splitSections = (
  questions: SurveyQuestion[],
  fallbackTitle?: string,
): SurveySection[] => crmSplitSurveySections(questions, fallbackTitle);
