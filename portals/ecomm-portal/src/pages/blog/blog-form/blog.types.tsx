import { z } from 'zod';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreBlogPost } from '../../../queries/blog';

/** Mirrors the server's `StoreBlogPostInput`. */
export const makeBlogSchema = (t: Translate) => {
  const rules = makeRules(t);
  return z.object({
    title: rules.requiredText(120),
    slug: rules.optionalText(120),
    topic: rules.optionalText(40),
    excerpt: rules.optionalText(240),
    content_html: z.string(),
    image_url: rules.optionalHttpsUrl(),
    dark_image_url: rules.optionalHttpsUrl(),
    image_alt: rules.optionalText(160),
    published_at: rules.requiredText(40),
    is_active: z.boolean(),
    ...rules.seo(),
  });
};

export type BlogValues = z.infer<ReturnType<typeof makeBlogSchema>>;

/** The form's starting values: a blank, live post dated now when creating. */
export const toBlogValues = (post: StoreBlogPost | null): BlogValues => ({
  title: post?.title ?? '',
  slug: post?.slug ?? '',
  topic: post?.topic ?? '',
  excerpt: post?.excerpt ?? '',
  content_html: post?.content_html ?? '',
  image_url: post?.image_url ?? '',
  dark_image_url: post?.dark_image_url ?? '',
  image_alt: post?.image_alt ?? '',
  published_at: post?.published_at ?? new Date().toISOString(),
  is_active: post?.is_active ?? true,
  seo_title: post?.seo_title ?? '',
  seo_description: post?.seo_description ?? '',
});
