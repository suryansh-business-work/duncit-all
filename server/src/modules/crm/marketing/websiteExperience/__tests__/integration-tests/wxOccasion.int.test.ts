import { OccasionThemeModel } from '../../../occasions/occasion.model';
import { occasionService } from '../../../occasions/occasion.service';
import { websiteOccasionService as service } from '../../occasions/wxOccasion.service';
import { WxOccasionModel } from '../../occasions/wxOccasion.model';
import { OCCASION_TEMPLATES } from '../../occasions/wxOccasion.templates';
import { occasionCalendar, occasionOverview, occasionView, templateView } from '../../occasions/wxOccasion.view';
import { WxCampaignModel } from '../../campaigns/wxCampaign.model';
import { logTable } from '../../shared/wx.log';
import { versionsOf } from '../../shared/wx.records';
import { DAY, HOUR, actor, agent, draftOccasion, forgetAll, gone, indexesReady, later, liveOccasion, pathsOf, refusal, strip } from '../fixtures';

/** A website occasion through its year. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);

const idOf = (record: { _id: unknown }) => String(record._id);

describe('a draft', () => {
  it('starts blank, or from a template that its own components replace', async () => {
    const blank = await service.create({ name: 'Something' }, null, null, actor);
    expect(occasionView(blank)).toMatchObject({ status: 'DRAFT', occasion_type: 'CUSTOM', recurrence: 'NONE', enabled: true, current_window: null, windows: [], priority: 50 });
    const diwali = await service.create({ name: 'Diwali' }, 'diwali', null, actor);
    expect(diwali.content.occasion_type).toBe('DIWALI');
    expect(diwali.content.components.map((one) => [one.type, one.enabled])).toContainEqual(['CONFETTI', false]);
    expect((await service.create({ name: 'Diwali', components: [strip()] }, 'diwali', null, actor)).content.components).toHaveLength(1);
  });

  it('needs a name and a template that exists, and is made once for a retry key', async () => {
    expect(pathsOf(await refusal(() => service.create({ name: ' ' }, 'nope', null, actor)))).toEqual(['template', 'name']);
    expect(pathsOf(await refusal(() => service.create({}, null, null, actor)))).toEqual(['name']);
    const one = await service.create({ name: 'Eid' }, null, ' retry-9 ', actor);
    expect(idOf(await service.create({ name: 'Eid' }, null, 'retry-9', actor))).toBe(idOf(one));
  });

  it.each([
    [{ name: 'ab' }, ['name']],
    [{ description: 'x'.repeat(501) }, ['description']],
    [{ occasion_type: 'NOPE' }, ['occasion_type']],
    [{ timezone: 'Mars/Base' }, ['timezone']],
    [{ pages: ['/nowhere'] }, ['pages[0]']],
    [{ priority: 1.5 }, ['priority']],
    [{ windows: [{ starts_at: 'soon', ends_at: 'later' }] }, ['windows[0].starts_at', 'windows[0].ends_at']],
    [{ windows: Array.from({ length: 16 }, (_one, year) => ({ starts_at: later(year * 365 * DAY), ends_at: later(year * 365 * DAY + DAY) })) }, ['windows']],
  ])('refuses %j', async (over, paths) => {
    expect(pathsOf(await refusal(() => draftOccasion(over)))).toEqual(paths);
  });

  it('changes only what is sent', async () => {
    const draft = await draftOccasion({ description: 'First', pages: ['/about'] });
    const saved = await service.update(idOf(draft), 1, { name: 'Diwali again', exclude_pages: ['/help'], recurrence: 'CUSTOM', windows: [{ starts_at: later(DAY), ends_at: later(2 * DAY) }], priority: 70 }, actor);
    expect(saved.content).toMatchObject({ name: 'Diwali again', description: 'First', pages: ['/about'], exclude_pages: ['/help'], priority: 70 });
    const kept = await service.update(idOf(draft), 2, { name: null, description: null, occasion_type: 'HOLI' }, actor);
    expect(kept.content).toMatchObject({ name: 'Diwali again', occasion_type: 'HOLI' });
    expect(kept.content.windows).toHaveLength(1);
    expect(await refusal(() => service.update(idOf(draft), 1, { name: 'Late one' }, actor))).toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('one component is turned off by itself', async () => {
    const draft = await draftOccasion({ components: [strip({ id: 'strip-01' }), { type: 'CONFETTI', id: 'confetti-01', values: {} }] });
    const saved = await service.update(idOf(draft), 1, { components: draft.content.components.map((one) => ({ ...one, enabled: one.type !== 'CONFETTI' })) }, actor);
    expect(saved.content.components.map((one) => [one.id, one.enabled])).toEqual([['strip-01', true], ['confetti-01', false]]);
  });

  it('is deleted only as a draft', async () => {
    const draft = await draftOccasion();
    expect(await service.deleteDraft(idOf(draft), actor)).toBe(true);
    expect(await refusal(() => service.deleteDraft(idOf(draft), actor))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(async () => service.deleteDraft(idOf(await liveOccasion()), actor))).toMatchObject({ code: 'CONFLICT' });
  });
});

describe('publishing', () => {
  it('shows in its dates and takes itself off', async () => {
    const live = await liveOccasion();
    expect(occasionView(live)).toMatchObject({ status: 'ACTIVE', live_version: 1 });
    expect(occasionView(live, new Date(Date.now() + 4 * DAY)).status).toBe('EXPIRED');
    expect(occasionView(live, new Date(Date.now() - 2 * HOUR)).status).toBe('SCHEDULED');
  });

  it.each([
    [{ starts_at: null }, 'starts_at'],
    [{ ends_at: null }, 'ends_at'],
    [{ ends_at: later(-2 * HOUR) }, 'ends_at'],
    [{ ends_at: later(90 * DAY) }, 'ends_at'],
    [{ recurrence: 'ANNUAL' as const }, 'recurrence'],
    [{ recurrence: 'CUSTOM' as const }, 'windows'],
    [{ recurrence: 'CUSTOM' as const, windows: [{ starts_at: later(2 * DAY), ends_at: later(DAY) }] }, 'windows[0]'],
    [{ recurrence: 'CUSTOM' as const, windows: [{ starts_at: later(DAY), ends_at: later(3 * DAY) }, { starts_at: later(2 * DAY), ends_at: later(4 * DAY) }] }, 'windows[1]'],
    [{ starts_at: later(-3 * DAY), ends_at: later(-2 * DAY) }, 'ends_at'],
    [{ components: [strip({ enabled: false })] }, 'components'],
    [{ sites: [] }, 'sites'],
  ])('refuses %j until it is finished', async (over, path) => {
    const draft = await draftOccasion(over);
    expect(pathsOf(await refusal(() => service.publish(idOf(draft), 1, true, actor)))).toContain(path);
  });

  it('a festival whose date moves is given its dates year by year', async () => {
    const windows = [{ starts_at: later(-HOUR), ends_at: later(DAY) }, { starts_at: later(354 * DAY), ends_at: later(356 * DAY) }];
    const live = await liveOccasion({ recurrence: 'CUSTOM', windows });
    expect(live.live_windows).toHaveLength(2);
    expect(occasionView(live, new Date(Date.now() + 10 * DAY)).status).toBe('SCHEDULED');
    expect(occasionView(live, new Date(Date.now() + 355 * DAY)).status).toBe('ACTIVE');
    expect(await refusal(() => service.schedule(idOf(live), 1, later(DAY), later(2 * DAY), true, actor))).toMatchObject({ message: expect.stringContaining('list of dates') });
  });

  it('a fixed one comes back by itself', async () => {
    const live = await liveOccasion({ occasion_type: 'CHRISTMAS', recurrence: 'ANNUAL' });
    expect(live.live_windows).toHaveLength(16);
    expect(occasionView(live).current_window?.starts_at).toBe(live.live_windows[0].starts_at.toISOString());
    expect(occasionView(live, new Date(Date.now() + 20 * DAY))).toMatchObject({ status: 'SCHEDULED', current_window: { starts_at: live.live_windows[1].starts_at.toISOString() } });
  });

  it('is scheduled and asks about a place somebody else has', async () => {
    const draft = await draftOccasion({ name: 'Second one' });
    await liveOccasion({ name: 'First one' });
    expect(await refusal(() => service.publish(idOf(draft), 1, false, actor))).toMatchObject({ code: 'CONFLICTS' });
    const scheduled = await service.schedule(idOf(draft), 1, later(5 * DAY), later(6 * DAY), false, actor);
    expect(occasionView(scheduled)).toMatchObject({ status: 'SCHEDULED', version: 2, live_version: 2 });
  });

  it('says everything beforehand', async () => {
    const draft = await draftOccasion();
    expect(await service.validate(idOf(draft), null)).toEqual({ ok: true, issues: [], conflicts: [] });
    const broken = await service.validate(null, null);
    expect(broken.ok).toBe(false);
    expect(broken.issues.map((one) => one.path)).toEqual(expect.arrayContaining(['name', 'sites', 'components', 'starts_at']));
    await liveOccasion({ name: 'Other one' });
    expect((await service.validate(idOf(draft), { name: 'Renamed one' })).conflicts).toHaveLength(1);
  });
});

describe('moving on', () => {
  it('is switched off and on again with its dates', async () => {
    const live = await liveOccasion();
    const off = await service.setEnabled(idOf(live), 1, false, actor);
    expect(occasionView(off)).toMatchObject({ status: 'PAUSED', enabled: false });
    expect(off.live_windows).toHaveLength(1);
    expect(occasionView(await service.setEnabled(idOf(live), 1, true, agent)).status).toBe('ACTIVE');
    expect((await logTable('OCCASION')).rows.slice(0, 2).map((row) => [row.action, row.source])).toEqual([['ENABLED', 'MCP'], ['DISABLED', 'PORTAL']]);
  });

  it('pauses, resumes, and is archived for good', async () => {
    const live = await liveOccasion();
    expect(occasionView(await service.pause(idOf(live), 1, actor)).status).toBe('PAUSED');
    expect(occasionView(await service.resume(idOf(live), 1, actor)).status).toBe('ACTIVE');
    expect(occasionView(await service.archive(idOf(live), 1, actor)).status).toBe('ARCHIVED');
    expect(await refusal(() => service.setEnabled(idOf(live), 1, false, actor))).toMatchObject({ code: 'CONFLICT' });
  });

  it('is copied without its dates', async () => {
    const live = await liveOccasion({ components: [strip({ id: 'strip-01' })] });
    const copy = await service.duplicate(idOf(live), null, actor);
    expect(copy.content).toMatchObject({ name: 'Diwali 2027 (copy)', starts_at: null, ends_at: null, windows: [] });
    expect(copy.content.components[0].id).not.toBe('strip-01');
    expect((await service.duplicate(idOf(live), ' Named ', actor)).name).toBe('Named');
  });

  it('comes back as an earlier version, live at once while it runs', async () => {
    const live = await liveOccasion();
    await service.update(idOf(live), 1, { name: 'Changed one' }, actor);
    const back = await service.rollback(idOf(live), 2, 1, actor);
    expect(back).toMatchObject({ version: 3, live_version: 3, name: 'Diwali 2027' });
    expect(await versionsOf(idOf(live))).toHaveLength(3);
    expect(await refusal(() => service.rollback(idOf(live), 3, 42, actor))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(() => service.get(gone()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('the lists', () => {
  it('filter by status, type and website', async () => {
    const active = await liveOccasion({ name: 'Active one' });
    const off = await service.setEnabled(idOf(await liveOccasion({ name: 'Off one', sites: ['ADS'] })), 1, false, actor);
    await draftOccasion({ name: 'Draft one', occasion_type: 'HOLI' });
    const ids = async (field: string, value: string) => (await service.table({ filters: [{ field, op: 'eq', value }] })).rows.map(idOf);
    expect(await ids('status', 'ACTIVE')).toEqual([idOf(active)]);
    expect(await ids('status', 'PAUSED')).toEqual([idOf(off)]);
    expect(await ids('occasion_type', 'HOLI')).toHaveLength(1);
    expect(await ids('sites', 'ADS')).toEqual([idOf(off)]);
    expect((await service.table()).total).toBe(3);
  });

  it('the overview counts, and says what is next', async () => {
    await liveOccasion({ name: 'Running one' });
    await liveOccasion({ name: 'Later one', starts_at: later(20 * DAY), ends_at: later(21 * DAY) });
    await liveOccasion({ name: 'Sooner one', starts_at: later(10 * DAY), ends_at: later(11 * DAY) });
    await draftOccasion();
    const overview = await occasionOverview();
    expect(overview).toMatchObject({ active: 1, scheduled: 2, draft: 1, eligible_visits_30d: 0, impressions_30d: 0, interactions_30d: 0 });
    expect(overview.running.map((one) => one.name)).toEqual(['Running one']);
    expect(overview.upcoming.map((one) => one.name)).toEqual(['Sooner one', 'Later one']);
  });

  it('the calendar shows every showing, repeats included', async () => {
    await liveOccasion({ name: 'Yearly one', occasion_type: 'CHRISTMAS', recurrence: 'ANNUAL' });
    await draftOccasion({ name: 'Planned one', starts_at: later(5 * DAY), ends_at: later(6 * DAY) });
    await service.archive(idOf(await draftOccasion({ name: 'Archived one' })), 1, actor);
    const entries = await occasionCalendar(new Date(Date.now() - DAY), new Date(Date.now() + 380 * DAY));
    expect(entries.map((one) => one.name)).toEqual(['Yearly one', 'Planned one', 'Yearly one']);
    expect(entries.map((one) => one.status)).toEqual(['ACTIVE', 'DRAFT', 'ACTIVE']);
  });

  it('a template is answered the way it would be saved', async () => {
    const shown = await templateView(OCCASION_TEMPLATES[0]);
    expect(shown.components.find((one) => one.type === 'CONFETTI')).toMatchObject({ enabled: false, values: { intensity: 'LOW' } });
  });
});

describe('App Occasions and website campaigns', () => {
  it('are never touched by a website occasion', async () => {
    await occasionService.seedBuiltins();
    const before = await OccasionThemeModel.find({}).lean();
    const live = await liveOccasion();
    await service.archive(idOf(live), 1, actor);
    expect(await OccasionThemeModel.find({}).lean()).toEqual(before);
    expect((await occasionService.live()).theme).toBeNull();
    expect(await WxCampaignModel.countDocuments({})).toBe(0);
    expect(await WxOccasionModel.countDocuments({ _id: { $in: before.map((one) => one._id) } })).toBe(0);
  });
});
