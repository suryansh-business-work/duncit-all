import type { Types } from 'mongoose';
import { WebsiteContentModel } from '@modules/content/websiteContent/websiteContent.model';
import { slugify } from '@modules/content/websiteContent/websiteContent.service';
import { careerSettingsService } from '@modules/content/careers/careerSettings.service';
import { openJobsFilter } from '@modules/content/careers/jobStatus';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { findPublic, type Clause } from '../websiteSearch.find';
import { snippetOf } from '../websiteSearch.text';
import type { WebsiteSearchProvider, WebsiteSearchUrls } from '../websiteSearch.types';
import { picture } from './media';

interface ContentRow {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  summary?: string;
  body?: string;
  category?: string;
  image_url?: string;
}

/** The entries of one page type, each linking to its page on duncit.com. */
function contentProvider(
  base: () => Promise<Clause>,
  address: (row: ContentRow, urls: WebsiteSearchUrls) => string
): WebsiteSearchProvider {
  return async ({ words, limit, urls }) => {
    const { docs, total } = await findPublic<ContentRow>(
      WebsiteContentModel,
      {
        base: await base(),
        titleFields: ['title'],
        elsewhere: (_word, rx) => [{ summary: rx }, { body: rx }, { category: rx }],
        sort: { sort_order: 1, published_at: -1, _id: -1 },
        select: 'title slug summary body category image_url',
      },
      words,
      limit
    );
    const hits = docs.map((row) => ({
      id: String(row._id),
      title: row.title,
      snippet: snippetOf([row.summary, row.body].filter(Boolean).join(' '), words),
      url: address(row, urls),
      image_url: picture(row.image_url),
      place: row.category ?? '',
      starts_at: '',
    }));
    return { total, hits };
  };
}

/** An offering waits for its feature flag exactly as the /solutions list does. */
async function solutionsBase(): Promise<Clause> {
  const base = { type: 'SOLUTIONS', is_published: true, audience: { $ne: '' } };
  const flags: string[] = await WebsiteContentModel.distinct('feature_flag', base);
  const off: string[] = [];
  for (const flag of flags.filter(Boolean)) {
    if (!(await isFeatureEnabled(flag))) off.push(flag);
  }
  return { ...base, feature_flag: { $nin: off } };
}

export const searchSolutions = contentProvider(
  solutionsBase,
  (row, urls) => `${urls.websiteUrl}/solutions/${slugify(row.category ?? '')}/${encodeURIComponent(row.slug)}`
);

export const searchBlogs = contentProvider(
  async () => ({ type: 'BLOG', is_published: true }),
  (row, urls) => `${urls.websiteUrl}/blog/${encodeURIComponent(row.slug)}`
);

/** Newsroom entries have no page of their own; the newsroom lists them. */
export const searchNews = contentProvider(
  async () => ({ type: 'NEWSROOM', is_published: true }),
  (_row, urls) => `${urls.websiteUrl}/newsroom`
);

/** The roles /careers lists: closed ones only when the Careers settings say so. */
export const searchCareers = contentProvider(
  async () => {
    const settings = await careerSettingsService.get();
    return { type: 'CAREERS', is_published: true, ...(settings.show_closed_jobs ? {} : openJobsFilter()) };
  },
  (row, urls) => `${urls.websiteUrl}/careers/${encodeURIComponent(row.slug)}`
);
