import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { suggestionKey } from '../../competitor.analysis';
import { CompetitorModel, CompetitorSourceModel } from '../../competitor.model';
import { CompetitorCandidateModel, CompetitorSearchModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { candidateService, suggestionService } from '../../competitor.suggestions';
import { LIMITS } from '../../competitor.types';
import { business, competitor, gone, indexesReady, refusal, reload, source, USER } from '../fixtures';

/** The action items and the competitors found online: what a person decides on, and what each decision refuses. */

let keys = 0;
const suggestion = (business_id: string, over: Record<string, unknown> = {}) => {
  keys += 1;
  return CompetitorSuggestionModel.create({ business_id, title: `Idea number ${keys}`, key: `key${keys}`, ...over });
};
const candidate = (business_id: string, over: Record<string, unknown> = {}) => {
  keys += 1;
  return CompetitorCandidateModel.create({ business_id, name: `Company ${keys}`, key: `company${keys}`, ...over });
};

async function asha(): Promise<string> {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: { email: 'asha@duncit.com' }, profile: { first_name: 'Asha', last_name: 'Rao' }, metadata: { deleted_at: null } } as never);
  return String(_id);
}
const idOf = (doc: { _id: unknown }): string => String(doc._id);

beforeAll(indexesReady, 60_000);

describe('a suggestion written by hand', () => {
  it('is kept with its business and the competitors it names', async () => {
    const pods = await business({ name: 'Pods' });
    const misfits = await competitor([pods], { name: 'Misfits' });
    const saved = await suggestionService.create({ business_id: idOf(pods), title: ' Post reels ', detail: 'Three a week', area: 'CONTENT', impact: 'HIGH', effort: null, competitor_ids: [idOf(misfits), gone(), 'not-an-id'] }, USER);
    expect(saved).toMatchObject({ business_name: 'Pods', title: 'Post reels', area: 'CONTENT', impact: 'HIGH', effort: 'MEDIUM', status: 'NEW', origin: 'MANUAL', competitor_names: ['Misfits'], assignee_id: null, assignee_name: '', times_suggested: 1 });
    expect(await CompetitorSuggestionModel.findOne().lean()).toMatchObject({ created_by: USER, updated_by: USER, impact_rank: 3, key: suggestionKey('Post reels') });
  });

  it('is refused without its business, a title, or with words that do not fit', async () => {
    const pods = idOf(await business());
    for (const input of [{ title: 'Post reels' }, { business_id: pods }, { business_id: pods, title: 'ab' }, { business_id: pods, title: 'x'.repeat(161) }, { business_id: pods, title: 'Post reels', area: 'MAGIC' }, { business_id: pods, title: 'Post reels', detail: 'x'.repeat(2001) }, null]) {
      expect((await refusal(suggestionService.create(input, USER))).code).toBe('BAD_USER_INPUT');
    }
    expect((await refusal(suggestionService.create({ business_id: gone(), title: 'Post reels' }, USER))).code).toBe('NOT_FOUND');
    expect(await CompetitorSuggestionModel.countDocuments()).toBe(0);
  });

  it('is refused when the business already has it, and allowed in another', async () => {
    const [pods, store] = [idOf(await business()), idOf(await business())];
    await suggestionService.create({ business_id: pods, title: 'Post three reels' }, USER);
    expect(await refusal(suggestionService.create({ business_id: pods, title: 'post THREE reels!' }, USER))).toMatchObject({ code: 'CONFLICT', message: 'This business already has a suggestion with these words.' });
    expect(await suggestionService.create({ business_id: store, title: 'Post three reels' }, USER)).toMatchObject({ business_id: store });
  });

  it('says what went wrong when the database refuses for another reason', async () => {
    const pods = idOf(await business());
    const create = jest.spyOn(CompetitorSuggestionModel, 'create').mockRejectedValueOnce(new Error('the database is down') as never);
    await expect(suggestionService.create({ business_id: pods, title: 'Post reels' }, USER)).rejects.toThrow('the database is down');
    create.mockRestore();
  });
});

describe('changing suggestions', () => {
  it('changes several at once, and only what is given', async () => {
    const pods = idOf(await business());
    const person = await asha();
    const [one, two] = [await suggestion(pods, { note: 'Kept', impact: 'LOW', impact_rank: 1 }), await suggestion(pods)];
    const rows = await suggestionService.update([idOf(one), idOf(two), idOf(one), 'not-an-id'], { status: 'PLANNED', assignee_id: person, due_at: '2026-12-20', impact: 'HIGH', note: null }, USER);
    expect(rows.map(({ status, assignee_id, assignee_name, due_at, impact, note }) => [status, assignee_id, assignee_name, due_at, impact, note])).toEqual([
      ['PLANNED', person, 'Asha Rao', '2026-12-20T00:00:00.000Z', 'HIGH', 'Kept'],
      ['PLANNED', person, 'Asha Rao', '2026-12-20T00:00:00.000Z', 'HIGH', ''],
    ]);
    expect(await CompetitorSuggestionModel.find({ impact_rank: 3, updated_by: USER }).countDocuments()).toBe(2);
  });

  it('clears the person and the date when they are null, and leaves them when they are not given', async () => {
    const person = await asha();
    const row = await suggestion(idOf(await business()), { assignee_id: person, due_at: new Date('2026-12-20') });
    expect((await suggestionService.update([idOf(row)], { note: 'Later' }, USER))[0]).toMatchObject({ assignee_id: person, due_at: expect.any(String), note: 'Later' });
    expect((await suggestionService.update([idOf(row)], { assignee_id: null, due_at: null }, USER))[0]).toMatchObject({ assignee_id: null, assignee_name: '', due_at: null, note: 'Later' });
  });

  it('says when it was done, until it is not', async () => {
    const row = await suggestion(idOf(await business()));
    expect((await suggestionService.update([idOf(row)], { status: 'DONE' }, USER))[0]).toMatchObject({ status: 'DONE', done_at: expect.any(String) });
    expect((await suggestionService.update([idOf(row)], { effort: 'LOW' }, USER))[0]).toMatchObject({ effort: 'LOW', done_at: expect.any(String) });
    expect((await suggestionService.update([idOf(row)], { status: 'IN_PROGRESS' }, USER))[0]).toMatchObject({ done_at: null });
  });

  it('is refused for nobody, too many, somebody unknown, or a value that does not fit', async () => {
    const row = await suggestion(idOf(await business()));
    const id = idOf(row);
    expect((await refusal(suggestionService.update([], { status: 'DONE' }, USER))).message).toBe('Pick at least one suggestion.');
    expect((await refusal(suggestionService.update(['not-an-id'], { status: 'DONE' }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(suggestionService.update(Array.from({ length: LIMITS.bulk + 1 }, gone), { status: 'DONE' }, USER))).message).toBe('Change up to 100 suggestions at a time.');
    expect((await refusal(suggestionService.update([id], { assignee_id: gone() }, USER))).message).toBe('Pick somebody from the list.');
    for (const input of [{ status: 'LOST' }, { due_at: 'soon' }, { impact: 'HUGE' }, { note: 'n'.repeat(2001) }]) expect((await refusal(suggestionService.update([id], input, USER))).code).toBe('BAD_USER_INPUT');
    expect(await CompetitorSuggestionModel.findById(id).lean()).toMatchObject({ status: 'NEW', assignee_id: '', note: '' });
    expect(await suggestionService.update(Array.from({ length: LIMITS.bulk }, gone), { status: 'DONE' }, USER)).toEqual([]);
  });
});

describe('the list of suggestions', () => {
  const titles = async (...args: Parameters<typeof suggestionService.table>) => (await suggestionService.table(...args)).rows.map(({ title }) => title);

  it('is the most useful first, of one business or about one competitor', async () => {
    const [pods, store] = [await business({ name: 'Pods' }), await business({ name: 'Store' })];
    const misfits = await competitor([pods], { name: 'Misfits' });
    await suggestion(idOf(pods), { title: 'Low', impact_rank: 1, impact: 'LOW', competitor_ids: [idOf(misfits)] });
    await suggestion(idOf(store), { title: 'High', impact_rank: 3, impact: 'HIGH', status: 'DONE', detail: 'A reel' });
    expect(await titles()).toEqual(['High', 'Low']);
    expect(await titles(null, { business_id: idOf(pods) })).toEqual(['Low']);
    expect(await titles(null, { competitor_id: idOf(misfits) })).toEqual(['Low']);
    expect(await titles({ filters: [{ field: 'status', op: 'eq', value: 'DONE' }] })).toEqual(['High']);
    expect(await titles({ search: 'reel' })).toEqual(['High']);
    expect((await suggestionService.table()).rows.map(({ business_name, competitor_names }) => [business_name, competitor_names])).toEqual([
      ['Store', []],
      ['Pods', ['Misfits']],
    ]);
  });

  it('names what it can of a row whose business and person are gone', async () => {
    await CompetitorSuggestionModel.collection.insertOne({ business_id: 'old', title: 'Orphan', key: 'orphan' } as never);
    expect((await suggestionService.table()).rows[0]).toMatchObject({ title: 'Orphan', business_name: '', competitor_names: [], assignee_name: '' });
  });

  it('loses one that is deleted, once', async () => {
    const row = await suggestion(idOf(await business()));
    expect(await suggestionService.remove(idOf(row))).toBe(true);
    for (const id of [idOf(row), 'not-an-id']) expect(await refusal(suggestionService.remove(id))).toMatchObject({ code: 'NOT_FOUND', message: 'This suggestion is no longer here.' });
  });
});

describe('a competitor found online', () => {
  it('is tracked with the accounts the search found, once', async () => {
    const pods = await business();
    const found = await candidate(idOf(pods), { name: 'Misfits', city: 'Delhi', why: 'Same crowd', links: ['https://misfits.in/', 'https://www.instagram.com/misfits/'] });
    const added = await candidateService.add(idOf(found), USER);
    expect(added).toMatchObject({ name: 'Misfits', city: 'Delhi', description: 'Same crowd', origin: 'FOUND', business_ids: [idOf(pods)], source_count: 2 });
    expect((await reload.competitor(added.id)).origin).toBe('FOUND');
    expect(await CompetitorCandidateModel.findById(found._id).lean()).toMatchObject({ status: 'ADDED', competitor_id: added.id, decided_by: USER, decided_at: expect.any(Date) });
    expect(await refusal(candidateService.add(idOf(found), USER))).toMatchObject({ code: 'CONFLICT', message: 'This competitor was already added.' });
    expect(await CompetitorModel.countDocuments()).toBe(1);
  });

  it('can be tracked after it was dismissed, and without any account', async () => {
    const found = await candidate(idOf(await business()), { status: 'DISMISSED' });
    expect(await candidateService.add(idOf(found), USER)).toMatchObject({ source_count: 0 });
  });

  it('is refused when one of its accounts is tracked under another, unless it was taken off', async () => {
    const pods = await business();
    const other = await competitor([pods]);
    const row = await source('COMPETITOR', other._id, { kind: 'X', key: 'X:misfits', handle: 'misfits' });
    const found = await candidate(idOf(pods), { links: ['https://x.com/misfits'] });
    expect(await refusal(candidateService.add(idOf(found), USER))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('already tracked under another competitor') });
    await CompetitorSourceModel.updateOne({ _id: row._id }, { $set: { removed_at: new Date() } });
    expect(await candidateService.add(idOf(found), USER)).toMatchObject({ source_count: 1 });
  });

  it('is refused under a name that is tracked, and when it is gone', async () => {
    const pods = await business();
    await competitor([pods], { name: 'Misfits' });
    const found = await candidate(idOf(pods), { name: 'misfits' });
    expect((await refusal(candidateService.add(idOf(found), USER))).code).toBe('CONFLICT');
    expect((await CompetitorCandidateModel.findById(found._id).lean())?.status).toBe('NEW');
    for (const id of [gone(), 'not-an-id']) expect(await refusal(candidateService.add(id, USER))).toMatchObject({ code: 'NOT_FOUND', message: 'This result is no longer here.' });
  });

  it('is dismissed only while it waits', async () => {
    const pods = idOf(await business());
    const [one, two, done] = [await candidate(pods), await candidate(pods), await candidate(pods, { status: 'ADDED', competitor_id: 'c1' })];
    expect(await candidateService.dismiss([idOf(one), idOf(two), idOf(done), 'not-an-id'], USER)).toBe(2);
    expect(await candidateService.dismiss([idOf(one)], USER)).toBe(0);
    expect(await CompetitorCandidateModel.findById(one._id).lean()).toMatchObject({ status: 'DISMISSED', decided_by: USER, decided_at: expect.any(Date) });
    expect(await CompetitorCandidateModel.findById(done._id).lean()).toMatchObject({ status: 'ADDED' });
    expect((await refusal(candidateService.dismiss([], USER))).message).toBe('Pick at least one result.');
    expect((await refusal(candidateService.dismiss(Array.from({ length: LIMITS.bulk + 1 }, gone), USER))).message).toBe('Change up to 100 results at a time.');
  });

  it('is listed by how directly it competes, of one business or all', async () => {
    const [pods, store] = [idOf(await business()), idOf(await business())];
    await candidate(pods, { name: 'Low', fit_score: 10 });
    await candidate(pods, { name: 'High', fit_score: 90, status: 'DISMISSED', website: 'https://high.in' });
    await candidate(store, { name: 'Shop', fit_score: 50 });
    const names = async (...args: Parameters<typeof candidateService.table>) => (await candidateService.table(...args)).rows.map(({ name }) => name);
    expect(await names()).toEqual(['High', 'Shop', 'Low']);
    expect(await names({ filters: [{ field: 'status', op: 'eq', value: 'NEW' }] }, pods)).toEqual(['Low']);
    expect(await names({ search: 'high.in' })).toEqual(['High']);
  });
});

describe('the searches', () => {
  it('are the last ten, the newest first', async () => {
    await Promise.all(Array.from({ length: 12 }, (_unused, index) => CompetitorSearchModel.collection.insertOne({ business_id: index % 2 ? 'b1' : 'b2', status: 'DONE', brief: `s${index}`, created_at: new Date(2026, 10, index + 1) } as never)));
    const all = await candidateService.searches();
    expect(all).toHaveLength(10);
    expect(all[0]).toMatchObject({ brief: 's11', status: 'DONE' });
    expect((await candidateService.searches('b2')).map(({ brief }) => brief)).toEqual(['s10', 's8', 's6', 's4', 's2', 's0']);
  });
});
