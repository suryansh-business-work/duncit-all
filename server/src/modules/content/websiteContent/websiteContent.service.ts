import { GraphQLError } from 'graphql';
import { WebsiteContentModel, type IWebsiteContent, type WebsitePageType } from './websiteContent.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { openJobsFilter } from '@modules/content/careers/jobStatus';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_SOLUTION_OLD_BODIES, VENUE_SMART_SOLUTIONS } from './venueSmartSolutions';

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);

const toPub = (doc: IWebsiteContent) => ({
  id: String(doc._id),
  type: doc.type,
  title: doc.title,
  slug: doc.slug,
  summary: doc.summary ?? '',
  body: doc.body ?? '',
  category: doc.category ?? '',
  image_url: doc.image_url ?? '',
  cta_label: doc.cta_label ?? '',
  cta_url: doc.cta_url ?? '',
  published_at: doc.published_at?.toISOString?.() ?? null,
  is_published: !!doc.is_published,
  sort_order: doc.sort_order ?? 0,
  audience: doc.audience || null,
  coming_soon: Boolean(doc.coming_soon),
  // The schema default fills it on read for a row saved before the field existed.
  feature_flag: doc.feature_flag,
  // The URL segment a solution is filed under — /solutions/<category_slug>/<slug>.
  category_slug: slugify(doc.category ?? ''),
  created_at: doc.created_at?.toISOString?.() ?? '',
  updated_at: doc.updated_at?.toISOString?.() ?? '',
});

function normalizeInput(input: any) {
  const title = String(input.title ?? '').trim();
  const slug = slugify(input.slug || title);
  if (!slug) {
    throw new GraphQLError('Slug could not be generated', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return {
    type: input.type as WebsitePageType,
    title,
    slug,
    summary: input.summary ?? '',
    body: input.body ?? '',
    category: input.category ?? '',
    image_url: input.image_url ?? '',
    cta_label: input.cta_label ?? '',
    cta_url: input.cta_url ?? '',
    published_at: input.published_at ? new Date(input.published_at) : null,
    is_published: input.is_published !== false,
    sort_order: input.sort_order ?? 0,
    // Only a solution is filed under an audience or flagged coming soon.
    audience: input.type === 'SOLUTIONS' ? (input.audience ?? '') : '',
    coming_soon: input.type === 'SOLUTIONS' && input.coming_soon === true,
    ...featureFlagOf(input),
  };
}

/**
 * The flag a solution waits for, only when the input names one: a portal that
 * predates the field never sends it, and its saves keep the stored flag.
 */
function featureFlagOf(input: { type?: unknown; feature_flag?: unknown }): { feature_flag?: string } {
  if (input.feature_flag === undefined) return {};
  return { feature_flag: input.type === 'SOLUTIONS' ? String(input.feature_flag ?? '').trim() : '' };
}

/** The entries to show the public: those with no flag, or whose flag is on (its own switch and its group's). */
async function withoutSwitchedOff(docs: IWebsiteContent[]): Promise<IWebsiteContent[]> {
  const keys = [...new Set(docs.map((doc) => doc.feature_flag).filter(Boolean))];
  const on = new Set<string>();
  await Promise.all(
    keys.map(async (key) => {
      if (await isFeatureEnabled(key)) on.add(key);
    })
  );
  return docs.filter((doc) => !doc.feature_flag || on.has(doc.feature_flag));
}

/** Allowlists for the shared table engine (websiteContentTable — DUNCIT TABLE CONTRACT v1). */
const WEBSITE_CONTENT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['title', 'slug', 'category'],
  sortFields: {
    title: 'title',
    slug: 'slug',
    category: 'category',
    published_at: 'published_at',
    sort_order: 'sort_order',
    is_published: 'is_published',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    type: { type: 'enum' },
    title: { type: 'string' },
    category: { type: 'string' },
    is_published: { type: 'boolean' },
    published_at: { type: 'date' },
    sort_order: { type: 'number' },
    created_at: { type: 'date' },
    audience: { type: 'enum' },
    coming_soon: { type: 'boolean' },
  },
  defaultSort: { sort_order: 1, published_at: -1, created_at: -1 },
};

const blogSeed = [
  {
    type: 'BLOG',
    title: 'How Duncit Turns Local Plans Into Real Friendships',
    slug: 'how-duncit-turns-local-plans-into-real-friendships',
    summary: 'A quick look at how shared intent, nearby venues, and host-led pods make offline connection easier.',
    body: 'Duncit is designed around small, real-world moments. Hosts create pods, venues make space for them, and members join plans that match their energy.',
    category: 'Product',
    image_url: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=900&q=80&auto=format&fit=crop',
    published_at: new Date('2026-04-14T00:00:00.000Z'),
    is_published: true,
    sort_order: 10,
  },
  {
    type: 'BLOG',
    title: 'A Simple Playbook For First-Time Hosts',
    slug: 'simple-playbook-for-first-time-hosts',
    summary: 'Practical ideas for setting expectations, choosing venues, and helping guests feel welcome.',
    body: 'Good hosting starts before the meetup. Pick a clear theme, keep the group size intentional, and share the details guests need to arrive relaxed.',
    category: 'Community',
    image_url: 'https://images.unsplash.com/photo-1543807535-eceef0bc6599?w=900&q=80&auto=format&fit=crop',
    published_at: new Date('2026-04-02T00:00:00.000Z'),
    is_published: true,
    sort_order: 20,
  },
  {
    type: 'BLOG',
    title: 'Why Safety Belongs In The First Version',
    slug: 'why-safety-belongs-in-the-first-version',
    summary: 'The trust basics we care about before a community starts scaling.',
    body: 'Verification, moderation, and clear venue workflows are not future extras. They are the foundation that lets people show up with confidence.',
    category: 'Safety',
    image_url: 'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=900&q=80&auto=format&fit=crop',
    published_at: new Date('2026-03-21T00:00:00.000Z'),
    is_published: true,
    sort_order: 30,
  },
];

/**
 * The first entry on duncit.com/solutions: the Venue Kit, filed under venues ›
 * Cafe & Restaurant Automation. Inserted once by slug and never rewritten, so
 * the Website portal owns every word of it after boot.
 */
const VENUE_KIT_SOLUTION = {
  type: 'SOLUTIONS',
  title: 'Duncit Venue Kit',
  slug: 'venue-kit',
  summary: 'Table QR ordering, a Smart POS, gift cards and Razorpay setup for cafes and restaurants, on one annual plan.',
  body: '',
  category: 'Cafe & Restaurant Automation',
  image_url: 'https://images.unsplash.com/photo-1770739539412-d9e1021429cf?w=900&q=80&auto=format&fit=crop',
  cta_label: 'Register interest',
  cta_url: '',
  is_published: true,
  sort_order: 10,
  audience: 'VENUE',
  coming_soon: true,
};

export const websiteContentService = {
  async list(type?: WebsitePageType | null, publicOnly = false) {
    const query: any = {};
    if (type) query.type = type;
    if (publicOnly) query.is_published = true;
    // Older careers pages list from here and have no closed state, so they are given open roles only.
    if (publicOnly && type === 'CAREERS') Object.assign(query, openJobsFilter());
    const docs = await WebsiteContentModel.find(query).sort({ sort_order: 1, published_at: -1, created_at: -1 });
    // The public never sees an offering whose feature is switched off in the Tech portal.
    return (publicOnly ? await withoutSwitchedOff(docs) : docs).map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the websiteContentTable query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IWebsiteContent>(
      WebsiteContentModel,
      {},
      input,
      WEBSITE_CONTENT_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async create(input: any) {
    try {
      const created = await WebsiteContentModel.create(normalizeInput(input));
      return toPub(created);
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new GraphQLError('Slug already exists for this page type', {
          extensions: { code: 'CONFLICT' },
        });
      }
      throw error;
    }
  },

  async update(id: string, input: any) {
    try {
      const updated = await WebsiteContentModel.findByIdAndUpdate(id, normalizeInput(input), {
        new: true,
      });
      if (!updated) throw new GraphQLError('Content not found', { extensions: { code: 'NOT_FOUND' } });
      return toPub(updated);
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new GraphQLError('Slug already exists for this page type', {
          extensions: { code: 'CONFLICT' },
        });
      }
      throw error;
    }
  },

  async remove(id: string) {
    const deleted = await WebsiteContentModel.findByIdAndDelete(id);
    return !!deleted;
  },

  async seedDefaults() {
    await WebsiteContentModel.updateOne(
      { type: 'SOLUTIONS', slug: VENUE_KIT_SOLUTION.slug },
      { $setOnInsert: { ...VENUE_KIT_SOLUTION, published_at: new Date() } },
      { upsert: true }
    );
    // Venue Smart's offerings, the same way: inserted once by slug, hidden until their flags are on.
    await WebsiteContentModel.bulkWrite(
      VENUE_SMART_SOLUTIONS.map((item) => ({
        updateOne: {
          filter: { type: 'SOLUTIONS', slug: item.slug },
          update: { $setOnInsert: { ...item, published_at: new Date() } },
          upsert: true,
        },
      }))
    );
    await WebsiteContentModel.bulkWrite(
      VENUE_SMART_SOLUTIONS.flatMap(({ slug, body }) => {
        const old = VENUE_SMART_SOLUTION_OLD_BODIES[slug];
        return old ? [{ updateOne: { filter: { type: 'SOLUTIONS' as const, slug, body: old }, update: { $set: { body } } } }] : [];
      })
    );
    const existingBlogCount = await WebsiteContentModel.countDocuments({ type: 'BLOG' });
    if (existingBlogCount > 0) return;
    await WebsiteContentModel.insertMany(blogSeed);
  },
};