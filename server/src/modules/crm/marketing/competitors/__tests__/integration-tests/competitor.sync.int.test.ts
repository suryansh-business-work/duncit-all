jest.mock('../../readers', () => ({ readSource: jest.fn() }));

import { CompetitorItemModel, CompetitorModel, CompetitorSnapshotModel, CompetitorSourceModel } from '../../competitor.model';
import { addSourceIfNew, attachFoundLinks, readableSource, syncSource, syncSubject } from '../../competitor.sync';
import { noRead, readOf, type SourceRead } from '../../competitor.types';
import { parseLink, type ParsedLink } from '../../competitor.links';
import { readSource } from '../../readers';
import { postItem } from '../../readers/reader.posts';
import { business, competitor, DAY, daysBefore, inRun, indexesReady, NOW, recordedRuns, reload, settingsWith, source, subjectOf } from '../fixtures';

/** Reading what is due and keeping it: the latest figures, a row a day, what was posted, and what a failure leaves alone. */

const readMock = readSource as jest.Mock;
const good = (over: Parameters<typeof readOf>[1] = {}): SourceRead => readOf('OFFICIAL_API', { metrics: { followers: 1000 }, profile: { name: 'Misfits' }, ...over });
const post = (external_id: string, over: Record<string, unknown> = {}) => postItem({ external_id, kind: 'POST', text: 'Hi', likes: 1, ...over });
const link = (raw: string) => parseLink(raw) as ParsedLink;
const links = (count: number, prefix = 'misfits') => Array.from({ length: count }, (_unused, index) => `https://x.com/${prefix}${index}`);
const settings = settingsWith({ posts_per_source: 9, pages_per_site: 4, messages_per_group: 50, retention_days: 730, sync_every_hours: 12 });

async function misfits() {
  const pods = await business();
  const doc = await competitor([pods], { name: 'Misfits', city: 'Lucknow' });
  return { pods, doc, subject: subjectOf('COMPETITOR', doc, 'Lucknow') };
}

beforeAll(indexesReady, 60_000);
beforeEach(() => readMock.mockReset().mockResolvedValue(good()));

describe('reading one source', () => {
  it('asks its reader for as much as Settings say, and by the subject’s name and city', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { handle: 'misfits', label: 'Main', social_account_id: 'acc' });
    await syncSource(row, subject, settings, NOW);
    expect(readMock).toHaveBeenCalledWith(readableSource(row, subject), { posts: 9, pages: 4, messages: 50, now: NOW });
    expect(readableSource(row, subject)).toEqual({ id: String(row._id), kind: 'INSTAGRAM', url: row.url, handle: 'misfits', social_account_id: 'acc', subject: 'Misfits', city: 'Lucknow' });
  });

  it('keeps its figures, its profile, its checks, and when it is read again', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { fails: 3, status: 'FAILED', message: 'old' });
    readMock.mockResolvedValue(good({ message: 'Hides its likes.', facts: { https: true } }));
    const outcome = await syncSource(row, subject, settings, NOW);
    expect(outcome).toEqual({ status: 'PARTIAL', message: 'Hides its likes.', new_items: 0, links: [] });
    expect(await reload.source(row._id)).toMatchObject({
      status: 'PARTIAL',
      message: 'Hides its likes.',
      read_by: 'OFFICIAL_API',
      fails: 0,
      profile: { name: 'Misfits' },
      metrics: { followers: 1000, rating: null },
      facts: { https: true },
      last_synced_at: NOW,
      next_sync_at: new Date(NOW.getTime() + 12 * 3_600_000),
    });
  });

  it('keeps one row a day, the last read of it', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id);
    await syncSource(row, subject, settings, NOW);
    readMock.mockResolvedValue(good({ metrics: { followers: 1010 } }));
    await syncSource(row, subject, settings, new Date(NOW.getTime() + 3_600_000));
    await syncSource(row, subject, settings, new Date(NOW.getTime() + DAY));
    const rows = await CompetitorSnapshotModel.find().sort({ day: 1 }).lean();
    expect(rows.map(({ day, followers, owner, owner_id }) => [day, followers, owner, owner_id])).toEqual([
      ['2026-12-01', 1010, 'COMPETITOR', String(doc._id)],
      ['2026-12-02', 1010, 'COMPETITOR', String(doc._id)],
    ]);
  });

  it('draws a group by its members, and a place that has neither as unknown', async () => {
    const { subject, doc } = await misfits();
    const group = await source('COMPETITOR', doc._id);
    readMock.mockResolvedValueOnce(readOf('WHATSAPP', { metrics: { members: 240 } }));
    await syncSource(group, subject, settings, NOW);
    const site = await source('COMPETITOR', doc._id);
    readMock.mockResolvedValueOnce(readOf('PUBLIC_PAGE', { metrics: { pages: 8 } }));
    await syncSource(site, subject, settings, NOW);
    expect(await CompetitorSnapshotModel.findOne({ source_id: String(group._id) }).lean()).toMatchObject({ followers: 240 });
    expect(await CompetitorSnapshotModel.findOne({ source_id: String(site._id) }).lean()).toMatchObject({ followers: null });
  });

  it('counts what is new, and only refreshes what it already had', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { kind: 'X' });
    readMock.mockResolvedValue(good({ items: [post('1'), post('2')], links: ['https://misfits.in'] }));
    expect(await syncSource(row, subject, settings, NOW)).toMatchObject({ status: 'OK', new_items: 2, links: ['https://misfits.in'] });
    const later = new Date(NOW.getTime() + DAY);
    readMock.mockResolvedValue(good({ items: [post('2', { likes: 9 }), post('3')] }));
    expect(await syncSource(row, subject, settings, later)).toMatchObject({ new_items: 1 });
    const items = await CompetitorItemModel.find().sort({ external_id: 1 }).lean();
    expect(items.map(({ external_id, likes, first_seen_at, last_seen_at }) => [external_id, likes, first_seen_at, last_seen_at])).toEqual([
      ['1', 1, NOW, NOW],
      ['2', 9, NOW, later],
      ['3', 1, later, later],
    ]);
    expect(items[1]).toMatchObject({ owner: 'COMPETITOR', owner_id: String(doc._id), source_kind: 'X', purge_at: new Date(later.getTime() + 730 * DAY) });
  });

  it('keeps the last figures when it fails, and waits longer each time', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { metrics: { followers: 900 }, profile: { name: 'Kept' }, last_synced_at: daysBefore(1) });
    readMock.mockResolvedValue(noRead('FAILED', 'OFFICIAL_API', 'Rate limited.'));
    expect(await syncSource(row, subject, settings, NOW)).toEqual({ status: 'FAILED', message: 'Rate limited.', new_items: 0, links: [] });
    const first = await reload.source(row._id);
    expect(first).toMatchObject({ status: 'FAILED', message: 'Rate limited.', fails: 1, metrics: { followers: 900 }, profile: { name: 'Kept' }, last_synced_at: daysBefore(1), next_sync_at: new Date(NOW.getTime() + DAY) });
    await syncSource(first, subject, settings, NOW);
    expect(await reload.source(row._id)).toMatchObject({ fails: 2, next_sync_at: new Date(NOW.getTime() + 2 * DAY) });
    expect(await CompetitorSnapshotModel.countDocuments()).toBe(0);
  });

  it('is not a failure when nobody may read it, and is asked again at the usual pace', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { fails: 2 });
    readMock.mockResolvedValue(noRead('UNREADABLE', 'OFFICIAL_API', 'A personal account.'));
    expect(await syncSource(row, subject, settings, NOW)).toMatchObject({ status: 'UNREADABLE' });
    expect(await reload.source(row._id)).toMatchObject({ status: 'UNREADABLE', fails: 0, last_synced_at: null, next_sync_at: new Date(NOW.getTime() + 12 * 3_600_000) });
  });
});

describe('adding a source', () => {
  it('happens once for the same place of the same owner', async () => {
    const { doc, subject } = await misfits();
    const other = subjectOf('COMPETITOR', await competitor([], { name: 'Other' }));
    expect(await addSourceIfNew(subject, link('https://instagram.com/Misfits'), { origin: 'FOUND' })).toBe(true);
    expect(await addSourceIfNew(subject, link('https://www.instagram.com/misfits/?igsh=1'), { origin: 'MANUAL' })).toBe(false);
    expect(await addSourceIfNew(other, link('https://instagram.com/misfits'), { origin: 'MANUAL', label: 'Theirs', created_by: 'u1' })).toBe(true);
    const rows = await CompetitorSourceModel.find().sort({ _id: 1 }).lean();
    expect(rows.map(({ owner_id, origin, label, created_by, key }) => [owner_id, origin, label, created_by, key])).toEqual([
      [String(doc._id), 'FOUND', '', '', 'INSTAGRAM:misfits'],
      [other.id, 'MANUAL', 'Theirs', 'u1', 'INSTAGRAM:misfits'],
    ]);
  });

  it('that fails for another reason says so', async () => {
    const { subject } = await misfits();
    const broken = { ...link('https://instagram.com/misfits'), kind: 'MYSPACE' } as unknown as ParsedLink;
    await expect(addSourceIfNew(subject, broken, { origin: 'FOUND' })).rejects.toThrow('validation failed');
  });

  it('follows the accounts a competitor names, and no page that is only mentioned', async () => {
    const { subject } = await misfits();
    expect(await attachFoundLinks(subject, ['https://misfits.in/', 'https://x.com/misfits', 'https://news.in/a-story', 'not an address', 'https://x.com/MISFITS'])).toBe(2);
    const rows = await CompetitorSourceModel.find().sort({ kind: 1 }).lean();
    expect(rows.map(({ kind, origin }) => [kind, origin])).toEqual([
      ['WEBSITE', 'FOUND'],
      ['X', 'FOUND'],
    ]);
  });

  it('stops at the most one competitor may have', async () => {
    const { subject, doc } = await misfits();
    await Promise.all(Array.from({ length: 23 }, () => source('COMPETITOR', doc._id)));
    await source('COMPETITOR', doc._id, { removed_at: NOW });
    expect(await attachFoundLinks(subject, links(5))).toBe(2);
    expect(await attachFoundLinks(subject, links(5, 'more'))).toBe(0);
  });

  it('gives the free places to what is new, not to what it already has or a person took off', async () => {
    const { subject, doc } = await misfits();
    const named = links(12);
    expect(await attachFoundLinks(subject, named.slice(0, 10))).toBe(10);
    await source('COMPETITOR', doc._id, { kind: 'X', handle: 'taken', key: 'X:taken', removed_at: NOW, is_active: false });
    await Promise.all(Array.from({ length: 13 }, () => source('COMPETITOR', doc._id)));
    expect(await attachFoundLinks(subject, ['https://x.com/taken', ...named])).toBe(2);
    expect(await attachFoundLinks(subject, links(1, 'late'))).toBe(0);
    expect(await CompetitorSourceModel.countDocuments({ owner_id: String(doc._id), removed_at: null })).toBe(25);
  });

  it('gives each account one place, however often a site names it', async () => {
    const { subject } = await misfits();
    expect(await attachFoundLinks(subject, links(23))).toBe(23);
    expect(await attachFoundLinks(subject, ['https://x.com/one', 'https://twitter.com/One', 'https://x.com/two'])).toBe(2);
  });

  it('never brings back one a person took off', async () => {
    const { subject, doc } = await misfits();
    const row = await source('COMPETITOR', doc._id, { kind: 'X', handle: 'misfits', key: 'X:misfits', removed_at: NOW, is_active: false });
    expect(await attachFoundLinks(subject, ['https://x.com/misfits'])).toBe(0);
    expect(await reload.source(row._id)).toMatchObject({ removed_at: NOW, is_active: false });
  });
});

describe('reading a subject', () => {
  it('reads each of its sources as a step, and a failed read is a failed step that stops nothing', async () => {
    const { subject, doc } = await misfits();
    const dead = await source('COMPETITOR', doc._id, { kind: 'INSTAGRAM', handle: 'dead' });
    const site = await source('COMPETITOR', doc._id, { kind: 'WEBSITE', handle: '', label: '', url: 'https://misfits.in/', key: 'WEBSITE:misfits.in' });
    const named = await source('COMPETITOR', doc._id, { kind: 'X', label: 'Their X' });
    readMock.mockImplementation(async ({ id }: { id: string }) => (id === String(dead._id) ? noRead('FAILED', 'OFFICIAL_API', 'It is gone.') : good({ items: [post('1')], profile: { picture_url: 'https://cdn/logo.png' } })));
    const outcome = await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW));
    expect(outcome).toEqual({ read: 3, good: 2, failed: 1, new_items: 2, attached: 0 });
    const [run] = await recordedRuns();
    expect(run?.status).toBe('PARTIAL');
    expect(run?.steps.map(({ key, label, status, tool, output_summary, error }) => [key, label, status, tool, output_summary, error])).toEqual([
      [`source-${String(dead._id)}`, 'Misfits: dead', 'FAILED', 'competitor.instagram', '', 'It is gone.'],
      [`source-${String(site._id)}`, 'Misfits: https://misfits.in/', 'OK', 'competitor.website', 'OK · 1 new', ''],
      [`source-${String(named._id)}`, 'Misfits: Their X', 'OK', 'competitor.x', 'OK · 1 new', ''],
    ]);
    expect(await reload.competitor(doc._id)).toMatchObject({ last_synced_at: NOW, source_count: 3, failing_sources: 1, logo_url: 'https://cdn/logo.png' });
  });

  it.each([
    ['failed', noRead('FAILED', 'OFFICIAL_API', 'Down.')],
    ['was refused', noRead('UNREADABLE', 'OFFICIAL_API', 'Personal account.')],
  ])('is not read when every read %s: it keeps when it last was', async (_why, answer) => {
    const { subject, doc } = await misfits();
    readMock.mockResolvedValue(answer);
    await source('COMPETITOR', doc._id);
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW))).toMatchObject({ read: 1, good: 0 });
    expect(await reload.competitor(doc._id)).toMatchObject({ last_synced_at: null, source_count: 1 });
    await CompetitorModel.updateOne({ _id: doc._id }, { $set: { last_synced_at: daysBefore(3) } });
    await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW));
    expect((await reload.competitor(doc._id)).last_synced_at).toEqual(daysBefore(3));
  });

  it('is not read when there was nothing to read, ours or theirs', async () => {
    const { subject, doc, pods } = await misfits();
    await inRun((run) => syncSubject(run, subject, 'DUE', settings, NOW));
    await inRun((run) => syncSubject(run, subjectOf('OWN', pods), 'DUE', settings, NOW));
    expect((await reload.competitor(doc._id)).last_synced_at).toBeNull();
    expect((await reload.business(pods._id)).last_synced_at).toBeNull();
  });

  it('is read when part of one place was', async () => {
    const { subject, doc } = await misfits();
    await source('COMPETITOR', doc._id);
    readMock.mockResolvedValue(good({ message: 'Only what Google shows.' }));
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW))).toMatchObject({ good: 1, failed: 0 });
    expect((await reload.competitor(doc._id)).last_synced_at).toEqual(NOW);
  });

  it('reads only what is due, switched on and still on the list', async () => {
    const { subject, doc } = await misfits();
    const due = await source('COMPETITOR', doc._id, { next_sync_at: NOW });
    await source('COMPETITOR', doc._id, { next_sync_at: new Date(NOW.getTime() + 1) });
    await source('COMPETITOR', doc._id, { is_active: false });
    await source('COMPETITOR', doc._id, { is_active: false, removed_at: NOW });
    expect(await inRun((run) => syncSubject(run, subject, 'DUE', settings, NOW))).toMatchObject({ read: 1 });
    expect(readMock.mock.calls.map(([asked]) => asked.id)).toEqual([String(due._id)]);
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW))).toMatchObject({ read: 2 });
    expect(await reload.competitor(doc._id)).toMatchObject({ source_count: 3, logo_url: '' });
  });

  it('leaves WhatsApp groups alone when that is off', async () => {
    const { subject, doc } = await misfits();
    await source('COMPETITOR', doc._id, { kind: 'WHATSAPP_GROUP', key: 'WHATSAPP_GROUP:1@g.us' });
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settingsWith({ read_whatsapp: false }), NOW))).toMatchObject({ read: 0 });
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settingsWith({ read_whatsapp: true }), NOW))).toMatchObject({ read: 1 });
  });

  it('adds the accounts its own pages name, unless that is off', async () => {
    const { subject, doc } = await misfits();
    await source('COMPETITOR', doc._id);
    readMock.mockResolvedValue(good({ links: ['https://x.com/misfits'] }));
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settingsWith({ auto_attach_links: false }), NOW))).toMatchObject({ attached: 0 });
    expect(await inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW))).toMatchObject({ attached: 1 });
    expect(await reload.competitor(doc._id)).toMatchObject({ source_count: 2 });
  });

  it('never adds accounts to our own side, whose accounts a person picks', async () => {
    const pods = await business({ name: 'Pods' });
    await source('OWN', pods._id);
    readMock.mockResolvedValue(good({ links: ['https://x.com/duncit'] }));
    expect(await inRun((run) => syncSubject(run, subjectOf('OWN', pods), 'ALL', settings, NOW))).toMatchObject({ read: 1, attached: 0 });
    expect(await CompetitorSourceModel.countDocuments()).toBe(1);
    expect(await reload.business(pods._id)).toMatchObject({ last_synced_at: NOW });
  });

  it('stops between two reads when the run is cancelled', async () => {
    const { subject, doc } = await misfits();
    await source('COMPETITOR', doc._id);
    await source('COMPETITOR', doc._id);
    const outcome = await inRun((run) => syncSubject({ ...run, cancelled: async () => readMock.mock.calls.length > 0 }, subject, 'ALL', settings, NOW));
    expect(outcome.read).toBe(1);
  });

  it('is stopped by a failure that is not a read’s', async () => {
    const { subject, doc } = await misfits();
    await source('COMPETITOR', doc._id);
    readMock.mockRejectedValue(new Error('the database is down'));
    await expect(inRun((run) => syncSubject(run, subject, 'ALL', settings, NOW))).rejects.toThrow('the database is down');
    expect((await recordedRuns())[0]).toMatchObject({ status: 'FAILED', error: 'the database is down' });
  });
});
