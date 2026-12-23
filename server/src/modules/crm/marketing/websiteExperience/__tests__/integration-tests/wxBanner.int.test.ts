import { WxBannerModel } from '../../banners/wxBanner.model';
import { websiteBannerResolvers } from '../../banners/wxBanner.resolver';
import { newTrackId, wxBannerService } from '../../banners/wxBanner.service';
import { bannerInputSchema } from '../../banners/wxBanner.validator';
import { dayOf, recordEvents, type WxEvent } from '../../shared/wx.figures';
import { WxStatModel } from '../../shared/wx.models';
import { publicConfig } from '../../shared/wx.public';
import { actor, as, bar, forgetAll, gone, indexesReady, liveCampaign, nobody, pathsOf, refusal } from '../fixtures';

/** Website portal › Banners: who may write them, what is refused, and what the websites are sent and count. */

beforeAll(async () => {
  await indexesReady();
  await WxBannerModel.init();
}, 60_000);
beforeEach(forgetAll);
afterEach(() => jest.restoreAllMocks());

const { Query, Mutation, WebsiteBanner } = websiteBannerResolvers;
const editor = as('WEBSITE_MANAGER');
const idOf = (record: { _id: unknown }) => String(record._id);

const stripInput = (over: Record<string, unknown> = {}) => ({
  kind: 'STRIP',
  name: 'Partner launch offer',
  sites: ['PARTNERS', 'MAIN'],
  text: 'First 3 months free, 0% commission',
  icon: 'GIFT',
  link_url: '/join',
  link_label: 'Claim now',
  terms_url: '/policy/offer-terms',
  terms_label: 'T&C apply',
  theme: 'SUNSET',
  animation: 'MARQUEE',
  ...over,
});

const pageInput = (over: Record<string, unknown> = {}) => ({
  kind: 'PAGE',
  name: 'Blog host banner',
  sites: ['MAIN'],
  pages: ['/blog/*'],
  position: 'MIDDLE',
  style: 'PLAIN',
  heading: 'Host with Duncit',
  body: 'Earn from your events.',
  link_url: '/host',
  link_label: 'Start',
  ...over,
});

const create = (input: Record<string, unknown>) => Mutation.createWebsiteBanner(null, { input }, editor);
const live = async (input: Record<string, unknown>) => {
  const banner = await create(input);
  return Mutation.setWebsiteBannerEnabled(null, { id: banner.id, enabled: true }, editor);
};
const messages = (refused: Awaited<ReturnType<typeof refusal>>) => (refused as { errors?: string[] } | null)?.errors ?? [];

describe('who may write banners', () => {
  it('asks for a sign-in, and for a Website portal seat', async () => {
    expect((await refusal(() => Query.websiteBanners(null, { kind: 'STRIP' }, nobody)))?.code).toBe('UNAUTHENTICATED');
    for (const run of [
      () => Query.websiteBanners(null, { kind: 'STRIP' }, as('MARKETING_MANAGER')),
      () => Query.websiteBannerSites(null, {}, as('MEMBER')),
      () => Mutation.createWebsiteBanner(null, { input: stripInput() }, as('MARKETING_MANAGER')),
      () => Mutation.updateWebsiteBanner(null, { id: gone(), input: stripInput() }, as('MEMBER')),
      () => Mutation.setWebsiteBannerEnabled(null, { id: gone(), enabled: true }, as('MEMBER')),
      () => Mutation.setWebsiteBannerPriority(null, { id: gone(), priority: 1 }, as('MEMBER')),
      () => Mutation.deleteWebsiteBanner(null, { id: gone() }, as('MEMBER')),
    ]) {
      expect((await refusal(run))?.code).toBe('FORBIDDEN');
    }
    expect(await WxBannerModel.countDocuments()).toBe(0);
  });
});

describe('making a banner', () => {
  it('starts a strip switched off, with its own tracking id and the sites once each', async () => {
    const banner = await create(stripInput({ sites: ['MAIN', 'MAIN', 'PARTNERS'] }));
    expect(banner).toMatchObject({ kind: 'STRIP', enabled: false, dismissible: true, priority: 0, sites: ['MAIN', 'PARTNERS'], created_by: actor.id, updated_by: actor.id });
    expect(banner.track_id).toMatch(/^TS-[A-HJ-NP-Z2-9]{6}$/);
    expect(WebsiteBanner.created_at(banner)).toBe(new Date(banner.created_at).toISOString());
    expect(WebsiteBanner.updated_at(banner)).toBe(new Date(banner.updated_at).toISOString());
    expect((await create(pageInput())).track_id).toMatch(/^PB-/);
  });

  it('refuses what a strip or a page banner cannot show, naming each mistake', async () => {
    expect(messages(await refusal(() => create(stripInput({ text: ' ', terms_url: '', name: '', sites: [] }))))).toEqual(
      expect.arrayContaining(['Give the banner a name', 'Pick at least one website', 'Write the strip’s text', 'Add the terms page link, or clear its name'])
    );
    expect(messages(await refusal(() => create(stripInput({ terms_label: '' }))))).toEqual(['Name the terms link, for example “T&C apply”']);
    expect(messages(await refusal(() => create(stripInput({ priority: 10_000 }))))).toEqual(['The priority is at most 9999']);
    expect(messages(await refusal(() => create(pageInput({ heading: '', link_label: '' }))))).toEqual(['Write the banner’s heading', 'Name the button']);
    expect(messages(await refusal(() => create(pageInput({ style: 'IMAGE', image_desktop: 'http://ik.imagekit.io/a.png' }))))).toEqual([
      'The desktop picture must be an https link',
      'Describe the picture for people who cannot see it',
    ]);
    expect(messages(await refusal(() => create(pageInput({ style: 'IMAGE', image_alt: 'Offer' }))))).toEqual(['Choose the banner picture']);
    expect(messages(await refusal(() => create(pageInput({ pages: ['blog', '/a b'] }))))).toHaveLength(2);
    expect(await WxBannerModel.countDocuments()).toBe(0);
  });

  it('refuses a link the websites would not open', async () => {
    const refused = await refusal(() => create(stripInput({ terms_url: 'ftp://example.com/terms' })));
    expect(refused?.code).toBe('BAD_USER_INPUT');
    expect(pathsOf(refused)).toEqual(['terms_url']);
    expect(await WxBannerModel.countDocuments()).toBe(0);
  });

  it('keeps a page banner’s pages as patterns and draws a new tracking id when two meet', async () => {
    const taken = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    const spy = jest.spyOn(WxBannerModel, 'create').mockRejectedValueOnce(taken);
    const banner = await create(pageInput({ pages: ['/blog/', '/*', '/about/'] }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(banner.pages).toEqual(['/blog', '/*', '/about']);
    spy.mockRejectedValue(taken);
    expect((await refusal(() => create(pageInput())))?.message).toContain('E11000');
    expect(spy).toHaveBeenCalledTimes(7);
  });

  it('makes tracking ids of the kind’s two letters and six plain characters', () => {
    expect(newTrackId('STRIP')).toMatch(/^TS-[A-HJ-NP-Z2-9]{6}$/);
    expect(newTrackId('PAGE')).toMatch(/^PB-[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe('changing a banner', () => {
  it('saves the whole banner, keeping its kind and tracking id', async () => {
    const banner = await create(stripInput());
    const saved = await Mutation.updateWebsiteBanner(null, { id: banner.id, input: stripInput({ text: 'Now 6 months free', priority: 5 }) }, editor);
    expect(saved).toMatchObject({ id: banner.id, track_id: banner.track_id, text: 'Now 6 months free', priority: 5 });
    expect(pathsOf(await refusal(() => Mutation.updateWebsiteBanner(null, { id: banner.id, input: pageInput() }, editor)))).toEqual(['kind']);
  });

  it('switches on and off, moves by priority, and is deleted for good', async () => {
    const banner = await create(stripInput());
    expect((await Mutation.setWebsiteBannerEnabled(null, { id: banner.id, enabled: true }, editor)).enabled).toBe(true);
    expect((await Mutation.setWebsiteBannerPriority(null, { id: banner.id, priority: 42 }, editor)).priority).toBe(42);
    for (const priority of [-1, 1.5, 10_000]) expect(pathsOf(await refusal(() => Mutation.setWebsiteBannerPriority(null, { id: banner.id, priority }, editor)))).toEqual(['priority']);
    expect(await Mutation.deleteWebsiteBanner(null, { id: banner.id }, editor)).toBe(true);
    expect(await WxBannerModel.countDocuments()).toBe(0);
  });

  it('answers not found for a banner that is gone or an id that cannot be one', async () => {
    for (const id of [gone(), 'not-an-id']) {
      for (const run of [
        () => Mutation.updateWebsiteBanner(null, { id, input: stripInput() }, editor),
        () => Mutation.setWebsiteBannerEnabled(null, { id, enabled: true }, editor),
        () => Mutation.setWebsiteBannerPriority(null, { id, priority: 1 }, editor),
        () => Mutation.deleteWebsiteBanner(null, { id }, editor),
      ]) {
        expect((await refusal(run))?.code).toBe('NOT_FOUND');
      }
    }
  });

  it('answers not found when a banner goes between reading and saving', async () => {
    const banner = await create(stripInput());
    jest.spyOn(WxBannerModel, 'findByIdAndUpdate').mockReturnValueOnce({ lean: async () => null } as never);
    const input = bannerInputSchema.parse(stripInput());
    expect((await refusal(() => wxBannerService.update(banner.id, input, actor.id)))?.code).toBe('NOT_FOUND');
    expect((await WxBannerModel.findById(banner.id).lean())?.text).toBe(banner.text);
  });
});

describe('the list', () => {
  it('lists one kind, highest priority first, with what the websites counted', async () => {
    const low = await live(stripInput({ name: 'Low', priority: 1 }));
    const high = await live(stripInput({ name: 'High', priority: 9 }));
    await create(pageInput());
    await recordEvents({
      batch_id: 'banner-batch-0001',
      site: 'MAIN',
      path: '/',
      device: 'DESKTOP',
      events: [
        { type: 'IMPRESSION', kind: 'BANNER', entity_id: high.id, component_id: high.track_id, first: true },
        { type: 'IMPRESSION', kind: 'BANNER', entity_id: high.id, component_id: high.track_id },
        { type: 'CLICK', kind: 'BANNER', entity_id: high.id, component_id: high.track_id },
        { type: 'CTA_CLICK', kind: 'BANNER', entity_id: high.id, component_id: high.track_id },
        { type: 'INTERACTION', kind: 'BANNER', entity_id: high.id, component_id: high.track_id },
        { type: 'DISMISS', kind: 'BANNER', entity_id: high.id, component_id: high.track_id },
      ],
    });
    const rows = await Query.websiteBanners(null, { kind: 'STRIP', days: 7 }, editor);
    expect(rows.map((row) => row.name)).toEqual(['High', 'Low']);
    expect(rows[0]).toMatchObject({ id: high.id, figures: { impressions: 2, clicks: 1, link_clicks: 1, terms_clicks: 1, dismissals: 1, ctr: 50 } });
    expect(rows[1]).toMatchObject({ id: low.id, figures: { impressions: 0, clicks: 0, ctr: 0 } });
    expect((await Query.websiteBanners(null, { kind: 'PAGE' }, editor)).map((row) => row.kind)).toEqual(['PAGE']);
    for (const days of [6, 401, 7.5]) expect(pathsOf(await refusal(() => Query.websiteBanners(null, { kind: 'STRIP', days }, editor)))).toEqual(['days']);
  });

  it('offers the four websites and their pages to choose from', () => {
    const sites = Query.websiteBannerSites(null, {}, editor);
    expect(sites.map((one) => one.site)).toEqual(['MAIN', 'EARNWITH', 'ADS', 'PARTNERS']);
    expect(sites[0].pages).toEqual(expect.arrayContaining([{ path: '/', label: 'Home' }, { path: '/blog/*', label: 'Blog posts' }]));
  });
});

describe('what the websites are sent', () => {
  it('stacks the switched-on strips under a campaign’s bar, on every page of their websites', async () => {
    await liveCampaign({ sites: ['PARTNERS'], components: [bar()] });
    const second = await live(stripInput({ name: 'Second', priority: 1, text: 'Second offer' }));
    const first = await live(stripInput({ name: 'First', priority: 5, text: 'First offer' }));
    await create(stripInput({ text: 'Not switched on' }));
    const { items } = await publicConfig('PARTNERS', '/any/page');
    const strips = items.filter((item) => item.kind === 'BANNER');
    expect(items[0].kind).toBe('CAMPAIGN');
    expect(strips.map((item) => item.values.text)).toEqual(['First offer', 'Second offer']);
    expect(strips[0]).toMatchObject({ entity_id: first.id, component_id: first.track_id, type: 'OFFER_STRIP', placement: 'TOP_BAR', group: null, layer: 'FLOW', dismissible: true, dismiss_hours: 24, devices: ['DESKTOP', 'TABLET', 'MOBILE'] });
    expect(strips[0].values).toMatchObject({ track_id: first.track_id, icon: 'GIFT', terms_url: '/policy/offer-terms', terms_label: 'T&C apply', theme: 'SUNSET', animation: 'MARQUEE', link_label: 'Claim now' });
    expect(String(strips[0].values.link_url)).toContain(`utm_campaign=${first.track_id.toLowerCase()}`);
    expect(String(strips[0].values.link_url)).toContain('utm_medium=website_banner');
    expect(second.enabled).toBe(true);
    expect((await publicConfig('ADS', '/')).items).toEqual([]);
    const text = JSON.stringify(items);
    for (const hidden of ['Partner launch offer', actor.id, 'created_by']) expect(text).not.toContain(hidden);
  });

  it('puts a page banner only on its pages, in its position, with its picture or its words', async () => {
    const plain = await live(pageInput());
    await live(pageInput({ name: 'Everywhere', pages: [], position: 'BOTTOM', style: 'IMAGE', image_desktop: 'https://ik.imagekit.io/a.png', image_alt: 'Offer', link_url: '' }));
    const onPost = (await publicConfig('MAIN', '/blog/first-post')).items;
    expect(onPost.map((item) => [item.type, item.placement])).toEqual([
      ['PAGE_BANNER', 'PAGE_MIDDLE'],
      ['PAGE_BANNER', 'PAGE_BOTTOM'],
    ]);
    expect(onPost[0]).toMatchObject({ entity_id: plain.id, values: { style: 'PLAIN', heading: 'Host with Duncit', body: 'Earn from your events.', link_label: 'Start' } });
    expect(onPost[1].values).toMatchObject({ style: 'IMAGE', image_desktop: 'https://ik.imagekit.io/a.png', image_alt: 'Offer', link_url: '' });
    expect((await publicConfig('MAIN', '/about')).items.map((item) => item.placement)).toEqual(['PAGE_BOTTOM']);
  });

  it('sees a change at once in this process', async () => {
    const banner = await live(stripInput());
    expect((await publicConfig('MAIN', '/')).items).toHaveLength(1);
    await Mutation.setWebsiteBannerEnabled(null, { id: banner.id, enabled: false }, editor);
    expect((await publicConfig('MAIN', '/')).items).toHaveLength(0);
  });
});

describe('what the websites count', () => {
  const event = (over: Partial<WxEvent> & Pick<WxEvent, 'entity_id' | 'component_id'>): WxEvent => ({ type: 'CLICK', kind: 'BANNER', ...over });
  let batches = 0;
  const send = (site: 'MAIN' | 'ADS', events: WxEvent[]) => recordEvents({ batch_id: `banner-count-${(batches += 1)}`, site, path: '/blog/x', device: 'MOBILE', events });

  it('counts a switched-on banner on its websites, under its tracking id', async () => {
    const banner = await live(pageInput());
    await send('MAIN', [event({ entity_id: banner.id, component_id: banner.track_id })]);
    expect(await WxStatModel.findOne({ kind: 'BANNER' }).lean()).toMatchObject({ entity_id: banner.id, component_id: banner.track_id, site: 'MAIN', page: '/blog/*', device: 'MOBILE', day: dayOf(new Date()), clicks: 1 });
  });

  it('counts nothing made up: a banner switched off, another component, another website', async () => {
    const off = await create(pageInput());
    const on = await live(pageInput());
    await send('MAIN', [event({ entity_id: off.id, component_id: off.track_id }), event({ entity_id: on.id, component_id: 'PB-OTHER1' })]);
    await send('ADS', [event({ entity_id: on.id, component_id: on.track_id })]);
    expect(await WxStatModel.countDocuments({ kind: 'BANNER' })).toBe(0);
  });
});
