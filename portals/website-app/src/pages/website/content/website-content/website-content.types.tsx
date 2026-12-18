import { z } from 'zod';
import { SOLUTION_AUDIENCES, type SolutionAudience } from '@duncit/utils';
import type { WebsiteContentItem, WebsitePageType } from '../queries';

/** A URL, mailto:, or tel: link — or empty. Mirrors the old Yup `linkSchema`. */
const isValidLink = (value: string): boolean => {
  if (!value) return true;
  if (/^(mailto:|tel:)/i.test(value)) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const linkSchema = z
  .string()
  .trim()
  .refine(isValidLink, 'Use a valid URL, mailto, or tel link');

export const websiteContentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(160, 'Title must be 160 characters or fewer'),
  slug: z.string().trim().max(180, 'Slug must be 180 characters or fewer'),
  summary: z.string().trim().max(500, 'Summary must be 500 characters or fewer'),
  body: z.string().max(50_000, 'Body is too long'),
  category: z.string().trim().max(80, 'Category must be 80 characters or fewer'),
  image_url: linkSchema,
  cta_label: z.string().trim().max(60, 'CTA label must be 60 characters or fewer'),
  cta_url: linkSchema,
  published_at: z.string().nullable(),
  is_published: z.boolean(),
  sort_order: z.coerce
    .number({ error: 'Sort order must be a number' })
    .int('Sort order must be a whole number')
    .min(0, 'Sort order must be 0 or greater')
    .max(9999, 'Sort order is too large'),
  // SOLUTIONS only (see websiteContentSchemaFor); every other type sends neither.
  audience: z.union([z.enum(SOLUTION_AUDIENCES), z.literal('')]).default(''),
  coming_soon: z.boolean().default(false),
  // SOLUTIONS only: the Tech portal flag it waits for; '' shows it always.
  feature_flag: z.string().trim().max(80).default(''),
});

/**
 * The schema for one page type. A solution is listed under an audience and a
 * category on duncit.com/solutions (its URL is /solutions/<category>/<slug>),
 * so both are required there — the server refuses one without them too.
 */
export const websiteContentSchemaFor = (type: WebsitePageType, t: (key: string) => string) =>
  websiteContentSchema.superRefine((values, ctx) => {
    if (type !== 'SOLUTIONS') return;
    if (!values.audience) ctx.addIssue({ code: 'custom', path: ['audience'], message: t('websiteApp.form.audienceRequired') });
    if (!values.category) ctx.addIssue({ code: 'custom', path: ['category'], message: t('websiteApp.form.categoryRequired') });
  });

export type WebsiteContentFormValues = z.infer<typeof websiteContentSchema>;

/** Shape sent to the createWebsiteContent / updateWebsiteContent mutations. */
export interface WebsiteContentInput
  extends Omit<WebsiteContentFormValues, 'published_at' | 'slug' | 'audience'> {
  type: WebsitePageType;
  audience: SolutionAudience | null;
  slug?: string;
  published_at: string | null;
}

export const blankValues = (): WebsiteContentFormValues => ({
  title: '',
  slug: '',
  summary: '',
  body: '',
  category: '',
  image_url: '',
  cta_label: '',
  cta_url: '',
  published_at: new Date().toISOString(),
  is_published: true,
  sort_order: 0,
  audience: '',
  coming_soon: false,
  feature_flag: '',
});

export const toFormValues = (item: WebsiteContentItem): WebsiteContentFormValues => ({
  title: item.title ?? '',
  slug: item.slug ?? '',
  summary: item.summary ?? '',
  body: item.body ?? '',
  category: item.category ?? '',
  image_url: item.image_url ?? '',
  cta_label: item.cta_label ?? '',
  cta_url: item.cta_url ?? '',
  published_at: item.published_at ? new Date(item.published_at).toISOString() : '',
  is_published: item.is_published !== false,
  sort_order: item.sort_order ?? 0,
  audience: item.audience ?? '',
  coming_soon: item.coming_soon === true,
  feature_flag: item.feature_flag,
});

export const toContentInput = (
  values: WebsiteContentFormValues,
  type: WebsitePageType,
): WebsiteContentInput => ({
  type,
  title: values.title,
  slug: values.slug || undefined,
  summary: values.summary,
  body: values.body,
  category: values.category,
  image_url: values.image_url,
  cta_label: values.cta_label,
  cta_url: values.cta_url,
  published_at: values.published_at ? new Date(values.published_at).toISOString() : null,
  is_published: values.is_published,
  sort_order: Number(values.sort_order) || 0,
  // Only a solution is filed under an audience or flagged coming soon.
  audience: type === 'SOLUTIONS' && values.audience ? values.audience : null,
  coming_soon: type === 'SOLUTIONS' && values.coming_soon,
  feature_flag: type === 'SOLUTIONS' ? values.feature_flag : '',
});
