import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { componentSchema, LIMITS, wholeNumber, type ComponentRules, type Problem } from '../component-form';
import { SITES, type ExperienceFormValues } from '../types';

/** The rules both records share. Each system adds its own on top. */

export const RECORD_LIMITS = {
  name: { min: 3, max: 80 },
  description: 500,
  priority: [0, 100],
} as const;

export const FIRST_PRIORITY = '50';

const tooLong = (t: Translate, max: number) => t('marketing.websiteExperience.error.tooLong', { vars: { max: String(max) } });

export const recordShape = (t: Translate, rules: ComponentRules) => ({
  name: z
    .string()
    .trim()
    .min(RECORD_LIMITS.name.min, t('marketing.websiteExperience.error.tooShort', { vars: { min: String(RECORD_LIMITS.name.min) } }))
    .max(RECORD_LIMITS.name.max, tooLong(t, RECORD_LIMITS.name.max)),
  description: z.string().trim().max(RECORD_LIMITS.description, tooLong(t, RECORD_LIMITS.description)),
  sites: z.array(z.enum(SITES)).min(rules.complete ? 1 : 0, t('marketing.websiteExperience.error.site')),
  components: z.array(componentSchema(t, rules)).max(LIMITS.components, t('marketing.websiteExperience.error.tooMany', { vars: { max: String(LIMITS.components) } })),
  starts_at: z.string(),
  ends_at: z.string(),
  timezone: z.string().min(1, t('marketing.websiteExperience.error.required')),
  priority: wholeNumber(t, RECORD_LIMITS.priority),
});

/** What has to hold between the components: something shows, and there is one page at most. */
export function componentsProblems({ components }: Pick<ExperienceFormValues, 'components'>, complete: boolean, t: Translate): Problem[] {
  const pages = components.filter(({ placement }) => placement === 'PAGE').length;
  if (pages > 1) return [{ path: ['components'], message: t('marketing.websiteExperience.error.onePage') }];
  const nothing = complete && !components.some(({ enabled }) => enabled);
  return nothing ? [{ path: ['components'], message: t('marketing.websiteExperience.error.nothingShows') }] : [];
}

export const isBefore = (one: string, other: string): boolean => new Date(one) < new Date(other);

/** An end that comes after its start. */
export function windowProblems(startsAt: string, endsAt: string, path: Problem['path'], t: Translate): Problem[] {
  if (!startsAt || !endsAt || isBefore(startsAt, endsAt)) return [];
  return [{ path, message: t('marketing.websiteExperience.error.endFirst') }];
}

export function addProblems(context: z.RefinementCtx, problems: readonly Problem[]): void {
  for (const problem of problems) context.addIssue({ code: 'custom', ...problem });
}
