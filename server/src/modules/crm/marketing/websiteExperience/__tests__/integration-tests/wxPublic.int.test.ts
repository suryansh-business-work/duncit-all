import express from 'express';
import request from 'supertest';
import { websiteCampaignService } from '../../campaigns/wxCampaign.service';
import { websiteOccasionService } from '../../occasions/wxOccasion.service';
import { liveClaims, liveSet, nextChange } from '../../shared/wx.live';
import { WxSettingsModel } from '../../shared/wx.models';
import { draftConfig, openPreview, previewLink } from '../../shared/wx.preview';
import { MAX_AGE_SECONDS, maxAge, publicConfig, publicLanding } from '../../shared/wx.public';
import { buildWebsiteExperienceRouter } from '../../shared/wx.router';
import * as publicModule from '../../shared/wx.public';
import * as previewModule from '../../shared/wx.preview';
import { setSafeguards, setSwitch, settingsDoc, settingsView } from '../../shared/wx.settings';
import { sitesView, componentsView } from '../../shared/wx.view';
import type { WxConfig } from '../../shared/wx.types';
import { DAY, HOUR, actor, bar, draftCampaign, draftOccasion, forgetAll, gone, indexesReady, landing, later, liveCampaign, liveOccasion, pathsOf, popup, refusal, strip } from '../fixtures';

/** What a visitor's browser is sent, and what it never is. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);
afterEach(() => jest.restoreAllMocks());

const app = express().use('/wx', buildWebsiteExperienceRouter());
const idOf = (record: { _id: unknown }) => String(record._id);
const types = (config: WxConfig) => config.items.map((item) => item.type);

describe('a page’s configuration', () => {
  it('has only what is published, on that website and page, at this moment', async () => {
    const live = await liveCampaign({ components: [bar({ pages: ['/about'] })] });
    await draftCampaign({ name: 'A secret draft' });
    await websiteCampaignService.schedule(idOf(await draftCampaign({ name: 'A later one' })), 1, later(DAY), null, true, actor);
    await websiteCampaignService.pause(idOf(await liveCampaign({ name: 'A paused one' })), 1, actor);
    await websiteCampaignService.archive(idOf(await liveCampaign({ name: 'An archived one' })), 1, actor);
    const config = await publicConfig('MAIN', '/about/?x=1');
    expect(config.items.map((item) => item.entity_id)).toEqual([idOf(live)]);
    expect(config).toMatchObject({ v: 1, site: 'MAIN', path: '/about', safeguards: { cooldown_seconds: 30, max_intrusive: 2 } });
    expect((await publicConfig('MAIN', '/')).items).toEqual([]);
    expect((await publicConfig('ADS', '/about')).items).toEqual([]);
    expect(JSON.stringify(config)).not.toContain('secret');
  });

  it('carries no names, notes, people or versions', async () => {
    await liveCampaign({ name: 'Internal name', description: 'Internal note' });
    const text = JSON.stringify(await publicConfig('MAIN', '/'));
    for (const hidden of ['Internal', actor.id, '"version"', 'created_by', '"state"']) expect(text).not.toContain(hidden);
  });

  it('shows the live copy while a newer draft waits', async () => {
    const live = await liveCampaign();
    await websiteCampaignService.update(idOf(live), 1, { components: [bar({ values: { heading: 'Not yet' } })] }, actor);
    expect((await publicConfig('MAIN', '/')).items[0].values.heading).toBe('Pods this week');
  });

  it('puts campaigns before occasions, then the higher priority', async () => {
    await liveOccasion({ priority: 100 });
    await liveCampaign({ name: 'Low one', priority: 10, components: [bar({ values: { heading: 'Low' } })] });
    await liveCampaign({ name: 'High one', priority: 90, components: [bar({ values: { heading: 'High' } })] });
    const { items } = await publicConfig('MAIN', '/');
    expect(items.map((item) => item.values.heading)).toEqual(['High', 'Low', 'Happy Diwali']);
    expect(new Set(items.map((item) => item.group))).toEqual(new Set(['TOP_BAR']));
  });

  it('both systems show side by side where they do not want one place', async () => {
    await liveOccasion({ components: [{ type: 'HEADER_GARLAND', values: {} }, strip({ placement: 'FOOTER' })] });
    await liveCampaign({ components: [bar(), popup()] });
    expect(types(await publicConfig('MAIN', '/'))).toEqual(['ANNOUNCEMENT_BAR', 'PROMO_POPUP', 'HEADER_GARLAND', 'GREETING_STRIP']);
  });

  it('an occasion that is off, over, or between its dates shows nothing', async () => {
    const live = await liveOccasion();
    expect((await publicConfig('MAIN', '/')).items).toHaveLength(1);
    expect((await publicConfig('MAIN', '/', new Date(Date.now() + 4 * DAY))).items).toEqual([]);
    await websiteOccasionService.setEnabled(idOf(live), 1, false, actor);
    expect((await publicConfig('MAIN', '/')).items).toEqual([]);
  });

  it('says when it changes by itself, and is never kept past it', async () => {
    expect((await publicConfig('MAIN', '/')).next_change_at).toBeNull();
    const ends = later(10_000);
    await liveCampaign({ ends_at: ends });
    const config = await publicConfig('MAIN', '/');
    expect(config.next_change_at).toBe(ends);
    expect(maxAge(config)).toBeLessThanOrEqual(10);
    expect(maxAge(config, new Date(Date.parse(ends) + 1000))).toBe(0);
    expect(maxAge({ ...config, next_change_at: null })).toBe(MAX_AGE_SECONDS);
    expect(maxAge({ ...config, next_change_at: later(HOUR) })).toBe(MAX_AGE_SECONDS);
    expect(nextChange(await liveSet(), 'ADS', new Date())).toBeNull();
  });

  it('a record without a live copy, or with no open window, is nothing', async () => {
    await liveCampaign({ starts_at: later(DAY) });
    await liveOccasion({ starts_at: later(DAY), ends_at: later(2 * DAY) });
    expect((await publicConfig('MAIN', '/')).items).toEqual([]);
    const set = await liveSet();
    expect(liveClaims(set, new Date()).map((one) => one.kind)).toEqual(['CAMPAIGN', 'OCCASION']);
    expect(liveClaims(set, new Date(Date.now() + 9 * DAY)).map((one) => one.kind)).toEqual(['CAMPAIGN']);
  });
});

describe('the emergency switches', () => {
  it('take one system off every website, and nothing is unpublished', async () => {
    await liveCampaign();
    await liveOccasion({ components: [{ type: 'HEADER_GARLAND', values: {} }] });
    await setSwitch('CAMPAIGN', false, 'The banner covers the menu', actor);
    forgetAll();
    expect(types(await publicConfig('MAIN', '/'))).toEqual(['HEADER_GARLAND']);
    await setSwitch('OCCASION', false, 'Off for now', actor);
    forgetAll();
    expect(types(await publicConfig('MAIN', '/'))).toEqual([]);
    await setSwitch('CAMPAIGN', true, 'Fixed', actor);
    forgetAll();
    expect(types(await publicConfig('MAIN', '/'))).toEqual(['ANNOUNCEMENT_BAR']);
    const view = await settingsView(await settingsDoc());
    expect(view).toMatchObject({ campaigns: { enabled: true, reason: 'Fixed' }, occasions: { enabled: false, reason: 'Off for now' } });
    expect(view.occasions.changed_at).toEqual(expect.any(String));
  });

  it('need a reason', async () => {
    expect(pathsOf(await refusal(() => setSwitch('CAMPAIGN', false, ' x ', actor)))).toEqual(['reason']);
    expect(pathsOf(await refusal(() => setSwitch('CAMPAIGN', false, 'x'.repeat(301), actor)))).toEqual(['reason']);
  });

  it('the safeguards are held to what a visitor can bear', async () => {
    await setSafeguards({ cooldown_seconds: 60, max_intrusive: 1 }, actor);
    forgetAll();
    expect((await publicConfig('MAIN', '/')).safeguards).toEqual({ cooldown_seconds: 60, max_intrusive: 1 });
  });

  it.each([
    [{ cooldown_seconds: -1, max_intrusive: 1 }, 'cooldown_seconds'],
    [{ cooldown_seconds: 601, max_intrusive: 1 }, 'cooldown_seconds'],
    [{ cooldown_seconds: 1.5, max_intrusive: 1 }, 'cooldown_seconds'],
    [{ cooldown_seconds: 1, max_intrusive: -1 }, 'max_intrusive'],
    [{ cooldown_seconds: 1, max_intrusive: 11 }, 'max_intrusive'],
    [{ cooldown_seconds: 1, max_intrusive: 0.5 }, 'max_intrusive'],
  ])('%j is out of bounds', async (bad, path) => {
    expect(pathsOf(await refusal(() => setSafeguards(bad, actor)))).toEqual([path]);
  });

  it('start on, with nobody’s name on them', async () => {
    await WxSettingsModel.deleteMany({});
    expect(await settingsView(await settingsDoc())).toMatchObject({ campaigns: { enabled: true, changed_by: '', changed_at: null }, cooldown_seconds: 30, max_intrusive: 2 });
    expect(await settingsView({ ...(await settingsDoc()), updated_at: null })).toMatchObject({ updated_at: null });
  });
});

describe('a landing page', () => {
  it('is there while its campaign runs, at its own address', async () => {
    const live = await liveCampaign({ components: [landing('host-now', { values: { image_desktop: 'https://ik.imagekit.io/esdata1/a.png' } })] });
    expect(await publicLanding('MAIN', 'CAMPAIGN', 'host-now')).toEqual({ title: 'A page', description: 'About it', image: 'https://ik.imagekit.io/esdata1/a.png' });
    expect(await publicLanding('MAIN', 'CAMPAIGN', 'other')).toBeNull();
    expect(await publicLanding('ADS', 'CAMPAIGN', 'host-now')).toBeNull();
    expect(await publicLanding('MAIN', 'OCCASION', 'host-now')).toBeNull();
    await websiteCampaignService.pause(idOf(live), 1, actor);
    expect(await publicLanding('MAIN', 'CAMPAIGN', 'host-now')).toBeNull();
  });

  it('an occasion has its own', async () => {
    const page = { type: 'CELEBRATION_PAGE' as const, values: { page_slug: 'diwali', page_seo_title: 'Diwali', page_seo_description: 'At Duncit', heading: 'Diwali', body: 'Words' } };
    await liveOccasion({ components: [page] });
    expect(await publicLanding('MAIN', 'OCCASION', 'diwali')).toEqual({ title: 'Diwali', description: 'At Duncit', image: '' });
  });
});

describe('over HTTP', () => {
  it('a website reads its configuration, for a few seconds at a time', async () => {
    await liveCampaign();
    const answer = await request(app).get('/wx/config').query({ site: 'MAIN', path: '/' });
    expect(answer.status).toBe(200);
    expect(answer.headers['cache-control']).toBe('public, max-age=20, s-maxage=20');
    expect(answer.body.items).toHaveLength(1);
    expect((await request(app).get('/wx/config').query({ site: 'MAIN' })).body.path).toBe('/');
  });

  it('an answer about to change is not kept', async () => {
    await liveCampaign({ ends_at: later(900) });
    expect((await request(app).get('/wx/config').query({ site: 'MAIN', path: '/' })).headers['cache-control']).toBe('no-store');
  });

  it('an unknown website is refused, a failure is a plain one', async () => {
    expect((await request(app).get('/wx/config').query({ site: 'ECOMM' })).status).toBe(400);
    expect((await request(app).get('/wx/config')).status).toBe(400);
    jest.spyOn(publicModule, 'publicConfig').mockRejectedValueOnce(new Error('mongo is down'));
    const failed = await request(app).get('/wx/config').query({ site: 'MAIN' });
    expect(failed.status).toBe(503);
    expect(failed.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(failed.body)).not.toContain('mongo');
  });

  it('a landing page’s card, or a 404', async () => {
    await liveCampaign({ components: [landing('host-now')] });
    const query = { site: 'MAIN', kind: 'CAMPAIGN', slug: 'host-now' };
    expect((await request(app).get('/wx/landing').query(query)).body).toEqual({ title: 'A page', description: 'About it', image: '' });
    const refused = await Promise.all([{ slug: 'other' }, { slug: '../x' }, { kind: 'POD' }, { site: 'ECOMM' }].map((over) => request(app).get('/wx/landing').query({ ...query, ...over })));
    expect(refused.map((one) => one.status)).toEqual([404, 404, 404, 404]);
  });

  it('a preview, for a good token only', async () => {
    const draft = await draftCampaign();
    const { token } = await previewLink({ site: 'MAIN', campaign_ids: [idOf(draft)] });
    const good = await request(app).post('/wx/preview').send({ token, path: '/' });
    expect(good.status).toBe(200);
    expect(good.headers['cache-control']).toBe('no-store');
    expect(good.headers['x-robots-tag']).toBe('noindex');
    expect(good.body).toMatchObject({ preview: true, portal_origin: 'https://marketing.duncit.com', items: [{ type: 'ANNOUNCEMENT_BAR' }] });
    const refused = await Promise.all([{ token: `${token}x` }, { token: 'nope' }, {}].map((bad) => request(app).post('/wx/preview').send(bad)));
    expect(refused.map((one) => one.status)).toEqual([401, 401, 401]);
    expect((await request(app).post('/wx/preview')).status).toBe(401);
    jest.spyOn(previewModule, 'openPreview').mockRejectedValueOnce(new Error('mongo is down'));
    expect((await request(app).post('/wx/preview').send({ token })).status).toBe(503);
  });
});

describe('a preview', () => {
  it('shows drafts on the real page, whatever their dates, and changes nothing', async () => {
    const campaign = await draftCampaign({ starts_at: later(30 * DAY) });
    const occasion = await draftOccasion({ starts_at: later(30 * DAY), ends_at: later(31 * DAY), components: [strip({ placement: 'FOOTER' })] });
    const preview = await previewLink({ site: 'MAIN', path: '/about', campaign_ids: [idOf(campaign)], occasion_ids: [idOf(occasion)] });
    expect(preview).toMatchObject({ site: 'MAIN', path: '/about', origin: 'https://duncit.com' });
    expect(preview.url).toBe(`https://duncit.com/about?wx_preview=${encodeURIComponent(preview.token)}`);
    expect(types(JSON.parse(preview.config_json))).toEqual(['ANNOUNCEMENT_BAR', 'GREETING_STRIP']);
    const opened = await openPreview(preview.token, '/about');
    expect(types(opened)).toEqual(['ANNOUNCEMENT_BAR', 'GREETING_STRIP']);
    expect(opened.expires_at).toBe(new Date(Date.parse(opened.expires_at)).toISOString());
    expect(opened.safeguards).toEqual({ cooldown_seconds: 0, max_intrusive: 99 });
    expect((await publicConfig('MAIN', '/about')).items).toEqual([]);
  });

  it('shows what is live beside it, once, unless asked not to', async () => {
    const live = await liveCampaign({ components: [bar({ values: { heading: 'Old' } })] });
    await websiteCampaignService.update(idOf(live), 1, { components: [bar({ values: { heading: 'New' } })] }, actor);
    await liveOccasion({ components: [strip({ placement: 'FOOTER' })] });
    const headings = async (include_active?: boolean) => {
      const preview = await previewLink({ site: 'MAIN', campaign_ids: [idOf(live)], include_active });
      return (JSON.parse(preview.config_json) as WxConfig).items.map((item) => item.values.heading);
    };
    expect(await headings()).toEqual(['New', 'Happy Diwali']);
    expect(await headings(false)).toEqual(['New']);
  });

  it('of a switched-off system shows its drafts and not what is off', async () => {
    const draft = await draftCampaign({ name: 'Draft one', components: [popup()] });
    await liveCampaign();
    await setSwitch('CAMPAIGN', false, 'Off for now', actor);
    forgetAll();
    const preview = await previewLink({ site: 'MAIN', campaign_ids: [idOf(draft)] });
    expect(types(JSON.parse(preview.config_json))).toEqual(['PROMO_POPUP']);
  });

  it('expires, is for one website, and opens no pattern', async () => {
    const draft = await draftCampaign();
    const preview = await previewLink({ site: 'MAIN', path: '/blog/*', campaign_ids: [idOf(draft)] });
    expect(preview.path).toBe('/');
    jest.useFakeTimers({ now: Date.now() + 21 * 60_000, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    expect(await refusal(() => openPreview(preview.token, '/'))).toMatchObject({ code: 'UNAUTHENTICATED' });
    jest.useRealTimers();
    expect((await openPreview(preview.token, `/${'x'.repeat(300)}`)).path).toBe('/');
  });

  it('of something that is gone, or of too much, is refused', async () => {
    expect(await refusal(() => previewLink({ site: 'MAIN', campaign_ids: [gone()] }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(pathsOf(await refusal(() => previewLink({ site: 'MAIN', campaign_ids: Array.from({ length: 11 }, gone) })))).toEqual(['campaign_ids']);
  });
});

describe('unsaved work', () => {
  const drawn = async (input: Parameters<typeof draftConfig>[0]) => (JSON.parse(await draftConfig(input)) as WxConfig).items;

  it('is drawn as it is typed, half done', async () => {
    const [item] = await drawn({ site: 'MAIN', campaign: { components: [bar({ id: 'bar-0001', values: { heading: '' } })] } });
    expect(item).toMatchObject({ component_id: 'bar-0001', entity_id: 'draft', type: 'ANNOUNCEMENT_BAR' });
    expect(item.values).not.toHaveProperty('heading');
    expect((await drawn({ site: 'MAIN', occasion: { components: [strip()] } }))[0].type).toBe('GREETING_STRIP');
    expect(await drawn({ site: 'MAIN' })).toEqual([]);
  });

  it('takes the place of the record it belongs to', async () => {
    const live = await liveCampaign({ components: [bar({ id: 'bar-0001', values: { heading: 'Live' } })] });
    const items = await drawn({ site: 'MAIN', campaign_id: idOf(live), campaign: { components: [bar({ id: 'bar-0001', values: { heading: 'Typed' } })] }, include_active: true, campaign_ids: [idOf(live)] });
    expect(items.map((item) => item.values.heading)).toEqual(['Typed']);
    const occasion = await liveOccasion({ components: [strip({ id: 'strip-01' })] });
    const both = await drawn({ site: 'MAIN', occasion_id: idOf(occasion), occasion: { name: 'Typed one' }, campaign_ids: [idOf(live)], occasion_ids: [idOf(occasion)] });
    expect(both.map((item) => item.values.heading)).toEqual(['Live', 'Happy Diwali']);
  });
});

describe('what the console is told', () => {
  it('every website with its address, pages and places', async () => {
    const sites = await sitesView();
    expect(sites.map((one) => [one.site, one.url])).toEqual([['MAIN', 'https://duncit.com'], ['EARNWITH', 'https://earnwith.duncit.com'], ['ADS', 'https://ads.duncit.com'], ['PARTNERS', 'https://partners.duncit.com']]);
    expect(sites[0].placements.find((one) => one.placement === 'TOP_BAR')?.components).toEqual(['ANNOUNCEMENT_BAR', 'COUNTDOWN_BANNER', 'GREETING_STRIP', 'FESTIVE_BAR', 'OCCASION_COUNTDOWN']);
  });

  it('every component with its values and their limits', () => {
    const [form] = componentsView('CAMPAIGN', 'LEAD_FORM');
    const field = (key: string) => form.fields.find((one) => one.key === key);
    expect(field('heading')).toMatchObject({ required: true, max_length: 90, default_json: null, depends_on_field: null, options: [] });
    expect(field('form_fields')).toMatchObject({ type: 'ENUM_LIST', default_json: '["EMAIL","PHONE","CITY"]' });
    expect(field('image_alt')).toMatchObject({ depends_on_field: 'image_desktop', depends_on_values: ['*'], required: false });
    expect(componentsView('OCCASION')).toHaveLength(23);
    expect(componentsView('OCCASION', 'LEAD_FORM')).toEqual([]);
  });
});
