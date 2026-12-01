import type { StepKey } from '../errors';

/** The steps of both editors. */
export const STEP_LABEL: Readonly<Record<StepKey, string>> = {
  basics: 'marketing.websiteExperience.step.basics',
  placement: 'marketing.websiteExperience.step.placement',
  content: 'marketing.websiteExperience.step.content',
  rules: 'marketing.websiteExperience.step.rules',
  schedule: 'marketing.websiteExperience.step.schedule',
  review: 'marketing.websiteExperience.step.review',
};
