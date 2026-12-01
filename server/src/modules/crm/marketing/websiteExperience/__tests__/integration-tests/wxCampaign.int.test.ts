import { WxCampaignModel } from '../../campaigns/wxCampaign.model';
import { websiteCampaignService as service } from '../../campaigns/wxCampaign.service';
import { campaignCalendar, campaignOverview, campaignView, templateView } from '../../campaigns/wxCampaign.view';
import { campaignTemplates } from '../../campaigns/wxCampaign.templates';
import { logTable } from '../../shared/wx.log';
import { WxLogModel, WxStatModel, WxVersionModel } from '../../shared/wx.models';
import { KEPT_VERSIONS, hasHistory, versionsOf } from '../../shared/wx.records';
import { DAY, HOUR, actor, agent, bar, campaignInput, draftCampaign, forgetAll, gone, indexesReady, landing, later, leadForm, liveCampaign, pathsOf, popup, refusal } from '../fixtures';

/** A website campaign from its first draft to its archive. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);

const idOf = (record: { _id: unknown }) => String(record._id);

describe('a draft', () => {
  it('is saved half done, and nobody outside sees it', async () => {
    const draft = await service.create({ name: 'Pods', components: [bar({ values: { heading: '' } })] }, null, null, actor);
    expect(campaignView(draft)).toMatchObject({ name: 'Pods', status: 'DRAFT', version: 1, live_version: null, has_unpublished_changes: false, goal: 'CTA_CLICK', timezone: 'Asia/Kolkata', priority: 50, starts_at: null });
    expect(campaignView(draft).utm_campaign).toMatch(/^pods-[\da-f]{6}$/);
    expect(await versionsOf(idOf(draft))).toHaveLength(1);
  });

  it('needs a name, and a template that exists', async () => {
    expect(pathsOf(await refusal(() => service.create({ name: ' ' }, 'nope', null, actor)))).toEqual(['template', 'name']);
    expect(pathsOf(await refusal(() => service.create({}, null, null, actor)))).toEqual(['name']);
  });

  it('starts from a template, which its own components replace', async () => {
    const fromTemplate = await service.create({ name: 'Venues' }, 'venue_onboarding', null, actor);
    expect(fromTemplate.content).toMatchObject({ objective: 'VENUE_ONBOARDING', goal: 'LEAD', sites: ['PARTNERS'] });
    expect(fromTemplate.content.components.map((one) => one.type)).toEqual(['ANNOUNCEMENT_BAR', 'LEAD_FORM']);
    const own = await service.create({ name: 'Venues', components: [bar()] }, 'venue_onboarding', null, actor);
    expect(own.content.components.map((one) => one.type)).toEqual(['ANNOUNCEMENT_BAR']);
  });

  it('is made once for one retry key, even when it arrives twice at once', async () => {
    const [one, two] = await Promise.all([service.create(campaignInput(), null, 'retry-1', actor), service.create(campaignInput(), null, 'retry-1', actor)]);
    expect(idOf(one)).toBe(idOf(two));
    expect(idOf(await service.create(campaignInput(), null, 'retry-1', actor))).toBe(idOf(one));
    expect(idOf(await service.create(campaignInput(), null, 'retry-1', { ...actor, id: gone() }))).not.toBe(idOf(one));
    expect(await WxCampaignModel.countDocuments({ client_key: 'retry-1' })).toBe(2);
  });

  it('tells a real failure from a lost race', async () => {
    const failure = jest.spyOn(WxCampaignModel, 'create').mockRejectedValueOnce(new Error('down'));
    await expect(service.create(campaignInput(), null, 'retry-2', actor)).rejects.toThrow('down');
    failure.mockRestore();
  });

  it.each([
    [{ name: 'ab' }, ['name']],
    [{ description: 'x'.repeat(501) }, ['description']],
    [{ priority: 101 }, ['priority']],
    [{ utm_campaign: 'Not A Tag' }, ['utm_campaign']],
    [{ timezone: 'Mars/Base' }, ['timezone']],
    [{ starts_at: 'soon' }, ['starts_at']],
    [{ components: [bar({ placement: 'FOOTER' })] }, ['components[0].placement']],
  ])('refuses %j', async (over, paths) => {
    expect(pathsOf(await refusal(() => draftCampaign(over)))).toEqual(paths);
  });

  it('changes only what is sent, and keeps every version', async () => {
    const draft = await draftCampaign({ description: 'First', priority: 10 });
    const saved = await service.update(idOf(draft), 1, { name: 'Pods now', utm_campaign: 'pods-now', starts_at: later(DAY), sites: ['MAIN', 'ADS', 'MAIN'] }, actor);
    expect(saved.content).toMatchObject({ name: 'Pods now', description: 'First', priority: 10, utm_campaign: 'pods-now', sites: ['MAIN', 'ADS'] });
    expect(saved.version).toBe(2);
    const cleared = await service.update(idOf(draft), 2, { starts_at: null, name: null, description: null }, agent);
    expect(cleared.content).toMatchObject({ starts_at: null, name: 'Pods now', description: 'First' });
    expect((await versionsOf(idOf(draft))).map((one) => one.version)).toEqual([3, 2, 1]);
  });

  it('is never saved over somebody else’s change', async () => {
    const draft = await draftCampaign();
    await service.update(idOf(draft), 1, { name: 'First one' }, actor);
    expect(await refusal(() => service.update(idOf(draft), 1, { name: 'Second one' }, actor))).toMatchObject({ code: 'VERSION_CONFLICT', current_version: 2 });
  });

  it('two saves at the same moment: one wins', async () => {
    const draft = await draftCampaign();
    const results = await Promise.allSettled([service.update(idOf(draft), 1, { name: 'One one' }, actor), service.update(idOf(draft), 1, { name: 'Two two' }, actor)]);
    expect(results.map((one) => one.status).sort((a, b) => a.localeCompare(b))).toEqual(['fulfilled', 'rejected']);
    expect((await service.get(idOf(draft))).version).toBe(2);
  });

  it('is refused where a website no longer has what it uses', async () => {
    const draft = await draftCampaign({ components: [bar({ pages: ['/about'] })] });
    expect(pathsOf(await refusal(() => service.update(idOf(draft), 1, { sites: ['ADS'] }, actor)))).toContain('components[0].pages[0]');
  });

  it('is deleted for good only while nobody outside ever saw it', async () => {
    const draft = await draftCampaign();
    expect(await service.deleteDraft(idOf(draft), actor)).toBe(true);
    expect(await refusal(() => service.get(idOf(draft)))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await WxVersionModel.countDocuments({ entity_id: idOf(draft) })).toBe(0);
    const live = await liveCampaign();
    expect(await refusal(() => service.deleteDraft(idOf(live), actor))).toMatchObject({ code: 'CONFLICT' });
    const counted = await draftCampaign();
    await WxStatModel.create({ kind: 'CAMPAIGN', entity_id: idOf(counted), component_id: 'c', site: 'MAIN', page: '/', device: 'MOBILE', day: '2026-12-01' });
    expect(await hasHistory(idOf(counted), null)).toBe(true);
    expect(await refusal(() => service.deleteDraft(idOf(counted), actor))).toMatchObject({ code: 'CONFLICT' });
  });

  it('that changed under the delete stays', async () => {
    const draft = await draftCampaign();
    const raced = jest.spyOn(WxCampaignModel, 'deleteOne').mockResolvedValueOnce({ acknowledged: true, deletedCount: 0 });
    expect(await refusal(() => service.deleteDraft(idOf(draft), actor))).toMatchObject({ code: 'CONFLICT' });
    raced.mockRestore();
  });

  it('is not found by an id that is not one', async () => {
    expect(await refusal(() => service.get('nope'))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(() => service.get(gone()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('publishing', () => {
  it('goes live now, and stays what it is while the draft changes', async () => {
    const live = await liveCampaign();
    expect(campaignView(live)).toMatchObject({ status: 'ACTIVE', live_version: 1, has_unpublished_changes: false });
    const edited = await service.update(idOf(live), 1, { name: 'Changed' }, actor);
    expect(campaignView(edited)).toMatchObject({ status: 'ACTIVE', version: 2, live_version: 1, has_unpublished_changes: true });
    expect(edited.live?.name).toBe('Pods this week');
    const again = await service.publish(idOf(live), 2, false, actor);
    expect(again.live?.name).toBe('Changed');
    expect(again.live_windows[0].starts_at).toEqual(live.live_windows[0].starts_at);
  });

  it('waits for its start, and stops at its end', async () => {
    const draft = await draftCampaign();
    const scheduled = await service.schedule(idOf(draft), 1, later(DAY), later(2 * DAY), false, actor);
    expect(campaignView(scheduled)).toMatchObject({ status: 'SCHEDULED', version: 2, live_version: 2 });
    expect(campaignView(scheduled, new Date(Date.now() + DAY + HOUR)).status).toBe('ACTIVE');
    expect(campaignView(scheduled, new Date(Date.now() + 3 * DAY)).status).toBe('EXPIRED');
    expect(pathsOf(await refusal(() => service.schedule(idOf(draft), 2, later(-HOUR), null, false, actor)))).toEqual(['starts_at']);
    expect(pathsOf(await refusal(() => service.schedule(idOf(draft), 2, 'soon', null, false, actor)))).toEqual(['starts_at']);
  });

  it('an evergreen campaign runs until it is paused', async () => {
    const live = await liveCampaign();
    expect(campaignView(live, new Date(Date.now() + 900 * DAY)).status).toBe('ACTIVE');
    expect(campaignView(live).live_ends_at).toBeNull();
  });

  it.each([
    [{ components: [] }, ['components']],
    [{ sites: [] }, ['sites']],
    [{ components: [bar({ enabled: false })] }, ['components']],
    [{ components: [bar({ values: { heading: '' } })] }, ['components[0].values.heading']],
    [{ ends_at: later(-HOUR) }, ['ends_at']],
    [{ starts_at: later(2 * DAY), ends_at: later(DAY) }, ['ends_at']],
    [{ goal: 'LEAD' as const }, ['goal']],
    [{ goal: 'CTA_CLICK' as const, components: [bar({ values: { cta_label: '', cta_url: '' } })] }, ['goal']],
  ])('refuses %j until it is finished', async (over, paths) => {
    const draft = await draftCampaign(over);
    const refused = await refusal(() => service.publish(idOf(draft), 1, true, actor));
    for (const path of paths) expect(pathsOf(refused)).toContain(path);
    expect((await service.get(idOf(draft))).state).toBe('DRAFT');
  });

  it('refuses a countdown to a moment that has passed', async () => {
    const draft = await draftCampaign({ components: [{ type: 'COUNTDOWN_BANNER', placement: 'INLINE_PRIMARY', values: { heading: 'Ends', countdown_to: later(-HOUR), cta_label: 'Go', cta_url: '/' } }] });
    expect(pathsOf(await refusal(() => service.publish(idOf(draft), 1, true, actor)))).toEqual(['components[0].values.countdown_to']);
  });

  it('no two live pages share an address', async () => {
    await liveCampaign({ components: [landing('host-now')] });
    const second = await draftCampaign({ components: [bar(), landing('host-now')] });
    expect(pathsOf(await refusal(() => service.publish(idOf(second), 1, true, actor)))).toEqual(['components[1].values.page_slug']);
    const elsewhere = await draftCampaign({ sites: ['ADS'], components: [landing('host-now')] });
    expect((await service.publish(idOf(elsewhere), 1, true, actor)).live_slug).toBe('host-now');
  });

  it('asks before it takes a place somebody else has', async () => {
    await liveCampaign({ name: 'The first one', priority: 80 });
    const second = await draftCampaign({ name: 'The second one' });
    const refused = await refusal(() => service.publish(idOf(second), 1, false, actor));
    expect(refused).toMatchObject({ code: 'CONFLICTS', conflicts: [{ severity: 'WARNING', winner: 'OTHER', other_name: 'The first one' }] });
    expect((await service.publish(idOf(second), 1, true, actor)).state).toBe('LIVE');
  });

  it('never runs two takeovers that tie', async () => {
    const takeover = { type: 'TAKEOVER' as const, values: { heading: 'Big', cta_label: 'Go', cta_url: '/' } };
    await liveCampaign({ components: [takeover] });
    const second = await draftCampaign({ components: [takeover] });
    expect(await refusal(() => service.publish(idOf(second), 1, true, actor))).toMatchObject({ code: 'CONFLICTS' });
    const first = await service.update(idOf(second), 1, { priority: 60 }, actor);
    expect((await service.publish(idOf(second), first.version, true, actor)).state).toBe('LIVE');
  });

  it('says it all beforehand', async () => {
    await liveCampaign({ name: 'The first one' });
    const draft = await draftCampaign();
    expect(await service.validate(idOf(draft), null)).toMatchObject({ ok: true, issues: [], conflicts: [{ severity: 'WARNING' }] });
    const broken = await service.validate(null, { sites: ['MAIN'], components: [bar({ values: { heading: '' } })] });
    expect(broken.ok).toBe(false);
    expect(broken.issues.map((one) => one.path)).toEqual(expect.arrayContaining(['name', 'components[0].values.heading']));
    const takeover = { type: 'TAKEOVER' as const, values: { heading: 'Big', cta_label: 'Go', cta_url: '/' } };
    await liveCampaign({ components: [takeover] });
    expect((await service.validate(null, campaignInput({ components: [takeover] }))).ok).toBe(false);
    expect((await service.validate()).issues.map((one) => one.path)).toContain('sites');
  });
});

describe('moving on', () => {
  it('pauses, resumes and is archived', async () => {
    const live = await liveCampaign();
    const paused = await service.pause(idOf(live), 1, actor);
    expect(campaignView(paused).status).toBe('PAUSED');
    expect(campaignView(await service.resume(idOf(live), 1, actor)).status).toBe('ACTIVE');
    expect(campaignView(await service.archive(idOf(live), 1, actor)).status).toBe('ARCHIVED');
  });

  it('only from where it makes sense', async () => {
    const draft = await draftCampaign();
    expect(await refusal(() => service.pause(idOf(draft), 1, actor))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusal(() => service.resume(idOf(draft), 1, actor))).toMatchObject({ code: 'CONFLICT' });
    await service.archive(idOf(draft), 1, actor);
    expect(await refusal(() => service.archive(idOf(draft), 1, actor))).toMatchObject({ code: 'CONFLICT', message: 'It is archived already.' });
    expect(await refusal(() => service.update(idOf(draft), 1, { name: 'Again' }, actor))).toMatchObject({ message: expect.stringContaining('Duplicate it') });
    expect(await refusal(() => service.publish(idOf(draft), 1, true, actor))).toMatchObject({ code: 'CONFLICT' });
  });

  it('a pause at the same moment as somebody else’s is refused', async () => {
    const live = await liveCampaign();
    const moved = jest.spyOn(WxCampaignModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    expect(await refusal(() => service.pause(idOf(live), 1, actor))).toMatchObject({ code: 'VERSION_CONFLICT' });
    moved.mockRestore();
  });

  it('is copied as a new draft without its dates or its test', async () => {
    const live = await liveCampaign({ starts_at: later(-HOUR), ends_at: later(DAY), components: [bar({ id: 'bar-0001' })] });
    const copy = await service.duplicate(idOf(live), null, actor);
    expect(copy.content).toMatchObject({ name: 'Pods this week (copy)', starts_at: null, ends_at: null, variants: [] });
    expect(copy.content.components[0].id).not.toBe('bar-0001');
    expect(copy.content.utm_campaign).not.toBe(live.content.utm_campaign);
    expect((await service.duplicate(idOf(live), 'Named', actor)).name).toBe('Named');
    expect(await refusal(() => service.duplicate(idOf(live), '<b>x', actor))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('versions', () => {
  it('an earlier one comes back as the working copy', async () => {
    const draft = await draftCampaign();
    await service.update(idOf(draft), 1, { name: 'Second name' }, actor);
    const back = await service.rollback(idOf(draft), 2, 1, actor);
    expect(back).toMatchObject({ name: 'Pods this week', version: 3, live: null, state: 'DRAFT' });
    expect((await versionsOf(idOf(draft)))[0]).toMatchObject({ version: 3, note: 'ROLLED_BACK_TO_1' });
  });

  it('and goes live at once while the campaign runs', async () => {
    const live = await liveCampaign();
    await service.update(idOf(live), 1, { name: 'Second name' }, actor);
    const back = await service.rollback(idOf(live), 2, 1, actor);
    expect(back).toMatchObject({ version: 3, live_version: 3, state: 'LIVE' });
    expect(back.live?.name).toBe('Pods this week');
  });

  it('a running campaign is never rolled back to something unfinished', async () => {
    const draft = await draftCampaign({ components: [bar({ values: { heading: '' } })] });
    const fixed = await service.update(idOf(draft), 1, { components: [bar()] }, actor);
    await service.publish(idOf(draft), fixed.version, true, actor);
    expect(await refusal(() => service.rollback(idOf(draft), 2, 1, actor))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => service.rollback(idOf(draft), 2, 99, actor))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('the oldest unpublished ones are let go', async () => {
    const draft = await draftCampaign();
    await WxVersionModel.create({ kind: 'CAMPAIGN', entity_id: idOf(draft), version: -KEPT_VERSIONS, content: {}, saved_by: actor.id });
    await service.update(idOf(draft), 1, { name: 'Second name' }, actor);
    expect((await versionsOf(idOf(draft))).map((one) => one.version)).toEqual([2, 1]);
  });
});

describe('an A/B test', () => {
  const variants = [
    { key: 'A', name: 'Control', weight: 50 },
    { key: 'B', name: 'Short', weight: 50, overrides: [{ component_id: 'bar-0001', values: { heading: 'Pods!' } }] },
  ];
  const tested = { components: [bar({ id: 'bar-0001' })], variants };

  it('gives every visitor one variant, the first changing nothing', async () => {
    const draft = await draftCampaign(tested);
    expect(draft.content.variants).toEqual([
      { key: 'A', name: 'Control', weight: 50, overrides: [] },
      { key: 'B', name: 'Short', weight: 50, overrides: [{ component_id: 'bar-0001', values: { heading: 'Pods!' } }] },
    ]);
  });

  it('keeps a variant that changes nothing yet', async () => {
    const draft = await draftCampaign({ ...tested, variants: [variants[0], { key: 'B', name: 'Short', weight: 50, overrides: [{ component_id: 'bar-0001', values: { heading: '' } }] }] });
    expect(draft.content.variants[1].overrides).toEqual([]);
  });

  it.each([
    ['one variant', [{ key: 'A', name: 'A', weight: 100 }], 'variants'],
    ['another order', [{ key: 'B', name: 'B', weight: 50 }, { key: 'A', name: 'A', weight: 50 }], 'variants[0].key'],
    ['too many', [...'ABCDE'].map((key) => ({ key, name: key, weight: 20 })), 'variants[4].key'],
    ['a weight of nothing', [{ key: 'A', name: 'A', weight: 100 }, { key: 'B', name: 'B', weight: 0 }], 'variants[1].weight'],
    ['a changed control', [{ key: 'A', name: 'A', weight: 50, overrides: [{ component_id: 'bar-0001', values: { heading: 'X' } }] }, { key: 'B', name: 'B', weight: 50 }], 'variants[0].overrides'],
    ['a component that is not there', [{ key: 'A', name: 'A', weight: 50 }, { key: 'B', name: 'B', weight: 50, overrides: [{ component_id: 'gone', values: {} }] }], 'variants[1].overrides[0].component_id'],
  ])('refuses %s', async (_what, list, path) => {
    expect(pathsOf(await refusal(() => draftCampaign({ ...tested, variants: list })))).toContain(path);
  });

  it('is not published until the weights add up', async () => {
    const draft = await draftCampaign({ ...tested, variants: [variants[0], { ...variants[1], weight: 40 }] });
    expect(pathsOf(await refusal(() => service.publish(idOf(draft), 1, true, actor)))).toEqual(['variants']);
  });

  it('a picked winner is what everybody gets, at once', async () => {
    const live = await liveCampaign(tested);
    const won = await service.setWinner(idOf(live), 1, 'B', actor);
    expect(won).toMatchObject({ version: 2, live_version: 2, content: { winner_variant: 'B' }, live: { winner_variant: 'B' } });
    const open = await service.setWinner(idOf(live), 2, null, actor);
    expect(open.live?.winner_variant).toBeNull();
    expect(await refusal(() => service.setWinner(idOf(live), 3, 'D', actor))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('a live copy without that variant keeps running as it is', async () => {
    const live = await liveCampaign({ components: [bar({ id: 'bar-0001' })] });
    const edited = await service.update(idOf(live), 1, { variants }, actor);
    const won = await service.setWinner(idOf(live), edited.version, 'B', actor);
    expect(won).toMatchObject({ live_version: 1, content: { winner_variant: 'B' }, live: { winner_variant: null } });
  });

  it('a draft can have its winner before it ever ran, and loses it with the variant', async () => {
    const draft = await draftCampaign(tested);
    const won = await service.setWinner(idOf(draft), 1, 'B', actor);
    expect(won.live).toBeNull();
    const kept = await service.update(idOf(draft), 2, { name: 'Other name' }, actor);
    expect(kept.content.winner_variant).toBe('B');
    expect((await service.update(idOf(draft), 3, { variants: [] }, actor)).content.winner_variant).toBeNull();
  });
});

describe('the lists', () => {
  it('filter by what the clock makes of a campaign', async () => {
    const active = await liveCampaign({ name: 'Active one' });
    const draft = await draftCampaign({ name: 'Draft one', sites: ['ADS'], components: [bar(), popup()] });
    const scheduled = await service.schedule(idOf(await draftCampaign({ name: 'Scheduled one' })), 1, later(DAY), null, true, actor);
    const paused = await service.pause(idOf(await liveCampaign({ name: 'Paused one' })), 1, actor);
    const expired = await liveCampaign({ name: 'Expired one' });
    await WxCampaignModel.updateOne({ _id: expired._id }, { $set: { live_windows: [{ starts_at: new Date(Date.now() - 2 * DAY), ends_at: new Date(Date.now() - DAY) }] } });
    const ids = async (status: string) => (await service.table({ filters: [{ field: 'status', op: 'eq', value: status }] })).rows.map(idOf);
    expect(await ids('ACTIVE')).toEqual([idOf(active)]);
    expect(await ids('DRAFT')).toEqual([idOf(draft)]);
    expect(await ids('SCHEDULED')).toEqual([idOf(scheduled)]);
    expect(await ids('PAUSED')).toEqual([idOf(paused)]);
    expect(await ids('EXPIRED')).toEqual([idOf(expired)]);
    expect(await ids('ARCHIVED')).toEqual([]);
    expect((await service.table({ filters: [{ field: 'status', op: 'ne', value: 'DRAFT' }] })).total).toBe(4);
    expect((await service.table({ filters: [{ field: 'sites', op: 'eq', value: 'ADS' }] })).rows.map(idOf)).toEqual([idOf(draft)]);
    expect((await service.table({ filters: [{ field: 'component_type', op: 'eq', value: 'PROMO_POPUP' }] })).total).toBe(1);
    expect((await service.table({ search: 'scheduled' })).total).toBe(1);
    expect((await service.table()).total).toBe(5);
  });

  it('the overview counts, and says what is next', async () => {
    await liveCampaign({ name: 'Older one', starts_at: later(-2 * DAY), ends_at: later(2 * DAY) });
    await liveCampaign({ name: 'Newer one', starts_at: later(-DAY), ends_at: later(DAY) });
    await liveCampaign({ name: 'Evergreen one', starts_at: later(-3 * DAY) });
    await service.schedule(idOf(await draftCampaign({ name: 'Later one' })), 1, later(2 * DAY), null, true, actor);
    await service.schedule(idOf(await draftCampaign({ name: 'Sooner one' })), 1, later(DAY), null, true, actor);
    const overview = await campaignOverview();
    expect(overview).toMatchObject({ active: 3, scheduled: 2, draft: 0 });
    expect(overview.running.map((one) => one.name)).toEqual(['Newer one', 'Older one', 'Evergreen one']);
    expect(overview.upcoming.map((one) => one.name)).toEqual(['Sooner one', 'Later one']);
    expect(overview.ending.map((one) => one.name)).toEqual(['Newer one', 'Older one']);
  });

  it('the calendar shows what runs and what is planned', async () => {
    await liveCampaign({ name: 'Running one' });
    await draftCampaign({ name: 'Planned one', starts_at: later(DAY), ends_at: later(2 * DAY) });
    await draftCampaign({ name: 'Undated one' });
    await service.archive(idOf(await draftCampaign({ name: 'Archived one', starts_at: later(DAY) })), 1, actor);
    const entries = await campaignCalendar(new Date(Date.now() - DAY), new Date(Date.now() + 5 * DAY));
    expect(entries.map((one) => [one.name, one.status])).toEqual(expect.arrayContaining([['Running one', 'ACTIVE'], ['Planned one', 'DRAFT']]));
    expect(entries).toHaveLength(2);
    expect(await campaignCalendar(new Date(Date.now() - 9 * DAY), new Date(Date.now() - 8 * DAY))).toEqual([]);
  });

  it('a template is answered the way it would be saved', async () => {
    const [first] = await campaignTemplates();
    const shown = await templateView(first);
    expect(shown.components[0]).toMatchObject({ enabled: true, trigger: 'IMMEDIATE', values: { theme: 'BRAND' } });
  });

  it('the record of who did what is kept, whoever asked for it', async () => {
    const draft = await draftCampaign({ components: [leadForm()], goal: 'LEAD' });
    await service.update(idOf(draft), 1, { name: 'Second name' }, agent);
    await service.publish(idOf(draft), 2, true, actor);
    const page = await logTable('CAMPAIGN', { filters: [{ field: 'entity_id', op: 'eq', value: idOf(draft) }] });
    expect(page.rows.map((row) => [row.action, row.source, row.version])).toEqual([['PUBLISHED', 'PORTAL', 2], ['UPDATED', 'MCP', 2], ['CREATED', 'PORTAL', 1]]);
    const updated = page.rows[1];
    expect(JSON.parse(updated.before_json)).toEqual({ name: 'Pods this week' });
    expect(JSON.parse(updated.after_json)).toEqual({ name: 'Second name' });
    expect(updated).toMatchObject({ entity_name: 'Second name', sites: ['MAIN'], status: 'DRAFT' });
    expect((await logTable('OCCASION')).total).toBe(0);
    await WxLogModel.collection.insertOne({ kind: 'OCCASION', entity_id: 'x', action: 'OLD', actor_id: 'y', source: 'PORTAL', sites: [], created_at: new Date() });
    expect((await logTable('OCCASION')).rows[0]).toMatchObject({ before_json: '{}', after_json: '{}' });
  });
});
