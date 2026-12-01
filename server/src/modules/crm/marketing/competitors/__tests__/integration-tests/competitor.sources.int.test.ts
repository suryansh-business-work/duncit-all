import { WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { SocialAccountModel } from '../../../social/social.model';
import { CompetitorItemModel, CompetitorSnapshotModel, CompetitorSourceModel } from '../../competitor.model';
import { CompetitorScoreModel } from '../../competitor.results.model';
import { competitorService as svc } from '../../competitor.service';
import { LIMITS } from '../../competitor.types';
import { business, competitor, daysBefore, gone, indexesReady, item, readSourceDoc, refusal, reload, snapshot, source, USER } from '../fixtures';

/** The places a competitor or our own business shows up: adding, switching off, taking off and bringing back. */

const JID = '120363@g.us';
const group = (over: Record<string, unknown> = {}) => WaGroupModel.create({ group_jid: JID, name: 'Lucknow Runners', members_count: 240, ...over });
const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: gone(), name: 'Duncit', handle: '@duncit', profile_url: 'https://instagram.com/duncit', followers: 50, ...over });

async function misfits() {
  const pods = await business({ name: 'Pods' });
  const doc = await competitor([pods], { name: 'Misfits' });
  return { podsId: String(pods._id), id: String(doc._id) };
}

beforeAll(indexesReady, 60_000);

describe('adding a place', () => {
  it('reads a link, or a name with its network, for a competitor', async () => {
    const { id } = await misfits();
    expect(await svc.addSource({ competitor_id: id, link: 'https://misfits.in/about', kind: 'WEBSITE', label: ' Main site ' }, USER)).toMatchObject({ owner: 'COMPETITOR', owner_id: id, kind: 'WEBSITE', url: 'https://misfits.in/', label: 'Main site', origin: 'MANUAL', status: 'NEW', is_active: true });
    expect(await svc.addSource({ competitor_id: id, link: '@Misfits', kind: 'INSTAGRAM' }, USER)).toMatchObject({ kind: 'INSTAGRAM', handle: 'misfits', label: '' });
    expect((await reload.competitor(id)).source_count).toBe(2);
    expect((await svc.sources('COMPETITOR', id)).map(({ kind }) => kind)).toEqual(['INSTAGRAM', 'WEBSITE']);
    expect(await CompetitorSourceModel.countDocuments({ created_by: USER, next_sync_at: { $lte: new Date() } })).toBe(2);
  });

  it('is for our own side when it names a business', async () => {
    const { podsId } = await misfits();
    expect(await svc.addSource({ business_id: podsId, link: 'https://duncit.com' }, USER)).toMatchObject({ owner: 'OWN', owner_id: podsId, kind: 'WEBSITE' });
  });

  it('refuses to guess whose it is', async () => {
    const { id, podsId } = await misfits();
    for (const whose of [{}, { competitor_id: id, business_id: podsId }]) {
      expect(await refusal(svc.addSource({ ...whose, link: 'https://misfits.in' }, USER))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('Say whose account this is') });
    }
    expect((await refusal(svc.addSource({ competitor_id: gone(), link: 'https://misfits.in' }, USER))).code).toBe('NOT_FOUND');
    expect((await refusal(svc.addSource({ business_id: gone(), link: 'https://misfits.in' }, USER))).code).toBe('NOT_FOUND');
  });

  it('refuses a link that is missing or cannot be read, and says what would work', async () => {
    const { id } = await misfits();
    expect((await refusal(svc.addSource({ competitor_id: id }, USER))).message).toContain('Paste a link');
    expect((await refusal(svc.addSource({ competitor_id: id, link: 'misfits' }, USER))).message).toContain('not a link Duncit can read');
    expect((await refusal(svc.addSource({ competitor_id: id, link: 'https://misfits.in', kind: 'INSTAGRAM' }, USER))).message).toContain('not a link Duncit can read');
    expect((await refusal(svc.addSource({ competitor_id: id, link: 'https://misfits.in', kind: 'MYSPACE' }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(svc.addSource({ competitor_id: id, link: 'a'.repeat(501) }, USER))).code).toBe('BAD_USER_INPUT');
    expect(await CompetitorSourceModel.countDocuments()).toBe(0);
  });

  it('refuses one that is already on the list, but not for somebody else', async () => {
    const { id, podsId } = await misfits();
    await svc.addSource({ competitor_id: id, link: 'https://x.com/misfits' }, USER);
    expect(await refusal(svc.addSource({ competitor_id: id, link: 'twitter.com/Misfits' }, USER))).toMatchObject({ code: 'CONFLICT', message: 'This account or link is already on the list.' });
    expect(await svc.addSource({ business_id: podsId, link: 'https://x.com/misfits' }, USER)).toMatchObject({ owner: 'OWN' });
  });

  it('refuses the one after the most that may be tracked', async () => {
    const { id } = await misfits();
    await Promise.all(Array.from({ length: LIMITS.sources }, () => source('COMPETITOR', id)));
    expect(await refusal(svc.addSource({ competitor_id: id, link: 'https://misfits.in' }, USER))).toMatchObject({ message: 'Up to 25 accounts and links can be tracked here.' });
  });

  it('says so when it could not be saved', async () => {
    const { id } = await misfits();
    const save = jest.spyOn(CompetitorSourceModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: async () => null } as never);
    expect((await refusal(svc.addSource({ competitor_id: id, link: 'https://misfits.in' }, USER))).message).toBe('The account could not be saved. Try again.');
    save.mockRestore();
  });
});

describe('a WhatsApp group', () => {
  it('is picked from those a linked number is in, for either side', async () => {
    const { id, podsId } = await misfits();
    await group();
    expect(await svc.addSource({ competitor_id: id, whatsapp_group_jid: JID }, USER)).toMatchObject({ kind: 'WHATSAPP_GROUP', handle: JID, url: '', label: 'Lucknow Runners' });
    expect((await reload.competitor(id)).source_count).toBe(1);
    expect(await svc.addSource({ business_id: podsId, whatsapp_group_jid: JID, label: 'Our runners' }, USER)).toMatchObject({ owner: 'OWN', label: 'Our runners' });
  });

  it('is refused when no linked number is in it', async () => {
    const { id } = await misfits();
    expect((await refusal(svc.addSource({ competitor_id: id, whatsapp_group_jid: JID }, USER))).message).toBe('Pick a WhatsApp group one of the linked numbers is in.');
  });

  it('is offered by name, the biggest first', async () => {
    await group();
    await group({ group_jid: '2@g.us', name: 'Runners (big)', members_count: 900 });
    await group({ group_jid: '3@g.us', name: '', members_count: 1 });
    expect(await svc.whatsappGroups()).toEqual([
      { jid: '2@g.us', name: 'Runners (big)', members: 900 },
      { jid: JID, name: 'Lucknow Runners', members: 240 },
      { jid: '3@g.us', name: '3@g.us', members: 1 },
    ]);
    expect((await svc.whatsappGroups(' runners ( ')).map(({ name }) => name)).toEqual(['Runners (big)']);
    expect(await svc.whatsappGroups('RUNNERS')).toHaveLength(2);
  });
});

describe('one of our connected accounts', () => {
  it('is added to a business, named as it is in Social Accounts', async () => {
    const { podsId } = await misfits();
    const ours = await account();
    expect(await svc.addSource({ business_id: podsId, social_account_id: String(ours._id) }, USER)).toMatchObject({ owner: 'OWN', kind: 'INSTAGRAM', handle: 'duncit', url: 'https://instagram.com/duncit', label: 'Duncit' });
    expect(await CompetitorSourceModel.findOne().lean()).toMatchObject({ social_account_id: String(ours._id), key: 'INSTAGRAM:duncit' });
    const unnamed = await account({ platform: 'FACEBOOK', provider: 'FACEBOOK', handle: '', name: '', profile_url: '' });
    expect(await svc.addSource({ business_id: podsId, social_account_id: String(unnamed._id), label: 'Our page' }, USER)).toMatchObject({ kind: 'FACEBOOK', handle: String(unnamed._id), label: 'Our page' });
  });

  it('is read by its channel id on YouTube, which is what its Data API is asked by', async () => {
    const { podsId } = await misfits();
    const ours = await account({ platform: 'YOUTUBE', provider: 'YOUTUBE', external_id: 'UCabcdefghijklmnopqrstuv', handle: '@duncit', name: 'Duncit TV', profile_url: 'https://youtube.com/@duncit' });
    expect(await svc.addSource({ business_id: podsId, social_account_id: String(ours._id) }, USER)).toMatchObject({ kind: 'YOUTUBE', handle: 'UCabcdefghijklmnopqrstuv', url: 'https://youtube.com/@duncit', label: 'Duncit TV' });
  });

  it('is never a competitor’s, and must be there', async () => {
    const { id, podsId } = await misfits();
    const ours = await account();
    expect((await refusal(svc.addSource({ competitor_id: id, social_account_id: String(ours._id) }, USER))).message).toContain('belongs to one of our businesses');
    for (const social_account_id of [gone(), 'not-an-id']) expect((await refusal(svc.addSource({ business_id: podsId, social_account_id }, USER))).message).toBe('Pick one of the accounts connected in Social Accounts.');
    expect(await CompetitorSourceModel.countDocuments()).toBe(0);
  });

  it('is offered by network and name', async () => {
    await account({ platform: 'YOUTUBE', provider: 'YOUTUBE', name: 'TV', followers: 9 });
    const ours = await account();
    expect(await svc.ownAccounts()).toEqual([{ id: String(ours._id), platform: 'INSTAGRAM', name: 'Duncit', handle: '@duncit', followers: 50 }, expect.objectContaining({ platform: 'YOUTUBE', name: 'TV' })]);
  });
});

describe('changing a place', () => {
  it('names it, and switches it off and on again, due at once', async () => {
    const { id } = await misfits();
    const row = await source('COMPETITOR', id, { next_sync_at: daysBefore(-9) });
    expect(await svc.updateSource(String(row._id), { label: `  ${'x'.repeat(100)}` })).toMatchObject({ label: 'x'.repeat(80), is_active: true });
    expect(await svc.updateSource(String(row._id), { is_active: false })).toMatchObject({ is_active: false });
    expect((await reload.source(row._id)).next_sync_at).toEqual(daysBefore(-9));
    await svc.updateSource(String(row._id), { is_active: true, label: null });
    expect(Number((await reload.source(row._id)).next_sync_at)).toBeLessThanOrEqual(Date.now());
    expect(await svc.updateSource(String(row._id), {})).toMatchObject({ label: 'x'.repeat(80), is_active: true });
  });

  it('is refused once it is taken off or gone', async () => {
    const row = await source('COMPETITOR', gone(), { removed_at: new Date() });
    for (const id of [String(row._id), gone(), 'not-an-id']) expect(await refusal(svc.updateSource(id, { label: 'x' }))).toMatchObject({ code: 'NOT_FOUND', message: 'This account or link is no longer here.' });
  });
});

describe('taking a place off', () => {
  it('drops what was read from it, keeps the row, and scores its business again', async () => {
    const { id, podsId } = await misfits();
    const row = await readSourceDoc('COMPETITOR', id, { followers: 100 }, { message: 'Hides likes', profile: { name: 'Misfits' }, facts: { https: true } });
    const kept = await readSourceDoc('COMPETITOR', id, { followers: 5 });
    for (const of of [row, kept]) {
      await item('COMPETITOR', id, { source_id: String(of._id) });
      await snapshot(of._id, 'COMPETITOR', id, '2026-11-30', 1);
    }
    expect(await svc.removeSource(String(row._id))).toBe(true);
    expect(await reload.source(row._id)).toMatchObject({ is_active: false, metrics: {}, profile: {}, facts: {}, status: 'NEW', message: '', last_synced_at: null, removed_at: expect.any(Date) });
    expect((await CompetitorItemModel.find().lean()).map(({ source_id }) => source_id)).toEqual([String(kept._id)]);
    expect(await CompetitorSnapshotModel.countDocuments()).toBe(1);
    expect((await reload.competitor(id)).source_count).toBe(1);
    expect(await CompetitorScoreModel.findOne({ business_id: podsId, owner: 'COMPETITOR' }).lean()).toMatchObject({ metrics: { followers: 5 } });
    expect((await svc.sources('COMPETITOR', id)).map((one) => one.id)).toEqual([String(kept._id)]);
    expect((await refusal(svc.removeSource(String(row._id)))).code).toBe('NOT_FOUND');
  });

  it('scores our own business again when it was ours', async () => {
    const { podsId } = await misfits();
    const row = await readSourceDoc('OWN', podsId, { followers: 100 });
    await svc.removeSource(String(row._id));
    expect(await CompetitorScoreModel.findOne({ business_id: podsId, owner: 'OWN' }).lean()).toMatchObject({ metrics: { followers: null }, overall: null });
  });

  it('can be undone by adding it again, new as before', async () => {
    const { id } = await misfits();
    const added = await svc.addSource({ competitor_id: id, link: 'https://x.com/misfits', label: 'Old' }, USER);
    await svc.removeSource(added.id);
    const back = await svc.addSource({ competitor_id: id, link: 'https://x.com/misfits', label: 'Back' }, gone());
    expect(back).toMatchObject({ id: added.id, is_active: true, label: 'Back', status: 'NEW' });
    expect(await reload.source(added.id)).toMatchObject({ removed_at: null, created_by: USER, origin: 'MANUAL' });
    expect((await reload.competitor(id)).source_count).toBe(1);
  });
});

describe('what was read', () => {
  const texts = async (...args: Parameters<typeof svc.items>) => (await svc.items(...args)).rows.map(({ text, owner_name }) => [text, owner_name]);

  it('is of one competitor, of everyone in a business, or of everybody, the newest first', async () => {
    const { id, podsId } = await misfits();
    const store = await business({ name: 'Store' });
    const other = await competitor([store], { name: 'Shop' });
    const paused = await competitor([store], { name: 'Paused', status: 'PAUSED' });
    await item('COMPETITOR', id, { text: 'theirs', published_at: daysBefore(1) });
    await item('OWN', podsId, { text: 'ours', published_at: daysBefore(2) });
    await item('COMPETITOR', other._id, { text: 'shop', published_at: daysBefore(3) });
    await item('COMPETITOR', paused._id, { text: 'paused', published_at: daysBefore(4) });
    await item('COMPETITOR', 'odd-id', { text: 'orphan', published_at: daysBefore(5) });
    expect(await texts(null, { competitor_id: id })).toEqual([['theirs', 'Misfits']]);
    expect(await texts(null, { business_id: podsId })).toEqual([
      ['theirs', 'Misfits'],
      ['ours', 'Pods'],
    ]);
    expect(await texts(null, { business_id: String(store._id) })).toEqual([['shop', 'Shop']]);
    expect(await texts(null, {})).toEqual([
      ['theirs', 'Misfits'],
      ['ours', 'Pods'],
      ['shop', 'Shop'],
      ['paused', 'Paused'],
      ['orphan', ''],
    ]);
  });

  it('is searched, filtered and sorted', async () => {
    const { id } = await misfits();
    await item('COMPETITOR', id, { text: 'Football', likes: 5, hashtags: ['play'], kind: 'VIDEO' });
    await item('COMPETITOR', id, { text: 'Chess', likes: 50, title: 'Board night' });
    expect(await texts({ search: 'PLAY' }, { competitor_id: id })).toEqual([['Football', 'Misfits']]);
    expect(await texts({ search: 'board' }, { competitor_id: id })).toEqual([['Chess', 'Misfits']]);
    expect(await texts({ filters: [{ field: 'kind', op: 'eq', value: 'VIDEO' }] }, { competitor_id: id })).toEqual([['Football', 'Misfits']]);
    expect((await texts({ sort_by: 'likes', sort_dir: 'desc' }, { competitor_id: id })).map(([text]) => text)).toEqual(['Chess', 'Football']);
    expect(await texts({ filters: [{ field: 'owner_id', op: 'eq', value: gone() }], page_size: 1 }, { competitor_id: id })).toHaveLength(1);
  });
});
