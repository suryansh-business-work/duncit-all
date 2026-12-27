import { Types } from 'mongoose';
import { websiteSearchService } from '../../websiteSearch.service';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { HostModel } from '@modules/venues/host/host.model';
import { UserModel } from '@modules/access/user/user.model';
import { StoreProductModel } from '@modules/commerce/store/storeProduct.model';
import { WebsiteContentModel } from '@modules/content/websiteContent/websiteContent.model';
import { PolicyModel } from '@modules/content/policy/policy.model';
import { FaqModel } from '@modules/support/faq/faq.model';
import * as featureGate from '@modules/platform/settings/featureFlag.gate';
import { careerSettingsService } from '@modules/content/careers/careerSettings.service';
import { startTestServer } from '@test/harness';

const DAY = 24 * 60 * 60 * 1000;
const later = (days: number) => new Date(Date.now() + days * DAY);
const id = () => new Types.ObjectId();

const insert = async (model: { collection: { insertOne(doc: any): Promise<unknown> } }, doc: Record<string, unknown>) => {
  const _id = (doc._id as Types.ObjectId) ?? id();
  await model.collection.insertOne({ ...doc, _id });
  return _id;
};

const club = (name: string, extra: Record<string, unknown> = {}) =>
  insert(ClubModel, { club_id: name.toLowerCase().replace(/\s+/g, '-'), club_name: name, is_active: true, ...extra });

const pod = (title: string, clubId: Types.ObjectId, extra: Record<string, unknown> = {}) =>
  insert(PodModel, {
    pod_id: `${title.toLowerCase().replace(/\s+/g, '-')}-x1`,
    pod_title: title,
    pod_description: '<p>An evening out</p>',
    club_id: clubId,
    pod_date_time: later(3),
    pod_hashtag: [],
    is_active: true,
    deleted_at: null,
    venue_approval_status: 'APPROVED',
    ...extra,
  });

const find = (query: string, kind?: never) => websiteSearchService.search({ query, kind });
const titles = (result: Awaited<ReturnType<typeof find>>, kind: string) =>
  (result.groups.find((g) => g.kind === kind)?.hits as { title: string }[] | undefined)?.map((hit) => hit.title) ?? [];

describe('websiteSearch', () => {
  it('lists only upcoming pods anyone may open', async () => {
    const listed = await club('Lakeside Circle');
    await pod('Pottery Sunday', listed);
    await pod('Pottery Running Now', listed, { pod_date_time: later(-1), pod_end_date_time: later(1) });
    await pod('Pottery Last Week', listed, { pod_date_time: later(-7) });
    await pod('Pottery Test', listed, { is_test: true });
    await pod('Pottery Hidden', listed, { is_hidden: true });
    await pod('Pottery Declined', listed, { venue_approval_status: 'DECLINED' });
    await pod('Pottery Deleted', listed, { deleted_at: new Date() });
    await pod('Pottery Of A Draft Club', await club('Draft Circle', { is_active: false }));

    const result = await find('pottery');

    expect(titles(result, 'PODS')).toEqual(['Pottery Running Now', 'Pottery Sunday']);
    const [group] = result.groups;
    expect(group.total).toBe(2);
    expect(group.hits[1]).toMatchObject({
      url: 'https://mweb.duncit.com/club/lakeside-circle/pod/pottery-sunday-x1',
      place: 'Lakeside Circle',
      snippet: 'An evening out',
    });
  });

  it('finds pods and clubs through their activity, city, venue and club name, every word required', async () => {
    const category = await insert(CategoryModel, { name: 'Origami', slug: 'origami', level: 'SUB', is_active: true });
    const city = await insert(LocationModel, { city: 'Shillong', location_name: 'Shillong', is_active: true });
    const paper = await club('Paper Folders', { category_id: category, location_id: city });
    const venue = await insert(VenueModel, {
      venue_name: 'Cedar Loft',
      status: 'APPROVED',
      city: 'Shillong',
      venue_categories: [],
    });
    await pod('Crane Night', paper, { venue_id: venue, location_id: city, zone_name: 'Police Bazar' });

    const byActivityAndCity = await find('origami shillong');
    expect(titles(byActivityAndCity, 'PODS')).toEqual(['Crane Night']);
    expect(titles(byActivityAndCity, 'CLUBS')).toEqual(['Paper Folders']);

    expect(titles(await find('cedar crane'), 'PODS')).toEqual(['Crane Night']);
    expect((await find('origami zzzz')).groups).toEqual([]);
  });

  it('never returns hidden clubs, or a venue that is not approved and live, or a venue owner’s details', async () => {
    await club('Kayak Crew', {
      club_feature_images_and_videos: [{ type: 'IMAGE', url: 'https://cdn.test/kayak.jpg' }],
      locality: 'Gomti Nagar',
      club_description: 'Paddle together',
    });
    await club('Kayak Secret', { is_hidden: true });
    const approved = await insert(VenueModel, {
      venue_name: 'Kayak Dock',
      venue_type: 'Boathouse',
      status: 'APPROVED',
      locality: 'Riverside',
      city: 'Lucknow',
      cover_image_url: 'https://cdn.test/dock.jpg',
      owner_phone: '9999999999',
      email: 'owner@example.com',
    });
    await insert(VenueModel, { venue_name: 'Kayak Draft', status: 'DRAFT' });
    await insert(VenueModel, { venue_name: 'Kayak Off', status: 'APPROVED', is_active: false });

    const result = await find('kayak');

    expect(titles(result, 'CLUBS')).toEqual(['Kayak Crew']);
    expect(titles(result, 'VENUES')).toEqual(['Kayak Dock']);
    expect(result.groups[0].hits[0]).toMatchObject({ image_url: 'https://cdn.test/kayak.jpg', place: 'Gomti Nagar' });
    expect(result.groups[1].hits[0]).toEqual({
      id: String(approved),
      title: 'Kayak Dock',
      snippet: 'Boathouse',
      url: `https://mweb.duncit.com/venue/${String(approved)}`,
      image_url: 'https://cdn.test/dock.jpg',
      place: 'Riverside, Lucknow',
      starts_at: '',
    });
  });

  it('shows approved hosts by their public profile and keeps a private profile’s details to itself', async () => {
    const user = (first: string, extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) =>
      insert(UserModel, {
        profile: { first_name: first, city: 'Mysuru', bio: 'Runs quiz nights', ...extra },
        metadata: { status: 'ACTIVE', deleted_at: null, profile_visibility: 'PUBLIC', ...meta },
      });
    const host = async (userId: Types.ObjectId, extra: Record<string, unknown> = {}) =>
      insert(HostModel, {
        user_id: userId,
        status: 'APPROVED',
        is_active: true,
        tags: ['trivia'],
        aadhar_number: '1234',
        phone: '9999999999',
        ...extra,
      });
    await host(await user('Asha', { last_name: 'Rao', username: 'asha-rao' }));
    const quiet = await user('Bina', {}, { profile_visibility: 'PRIVATE' });
    await host(quiet);
    await host(await user('Gone', {}, { deleted_at: new Date() }));
    await host(await user('Pending'), { status: 'SUBMITTED' });

    const byTag = await find('trivia');
    expect(titles(byTag, 'HOSTS')).toEqual(['Asha Rao', 'Bina']);
    expect(byTag.groups[0].total).toBe(2);
    expect(byTag.groups[0].hits).toEqual([
      expect.objectContaining({ url: 'https://mweb.duncit.com/hosts/asha-rao', place: 'Mysuru', snippet: 'Runs quiz nights' }),
      expect.objectContaining({ url: `https://mweb.duncit.com/hosts/${String(quiet)}`, place: '', snippet: '' }),
    ]);
    expect(JSON.stringify(byTag)).not.toMatch(/9999999999|1234/);
    // A private profile cannot be found by the details it hides.
    expect(titles(await find('mysuru'), 'HOSTS')).toEqual(['Asha Rao']);
  });

  it('finds published pet store products only', async () => {
    const product = (name: string, extra: Record<string, unknown> = {}) =>
      insert(StoreProductModel, {
        product_name: name,
        sku: name,
        brand_name: 'Pawsome',
        status: 'PUBLISHED',
        images: [],
        variants: [{ images: ['https://cdn.test/leash.jpg'] }],
        store: { slug: name.toLowerCase().replace(/\s+/g, '-'), title: '', search_keywords: ['walking'] },
        ...extra,
      });
    await product('Reflective Leash');
    await product('Reflective Draft', { status: 'DRAFT' });
    await product('Reflective Unlisted', { store: { slug: '' } });

    const result = await find('walking pawsome');

    expect(result.groups).toEqual([
      {
        kind: 'PRODUCTS',
        total: 1,
        hits: [expect.objectContaining({ title: 'Reflective Leash', url: 'https://ecomm.duncit.com/p/reflective-leash', image_url: 'https://cdn.test/leash.jpg', place: 'Pawsome' })],
      },
    ]);
  });

  it('searches solutions, blogs, news, open roles, FAQs and policies down to their body text', async () => {
    const entry = (type: string, title: string, extra: Record<string, unknown> = {}) =>
      insert(WebsiteContentModel, {
        type,
        title,
        slug: title.toLowerCase().replace(/\s+/g, '-'),
        body: 'All about marmalade',
        category: 'Cafe Automation',
        is_published: true,
        audience: type === 'SOLUTIONS' ? 'VENUE' : '',
        ...extra,
      });
    await entry('SOLUTIONS', 'Venue Till');
    await entry('SOLUTIONS', 'Not Yet Switched On', { feature_flag: 'nothing_has_this_flag' });
    await entry('BLOG', 'Breakfast Stories');
    await entry('BLOG', 'Unpublished Stories', { is_published: false });
    await entry('NEWSROOM', 'Jam Announced');
    await entry('CAREERS', 'Jam Maker');
    await entry('CAREERS', 'Closed Role', { job: { applications_closed: true } });
    await insert(FaqModel, { question: 'Can I bring my own?', answer: 'Yes, marmalade is welcome.', is_active: true, audience: 'APP' });
    await insert(FaqModel, { question: 'Partner marmalade payout', answer: 'x', is_active: true, audience: 'PARTNERS' });
    await insert(PolicyModel, { title: 'Food Policy', slug: 'food', content: '<p>No open marmalade jars.</p>', is_active: true });
    await insert(PolicyModel, { title: 'Old Policy', slug: 'old', content: 'marmalade', is_active: false });

    const result = await find('marmalade');

    expect(result.groups.map((g) => g.kind)).toEqual(['SOLUTIONS', 'FAQS', 'BLOGS', 'NEWS', 'CAREERS', 'POLICIES']);
    expect(result.total).toBe(6);
    const urls = result.groups.map((g) => (g.hits[0] as { url: string }).url);
    expect(urls).toEqual([
      'https://duncit.com/solutions/cafe-automation/venue-till',
      'https://duncit.com/faq',
      'https://duncit.com/blog/breakfast-stories',
      'https://duncit.com/newsroom',
      'https://duncit.com/careers/jam-maker',
      'https://duncit.com/policy/food',
    ]);
    expect(result.groups[1].hits[0]).toMatchObject({ snippet: 'Yes, marmalade is welcome.' });
  });

  it('lists name matches first and, read further by kind, counts past the limit', async () => {
    await insert(FaqModel, { question: 'How do refunds work?', answer: 'Ask support.', is_active: true, sort_order: 9 });
    await insert(FaqModel, { question: 'Is food included?', answer: 'Refunds are separate.', is_active: true, sort_order: 1 });

    const one = await websiteSearchService.search({ query: 'refunds', kind: 'FAQS', limit: 1 });
    expect(one.groups).toEqual([
      { kind: 'FAQS', total: 2, hits: [expect.objectContaining({ title: 'How do refunds work?' })] },
    ]);
    const both = await websiteSearchService.search({ query: 'refunds', kind: 'FAQS', limit: 5 });
    expect(titles(both, 'FAQS')).toEqual(['How do refunds work?', 'Is food included?']);
  });

  it('shows a record that was saved with little more than its name', async () => {
    const bare = await insert(ClubModel, { club_id: 'zephyr-bare', club_name: 'Zephyr Bare', is_active: true });
    const loner = await insert(UserModel, {
      profile: {},
      metadata: { status: 'ACTIVE', deleted_at: null },
    });
    await insert(HostModel, { user_id: loner, status: 'APPROVED', tags: ['zephyr'] });
    await insert(VenueModel, { venue_name: 'Zephyr Yard', status: 'APPROVED' });
    await insert(PodModel, {
      pod_id: 'zephyr-walk',
      pod_title: 'Zephyr Walk',
      club_id: bare,
      pod_date_time: later(2),
      pod_images_and_videos: [{ url: 'https://cdn.test/walk.jpg' }],
      is_active: true,
      deleted_at: null,
    });
    await insert(StoreProductModel, { product_name: 'Zephyr Bowl', sku: 'zephyr', status: 'PUBLISHED', store: { slug: 'zephyr-bowl' } });
    await insert(WebsiteContentModel, { type: 'SOLUTIONS', title: 'Zephyr Kit', slug: 'zephyr-kit', audience: 'HOST', is_published: true });
    await insert(PolicyModel, { title: 'Zephyr Terms', slug: 'zephyr', is_active: true });

    const result = await find('zephyr');
    const hit = (kind: string) => result.groups.find((g) => g.kind === kind)?.hits[0];

    expect(hit('PODS')).toMatchObject({ image_url: 'https://cdn.test/walk.jpg', place: 'Zephyr Bare', snippet: '' });
    expect(hit('CLUBS')).toMatchObject({ title: 'Zephyr Bare', image_url: '', place: '', snippet: '' });
    expect(hit('VENUES')).toMatchObject({ title: 'Zephyr Yard', image_url: '', place: '', snippet: '' });
    expect(hit('HOSTS')).toMatchObject({ title: String(loner), place: '', snippet: '', image_url: '' });
    expect(hit('PRODUCTS')).toMatchObject({ title: 'Zephyr Bowl', image_url: '', place: '' });
    expect(hit('SOLUTIONS')).toMatchObject({ url: 'https://duncit.com/solutions//zephyr-kit', place: '', snippet: '' });
    expect(hit('POLICIES')).toMatchObject({ snippet: '' });
  });

  it('lists a solution whose flag is on, and closed roles when the Careers settings show them', async () => {
    await insert(WebsiteContentModel, { type: 'SOLUTIONS', title: 'Quokka Till', slug: 'quokka-till', audience: 'VENUE', feature_flag: 'quokka_on', is_published: true });
    await insert(WebsiteContentModel, { type: 'CAREERS', title: 'Quokka Keeper', slug: 'quokka-keeper', job: { applications_closed: true }, is_published: true });
    const flag = jest.spyOn(featureGate, 'isFeatureEnabled').mockResolvedValue(true);
    const settings = await careerSettingsService.get();
    const careers = jest.spyOn(careerSettingsService, 'get').mockResolvedValue({ ...settings, show_closed_jobs: true });

    const result = await find('quokka');

    expect(titles(result, 'SOLUTIONS')).toEqual(['Quokka Till']);
    expect(titles(result, 'CAREERS')).toEqual(['Quokka Keeper']);
    flag.mockRestore();
    careers.mockRestore();
  });

  it('takes a picture from the first image of a record, never from a video', async () => {
    await club('Ibex Climbers', {
      club_feature_images_and_videos: [{ type: 'VIDEO', url: 'https://cdn.test/v.mp4' }, { url: 'https://cdn.test/ibex.jpg' }],
    });
    await insert(StoreProductModel, {
      product_name: 'Ibex Harness',
      sku: 'ibex',
      status: 'PUBLISHED',
      images: ['http://insecure.test/a.jpg'],
      variants: [{}, { images: ['https://cdn.test/harness.jpg'] }],
      store: { slug: 'ibex-harness' },
    });

    const result = await find('ibex');

    expect(result.groups.map((g) => (g.hits[0] as { image_url: string }).image_url)).toEqual([
      'https://cdn.test/ibex.jpg',
      'https://cdn.test/harness.jpg',
    ]);
  });

  it('keeps the rest of the page when one category cannot be read', async () => {
    await club('Sturdy Sailors');
    const spy = jest.spyOn(FaqModel, 'find').mockImplementation(() => {
      throw new Error('faq store offline');
    });

    const result = await find('sturdy');

    expect(result.failed).toEqual(['FAQS']);
    expect(titles(result, 'CLUBS')).toEqual(['Sturdy Sailors']);
    spy.mockRestore();
  });

  it('answers a signed-out visitor over GraphQL', async () => {
    await club('Quill Writers');
    const server = await startTestServer();
    try {
      const data = await server.client().request<{ websiteSearch: unknown }>(
        `query { websiteSearch(query: "quill", kind: CLUBS) { query total failed groups { kind total hits { title url } } } }`
      );
      expect(data.websiteSearch).toEqual({
        query: 'quill',
        total: 1,
        failed: [],
        groups: [{ kind: 'CLUBS', total: 1, hits: [{ title: 'Quill Writers', url: 'https://mweb.duncit.com/club/quill-writers' }] }],
      });
    } finally {
      await server.stop();
    }
    // The whole API's schema starts inside this test, which outlasts the default five seconds on a CI runner.
  }, 60_000);
});
