import { campaignAnalytics, campaignTotals } from '../../campaigns/wxCampaign.analytics';
import { websiteCampaignService } from '../../campaigns/wxCampaign.service';
import { occasionAnalytics, occasionOverview } from '../../occasions/wxOccasion.view';
import { WxOccasionModel } from '../../occasions/wxOccasion.model';
import { BATCH_LIMITS, count, dayOf, figuresBy, dayRange, recordEvents, type WxEvent, type WxEventBatch } from '../../shared/wx.figures';
import { healthOf } from '../../shared/wx.health';
import { WxBatchModel, WxHealthModel, WxStatModel } from '../../shared/wx.models';
import { websiteExperienceResolvers } from '../../shared/wx.resolver';
import { DAY, actor, bar, consenting, draftCampaign, draftOccasion, forgetAll, gone, indexesReady, later, liveCampaign, liveOccasion, nobody, pathsOf, refusal, strip } from '../fixtures';

/** What the websites report, and what is made of it. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);

const idOf = (record: { _id: unknown }) => String(record._id);
let batches = 0;
const batch = (events: WxEvent[], over: Partial<WxEventBatch> = {}): WxEventBatch => {
  batches += 1;
  return { batch_id: `batch-${batches}-${'x'.repeat(8)}`, site: 'MAIN', path: '/about?x=1', device: 'MOBILE', events, ...over };
};
const event = (type: WxEvent['type'], entity_id: string, over: Partial<WxEvent> = {}): WxEvent => ({ type, kind: 'CAMPAIGN', entity_id, component_id: 'bar-0001', ...over });
const tested = { components: [bar({ id: 'bar-0001' })] };

describe('recordEvents', () => {
  it('adds up what a page showed, by page, device, component and day', async () => {
    const id = idOf(await liveCampaign(tested));
    await recordEvents(batch([event('IMPRESSION', id, { first: true }), event('CLICK', id), event('CTA_CLICK', id), event('DISMISS', id), event('INTERACTION', id), event('ELIGIBLE', id, { component_id: '' })]));
    await recordEvents(batch([event('IMPRESSION', id)]));
    const row = await WxStatModel.findOne({ component_id: 'bar-0001' }).lean();
    expect(row).toMatchObject({ kind: 'CAMPAIGN', entity_id: id, variant: '', site: 'MAIN', page: '/about', device: 'MOBILE', day: dayOf(new Date()), impressions: 2, unique_impressions: 1, clicks: 1, cta_clicks: 1, conversions: 1, dismissals: 1, interactions: 1 });
    expect(await WxStatModel.findOne({ component_id: '' }).lean()).toMatchObject({ eligible: 1 });
  });

  it('keeps nothing about the visitor', async () => {
    const id = idOf(await liveCampaign(tested));
    await recordEvents(batch([event('IMPRESSION', id)]));
    const row = await WxStatModel.findOne({}).lean();
    expect(Object.keys(row ?? {}).sort((a, b) => a.localeCompare(b))).toEqual(
      ['__v', '_id', 'clicks', 'component_id', 'conversions', 'cta_clicks', 'day', 'device', 'dismissals', 'eligible', 'entity_id', 'impressions', 'interactions', 'kind', 'page', 'render_errors', 'site', 'submissions', 'unique_impressions', 'variant'].filter((key) => key in (row ?? {}))
    );
    expect(JSON.stringify(row)).not.toMatch(/ip|agent|visitor|duid/i);
  });

  it('a press is a conversion only when the press is the goal', async () => {
    const form = { type: 'LEAD_FORM' as const, placement: 'INLINE_PRIMARY' as const, values: { heading: 'Form', lead_type: 'HOST_LEAD', form_fields: ['EMAIL'] } };
    const id = idOf(await liveCampaign({ components: [bar({ id: 'bar-0001' }), form], goal: 'LEAD' }));
    await recordEvents(batch([event('CTA_CLICK', id)]));
    expect(await WxStatModel.findOne({}).lean()).toMatchObject({ cta_clicks: 1 });
    expect((await WxStatModel.findOne({}).lean())?.conversions ?? 0).toBe(0);
  });

  it('counts a variant the campaign has, and no other', async () => {
    const variants = [{ key: 'A', name: 'A', weight: 50 }, { key: 'B', name: 'B', weight: 50 }];
    const id = idOf(await liveCampaign({ ...tested, variants }));
    await recordEvents(batch([event('IMPRESSION', id, { variant: 'B' }), event('IMPRESSION', id, { variant: 'Z' })]));
    expect((await WxStatModel.find({}).sort({ variant: 1 }).lean()).map((row) => row.variant)).toEqual(['', 'B']);
  });

  it('ignores what is not published, not there, or not on that website', async () => {
    const id = idOf(await liveCampaign(tested));
    const draft = idOf(await draftCampaign(tested));
    await recordEvents(batch([event('IMPRESSION', draft), event('IMPRESSION', gone()), event('IMPRESSION', id, { component_id: 'other' }), event('IMPRESSION', id, { kind: 'OCCASION' })]));
    await recordEvents(batch([event('IMPRESSION', id)], { site: 'ADS' }));
    expect(await WxStatModel.countDocuments({})).toBe(0);
  });

  it('counts a batch once, however often it is sent', async () => {
    const id = idOf(await liveCampaign(tested));
    const sent = batch([event('IMPRESSION', id)]);
    await Promise.all([recordEvents(sent), recordEvents(sent), recordEvents(sent)]);
    expect(await WxStatModel.findOne({}).lean()).toMatchObject({ impressions: 1 });
  });

  it('refuses a batch that is too big or has no id, and says when the database is down', async () => {
    expect(pathsOf(await refusal(() => recordEvents(batch([], { batch_id: 'x' }))))).toEqual(['batch_id']);
    const many = Array.from({ length: BATCH_LIMITS.events + 1 }, () => event('IMPRESSION', gone()));
    expect(pathsOf(await refusal(() => recordEvents(batch(many))))).toEqual(['events']);
    const down = jest.spyOn(WxBatchModel, 'create').mockRejectedValueOnce(new Error('down'));
    await expect(recordEvents(batch([]))).rejects.toThrow('down');
    down.mockRestore();
  });

  it('only for a visitor who allowed analytics', async () => {
    const id = idOf(await liveCampaign(tested));
    const { recordWebsiteExperienceEvents: send } = websiteExperienceResolvers.Mutation;
    expect(await send(null, { input: batch([event('IMPRESSION', id)]) }, nobody)).toBe(true);
    expect(await WxStatModel.countDocuments({})).toBe(0);
    expect(await send(null, { input: batch([event('IMPRESSION', id)]) }, consenting)).toBe(true);
    expect(await WxStatModel.countDocuments({})).toBe(1);
  });

  it('a row two pages made at once is added to, not lost', async () => {
    const slice = { kind: 'CAMPAIGN' as const, entity_id: gone(), component_id: 'bar-0001', variant: '', site: 'MAIN' as const, path: '/', device: 'MOBILE' as const };
    const real = WxStatModel.bulkWrite.bind(WxStatModel);
    const raced = jest.spyOn(WxStatModel, 'bulkWrite').mockImplementationOnce(() => Promise.reject(Object.assign(new Error('E11000'), { writeErrors: [{ code: 11000, index: 0 }] })));
    raced.mockImplementation(real as never);
    await count(slice, { clicks: 2 });
    expect(await WxStatModel.findOne({ entity_id: slice.entity_id }).lean()).toMatchObject({ clicks: 2, page: '/' });
    raced.mockImplementationOnce(() => Promise.reject(new Error('down')));
    await expect(count(slice, { clicks: 1 })).rejects.toThrow('down');
    raced.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('bad'), { writeErrors: [{ code: 121, index: 0 }] })));
    await expect(count(slice, { clicks: 1 })).rejects.toThrow('bad');
    raced.mockRestore();
  });
});

describe('health', () => {
  it('is what each website last reported', async () => {
    const id = idOf(await liveCampaign(tested));
    await recordEvents(batch([event('RENDER_ERROR', id, { message: 'x'.repeat(400) }), event('RENDER_ERROR', id)], { slots: ['TOP_BAR', 'HEADER'] }));
    const [main, ...rest] = await healthOf();
    expect(main).toMatchObject({ site: 'MAIN', loads_today: 1, render_errors_today: 2, last_error: '' });
    expect(main.last_error_at).toEqual(expect.any(String));
    expect(main.slots.find((one) => one.placement === 'TOP_BAR')?.last_seen_at).toEqual(expect.any(String));
    expect(main.slots.find((one) => one.placement === 'HERO')?.last_seen_at).toBeNull();
    expect(rest.every((one) => one.loads_today === 0 && one.last_error_at === null)).toBe(true);
    await recordEvents(batch([event('RENDER_ERROR', id, { message: 'x'.repeat(400) })]));
    expect((await healthOf())[0]).toMatchObject({ loads_today: 1, render_errors_today: 3, last_error: 'x'.repeat(300) });
  });

  it('starts again each day, and forgets a slot nobody saw for a week', async () => {
    await WxHealthModel.create({ site: 'MAIN', day: '2026-01-01', loads: 9, render_errors: 4, slots: { TOP_BAR: new Date(Date.now() - 8 * DAY) } });
    expect((await healthOf())[0]).toMatchObject({ loads_today: 0, render_errors_today: 0 });
    expect((await healthOf())[0].slots[0]).toEqual({ placement: 'TOP_BAR', last_seen_at: null });
    await recordEvents(batch([], { slots: ['HERO'] }));
    expect((await healthOf())[0]).toMatchObject({ loads_today: 1, render_errors_today: 0 });
    expect(await WxHealthModel.findOne({ site: 'MAIN' }).lean()).toMatchObject({ loads: 1, render_errors: 0 });
  });
});

describe('a campaign’s figures', () => {
  it('are sliced every way, with rates that are never made up', async () => {
    const variants = [{ key: 'A', name: 'Control', weight: 50 }, { key: 'B', name: 'Short', weight: 50 }];
    const id = idOf(await liveCampaign({ ...tested, name: 'Tested one', sites: ['MAIN', 'ADS'], variants }));
    const other = idOf(await liveCampaign({ components: [bar({ id: 'bar-0002' })], name: 'Other one' }));
    await recordEvents(batch([event('IMPRESSION', id, { first: true, variant: 'A' }), event('CLICK', id, { variant: 'A' }), event('CTA_CLICK', id, { variant: 'A' }), event('IMPRESSION', id, { variant: 'B' }), event('DISMISS', id, { variant: 'B' })]));
    await recordEvents(batch([event('IMPRESSION', id, { first: true })], { site: 'ADS', path: '/', device: 'DESKTOP' }));
    await recordEvents(batch([event('CLICK', other, { component_id: 'bar-0002' })], { path: '/unknown' }));
    const all = await campaignAnalytics(null);
    expect(all.totals).toMatchObject({ impressions: 3, unique_impressions: 2, clicks: 2, cta_clicks: 1, dismissals: 1, conversions: 1, ctr: 66.67, conversion_rate: 50 });
    expect(all.by_campaign.map((row) => [row.label, row.impressions])).toEqual([['Tested one', 3], ['Other one', 0]]);
    expect(all.by_campaign[1]).toMatchObject({ ctr: null, conversion_rate: null });
    expect(all.by_site.map((row) => [row.key, row.label])).toEqual([['MAIN', 'Duncit Main Website'], ['ADS', 'Duncit Ads']]);
    expect(all.by_page.map((row) => row.key)).toEqual(['/about', '/', 'OTHER']);
    expect(all.by_device.map((row) => row.key)).toEqual(['MOBILE', 'DESKTOP']);
    expect(all.by_component.map((row) => row.label)).toEqual(['Tested one: ANNOUNCEMENT_BAR', 'Other one: ANNOUNCEMENT_BAR']);
    expect(all.by_variant.map((row) => [row.key, row.label, row.impressions])).toEqual([['A', 'Control', 1], ['B', 'Short', 1]]);
    expect(all.by_day).toHaveLength(30);
    expect(all.by_day.at(-1)).toMatchObject({ impressions: 3 });
    expect(all.by_day[0]).toMatchObject({ impressions: 0, ctr: null });
    const one = await campaignAnalytics({ id, sites: ['ADS'] });
    expect(one.totals.impressions).toBe(1);
    expect(one.by_component[0].label).toBe('ANNOUNCEMENT_BAR');
    expect(await campaignTotals()).toEqual({ impressions_30d: 3, clicks_30d: 2, conversions_30d: 1 });
  });

  it('are nothing before anything was shown, and survive what is gone', async () => {
    expect((await campaignAnalytics({})).totals).toMatchObject({ impressions: 0, ctr: null });
    expect(await campaignTotals()).toEqual({ impressions_30d: 0, clicks_30d: 0, conversions_30d: 0 });
    const ghost = { kind: 'CAMPAIGN' as const, entity_id: gone(), component_id: 'old', variant: 'C', site: 'MAIN' as const, path: '/', device: 'MOBILE' as const };
    await count(ghost, { impressions: 1 });
    const all = await campaignAnalytics({});
    expect(all.by_campaign[0].label).toBe(ghost.entity_id);
    expect(all.by_component[0].label).toBe('old');
    expect(all.by_variant[0].label).toBe('C');
    await WxStatModel.collection.updateOne({ entity_id: ghost.entity_id }, { $set: { site: 'OLD_SITE' } });
    expect((await campaignAnalytics({})).by_site[0].label).toBe('OLD_SITE');
  });

  it('name the components of a draft that has some', async () => {
    const draft = await draftCampaign({ components: [bar({ id: 'bar-0007' })] });
    await count({ kind: 'CAMPAIGN', entity_id: idOf(draft), component_id: 'bar-0007', variant: '', site: 'MAIN', path: '/', device: 'MOBILE' }, { impressions: 1 });
    expect((await campaignAnalytics({ id: idOf(draft) })).by_component[0].label).toBe('ANNOUNCEMENT_BAR');
    const planned = await draftOccasion({ components: [strip({ id: 'strip-07' })] });
    await count({ kind: 'OCCASION', entity_id: idOf(planned), component_id: 'strip-07', variant: '', site: 'MAIN', path: '/', device: 'MOBILE' }, { impressions: 1 });
    expect((await occasionAnalytics({ id: idOf(planned) })).by_component[0].label).toBe('GREETING_STRIP');
  });

  it('name a component by its live copy too', async () => {
    const live = await liveCampaign(tested);
    await recordEvents(batch([event('IMPRESSION', idOf(live))]));
    await websiteCampaignService.update(idOf(live), 1, { components: [bar({ id: 'bar-0009' })] }, actor);
    expect((await campaignAnalytics({ id: idOf(live) })).by_component[0].label).toBe('ANNOUNCEMENT_BAR');
  });
});

describe('an occasion’s figures', () => {
  it('are its own, with how long it showed', async () => {
    const live = await liveOccasion({ components: [strip({ id: 'strip-01' })] });
    const id = idOf(live);
    const seen = (type: WxEvent['type'], over: Partial<WxEvent> = {}) => event(type, id, { kind: 'OCCASION', component_id: 'strip-01', ...over });
    await recordEvents(batch([seen('ELIGIBLE', { component_id: '' }), seen('IMPRESSION', { first: true }), seen('INTERACTION'), seen('CLICK'), seen('DISMISS')]));
    const all = await occasionAnalytics(null);
    expect(all.totals).toMatchObject({ eligible_visits: 1, impressions: 1, unique_impressions: 1, interactions: 2, dismissals: 1 });
    expect(all.by_occasion[0]).toMatchObject({ key: id, label: 'Diwali 2027' });
    expect(all.by_component.map((row) => row.label)).toEqual(['Diwali 2027: GREETING_STRIP']);
    expect(all.by_site[0].label).toBe('Duncit Main Website');
    expect(all.by_device[0].key).toBe('MOBILE');
    expect(all.by_day.at(-1)?.impressions).toBe(1);
    expect(all.durations).toEqual([{ id, name: 'Diwali 2027', hours: expect.any(Number) }]);
    expect(all.durations[0].hours).toBeGreaterThan(0.5);
    expect((await occasionAnalytics({ id })).by_component[0].label).toBe('GREETING_STRIP');
    expect(await occasionOverview()).toMatchObject({ eligible_visits_30d: 1, impressions_30d: 1, interactions_30d: 2 });
    expect((await campaignAnalytics({})).totals.impressions).toBe(0);
  });

  it('are nothing before anything was shown, and survive what is gone', async () => {
    expect(await occasionAnalytics({})).toMatchObject({ totals: { impressions: 0 }, durations: [] });
    const ghost = { kind: 'OCCASION' as const, entity_id: gone(), component_id: 'old', variant: '', site: 'MAIN' as const, path: '/', device: 'MOBILE' as const };
    await count(ghost, { impressions: 1 });
    await WxStatModel.collection.updateOne({ entity_id: ghost.entity_id }, { $set: { site: 'OLD_SITE' } });
    const all = await occasionAnalytics({});
    expect([all.by_occasion[0].label, all.by_component[0].label, all.by_site[0].label]).toEqual([ghost.entity_id, 'old', 'OLD_SITE']);
  });

  it('a showing that is ahead or long over adds no hours', async () => {
    const ahead = await liveOccasion({ name: 'Ahead one', starts_at: later(DAY), ends_at: later(2 * DAY) });
    expect((await occasionAnalytics({ id: idOf(ahead) })).durations).toEqual([]);
    await WxOccasionModel.updateOne({ _id: ahead._id }, { $set: { live_windows: [{ starts_at: new Date(Date.now() - 2 * DAY), ends_at: null }] } });
    expect((await occasionAnalytics({ id: idOf(ahead) })).durations[0].hours).toBeGreaterThan(47);
  });
});

describe('figuresBy', () => {
  it('reads only the days and the websites asked for', async () => {
    const id = gone();
    const row = { kind: 'CAMPAIGN', entity_id: id, component_id: 'c', variant: '', page: '/', device: 'MOBILE' };
    await WxStatModel.create([{ ...row, site: 'MAIN', day: '2026-11-01', clicks: 1 }, { ...row, site: 'ADS', day: '2026-11-02', clicks: 2 }, { ...row, site: 'MAIN', day: '2026-12-25', clicks: 4 }]);
    const clicks = async (over: object) => (await figuresBy({ kind: 'CAMPAIGN', ...dayRange('2026-11-01', '2026-11-30'), ...over }, null))[0]?.clicks ?? 0;
    expect(await clicks({})).toBe(3);
    expect(await clicks({ sites: ['ADS'] })).toBe(2);
    expect(await clicks({ sites: [] })).toBe(3);
    expect(await clicks({ id: gone() })).toBe(0);
    expect((await figuresBy({ kind: 'CAMPAIGN', ...dayRange('2026-11-01', '2026-12-31') }, 'day')).map((one) => one._id)).toEqual(['2026-11-01', '2026-11-02', '2026-12-25']);
  });
});
