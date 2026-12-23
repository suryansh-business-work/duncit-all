/**
 * duncit.com/solutions entries, against a real database: what a SOLUTIONS row
 * must carry (an audience and a category), the URL segment its category
 * becomes, that no other page type can be filed under an audience, and the
 * Venue Kit seed that is inserted once and never overwritten, and the Venue
 * Smart offerings the public list leaves out while their feature flag is off.
 */
import { validate } from '@utils/validate';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { WebsiteContentModel } from '../../websiteContent.model';
import { websiteContentService } from '../../websiteContent.service';
import { websiteContentInputSchema } from '../../websiteContent.validator';
import { VENUE_SMART_SOLUTION_OLD_BODIES, VENUE_SMART_SOLUTIONS } from '../../venueSmartSolutions';

const solution = (over: Record<string, unknown> = {}) => ({
  type: 'SOLUTIONS',
  title: 'Duncit Venue Kit',
  slug: 'venue-kit',
  category: 'Cafe & Restaurant Automation',
  audience: 'VENUE',
  coming_soon: true,
  ...over,
});

beforeEach(async () => {
  await WebsiteContentModel.deleteMany({});
  invalidateFeatureFlagCache();
});

const flag = (key: string, enabled: boolean, parent_key: string | null = null) =>
  FeatureFlagModel.create({ key, name: key, enabled, parent_key });

const publicSlugs = async () => (await websiteContentService.list('SOLUTIONS', true)).map((row) => row.slug);

describe('a SOLUTIONS entry', () => {
  it('is filed under its audience and category, and its category becomes the URL segment', async () => {
    const data = await validate(websiteContentInputSchema, solution());
    const created = await websiteContentService.create(data);
    expect(created).toMatchObject({
      type: 'SOLUTIONS',
      slug: 'venue-kit',
      audience: 'VENUE',
      coming_soon: true,
      category: 'Cafe & Restaurant Automation',
      category_slug: 'cafe-restaurant-automation',
    });
    const listed = await websiteContentService.list('SOLUTIONS', true);
    expect(listed.map((row) => `/solutions/${row.category_slug}/${row.slug}`)).toEqual([
      '/solutions/cafe-restaurant-automation/venue-kit',
    ]);
  });

  it('refuses a solution without an audience or a category, and an audience on any other type', async () => {
    await expect(validate(websiteContentInputSchema, solution({ audience: null }))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', errors: expect.arrayContaining(['Choose who this solution is for']) },
    });
    await expect(validate(websiteContentInputSchema, solution({ category: '  ' }))).rejects.toMatchObject({
      extensions: { errors: expect.arrayContaining(['A solution needs a category']) },
    });
    await expect(validate(websiteContentInputSchema, solution({ audience: 'GUEST' }))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(
      validate(websiteContentInputSchema, { type: 'BLOG', title: 'Post', audience: 'HOST' })
    ).rejects.toMatchObject({ extensions: { errors: expect.arrayContaining(['Only a solution has an audience']) } });
  });

  it('never stores an audience or a coming-soon flag on another page type', async () => {
    const created = await websiteContentService.create({ type: 'BLOG', title: 'A post', audience: 'HOST', coming_soon: true });
    expect(created).toMatchObject({ audience: null, coming_soon: false, category_slug: '' });
  });

  it('keeps a solution off the public list while it is unpublished, and filters the admin table by audience', async () => {
    await websiteContentService.create(solution());
    await websiteContentService.create(solution({ slug: 'host-tools', title: 'Host tools', audience: 'HOST', is_published: false }));
    expect((await websiteContentService.list('SOLUTIONS', true)).map((r) => r.slug)).toEqual(['venue-kit']);
    const hosts = await websiteContentService.table({ filters: [{ field: 'audience', op: 'in', values: ['HOST'] }] });
    expect(hosts.rows.map((r) => r.slug)).toEqual(['host-tools']);
  });
});

describe('the Venue Kit seed', () => {
  it('inserts the Venue Kit under venues once, and never overwrites what the Website portal changed', async () => {
    await websiteContentService.seedDefaults();
    const [seeded] = await websiteContentService.list('SOLUTIONS', true);
    expect(seeded).toMatchObject({
      slug: 'venue-kit',
      audience: 'VENUE',
      coming_soon: true,
      category_slug: 'cafe-restaurant-automation',
    });

    await websiteContentService.update(seeded.id, { ...solution(), title: 'Venue Kit by Duncit', coming_soon: false });
    await websiteContentService.seedDefaults();
    const rows = (await websiteContentService.list('SOLUTIONS', false)).filter((row) => row.slug === 'venue-kit');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: 'Venue Kit by Duncit', coming_soon: false });
  });

  it('still seeds the Venue Kit on a platform that already has blog posts', async () => {
    await websiteContentService.create({ type: 'BLOG', title: 'Existing post' });
    await websiteContentService.seedDefaults();
    expect(await WebsiteContentModel.countDocuments({ type: 'SOLUTIONS', slug: 'venue-kit' })).toBe(1);
    expect(await WebsiteContentModel.countDocuments({ type: 'BLOG' })).toBe(1);
  });
});

describe('a Venue Smart solution reworded after it was inserted', () => {
  it('moves a row still holding the old text to the new one, and leaves an edited row alone', async () => {
    await websiteContentService.seedDefaults();
    const bodyOf = async (slug: string) => (await WebsiteContentModel.findOne({ type: 'SOLUTIONS', slug }).lean())?.body;
    const shipped = (slug: string) => VENUE_SMART_SOLUTIONS.find((item) => item.slug === slug)?.body;
    for (const [slug, body] of Object.entries(VENUE_SMART_SOLUTION_OLD_BODIES)) {
      expect(shipped(slug)).not.toBe(body);
      await WebsiteContentModel.updateOne({ type: 'SOLUTIONS', slug }, { $set: { body } });
    }
    await WebsiteContentModel.updateOne({ type: 'SOLUTIONS', slug: 'phone-cameras' }, { $set: { body: 'Our own words' } });

    await websiteContentService.seedDefaults();
    expect(await bodyOf('ai-footfall-counting')).toBe(shipped('ai-footfall-counting'));
    expect(await bodyOf('ai-table-monitoring')).toBe(shipped('ai-table-monitoring'));
    expect(await bodyOf('phone-cameras')).toBe('Our own words');
  });
});

describe('a solution behind a Tech portal feature flag', () => {
  it('stays off the public list while its flag, or its group, is off, and is always on the admin list', async () => {
    await websiteContentService.create(solution());
    await websiteContentService.create(solution({ slug: 'cafe-pos', title: 'Café POS', feature_flag: 'venue_smart_pos' }));
    await websiteContentService.create(solution({ slug: 'footfall', title: 'Footfall', feature_flag: 'venue_smart_footfall' }));
    await websiteContentService.create(solution({ slug: 'no-row', title: 'No flag row', feature_flag: 'never_made' }));
    await flag('studio_venue', true);
    await flag('venue_smart_pos', true, 'studio_venue');
    await flag('venue_smart_footfall', false, 'studio_venue');

    expect((await publicSlugs()).sort()).toEqual(['cafe-pos', 'venue-kit']);
    expect((await websiteContentService.list('SOLUTIONS', false)).map((row) => row.slug)).toHaveLength(4);

    await FeatureFlagModel.updateOne({ key: 'studio_venue' }, { enabled: false });
    invalidateFeatureFlagCache();
    expect(await publicSlugs()).toEqual(['venue-kit']);
  });

  it('keeps the stored flag when a save leaves it out, clears it with an empty one, and never stores one off SOLUTIONS', async () => {
    const created = await websiteContentService.create(
      await validate(websiteContentInputSchema, solution({ feature_flag: '  venue_smart_pos  ' }))
    );
    expect(created.feature_flag).toBe('venue_smart_pos');

    const kept = await websiteContentService.update(created.id, await validate(websiteContentInputSchema, solution({ title: 'Renamed' })));
    expect(kept).toMatchObject({ title: 'Renamed', feature_flag: 'venue_smart_pos' });

    const cleared = await websiteContentService.update(created.id, solution({ feature_flag: null }));
    expect(cleared.feature_flag).toBe('');

    const blog = await websiteContentService.create({ type: 'BLOG', title: 'A post', feature_flag: 'venue_smart_pos' });
    expect(blog.feature_flag).toBe('');
  });

  it('reads a row saved before the field existed as always shown', async () => {
    await WebsiteContentModel.collection.insertOne({
      ...solution({ slug: 'older-row', category: 'Cafe & Restaurant Automation' }),
      is_published: true,
      sort_order: 0,
    });
    const [row] = await websiteContentService.list('SOLUTIONS', true);
    expect(row).toMatchObject({ slug: 'older-row', feature_flag: '' });
  });

  it('refuses a flag key longer than 80 characters', async () => {
    await expect(validate(websiteContentInputSchema, solution({ feature_flag: 'x'.repeat(81) }))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });
});

describe('the Venue Smart seed', () => {
  it('files every offering under venues with its own flag, hidden until that flag is on', async () => {
    await websiteContentService.seedDefaults();
    const all = (await websiteContentService.list('SOLUTIONS', false)).filter((row) => row.slug !== 'venue-kit');
    expect(all.map((row) => row.slug)).toEqual(VENUE_SMART_SOLUTIONS.map((item) => item.slug));
    for (const row of all) {
      expect(row).toMatchObject({ audience: 'VENUE', category_slug: 'cafe-restaurant-automation', is_published: true, coming_soon: false });
      expect(row.feature_flag).toMatch(/^venue_smart_/);
    }
    expect(await publicSlugs()).toEqual(['venue-kit']);

    await flag('venue_smart_table_qr', true);
    invalidateFeatureFlagCache();
    expect(await publicSlugs()).toEqual(['venue-kit', 'table-qr-ordering']);
  });

  it('offers Smart Reviews & Ratings AI last, only once Reputation is switched on', async () => {
    await websiteContentService.seedDefaults();
    expect(await publicSlugs()).not.toContain('smart-reviews-ratings-ai');
    await flag('venue_smart_reputation', true);
    invalidateFeatureFlagCache();
    expect(await publicSlugs()).toEqual(['venue-kit', 'smart-reviews-ratings-ai']);
    const all = await websiteContentService.list('SOLUTIONS', false);
    expect(all.at(-1)?.slug).toBe('smart-reviews-ratings-ai');
  });

  it('never overwrites an offering the Website portal changed', async () => {
    await websiteContentService.seedDefaults();
    const pos = await WebsiteContentModel.findOne({ type: 'SOLUTIONS', slug: 'cafe-pos-billing' });
    await WebsiteContentModel.updateOne({ _id: pos?._id }, { title: 'Our counter', is_published: false });
    await websiteContentService.seedDefaults();
    expect(await WebsiteContentModel.countDocuments({ type: 'SOLUTIONS', slug: 'cafe-pos-billing' })).toBe(1);
    expect(await WebsiteContentModel.findOne({ slug: 'cafe-pos-billing' }).lean()).toMatchObject({ title: 'Our counter', is_published: false });
  });
});
