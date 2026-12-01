jest.mock('../../competitor.intel', () => ({ ...jest.requireActual('../../competitor.intel'), unindexBusiness: jest.fn(), unindexCompetitor: jest.fn() }));

import { unindexBusiness, unindexCompetitor } from '../../competitor.intel';
import { CompetitorBusinessModel, CompetitorItemModel, CompetitorModel, CompetitorSnapshotModel, CompetitorSourceModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorCandidateModel, CompetitorScoreModel, CompetitorSearchModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { competitorService as svc } from '../../competitor.service';
import { DIMENSIONS, LIMITS } from '../../competitor.types';
import { business, competitor, gone, indexesReady, item, readSourceDoc, refusal, reload, snapshot, source, USER } from '../fixtures';

/** The businesses and the competitors: what people add, change and take off, and what each rule refuses. */

const ids = (...docs: { _id: unknown }[]) => docs.map(({ _id }) => String(_id));
const weights = (over: Record<string, number>) => Object.fromEntries(DIMENSIONS.map((key) => [key, over[key] ?? 0]));
const everyResult = [CompetitorScoreModel, CompetitorAnalysisModel, CompetitorSuggestionModel, CompetitorCandidateModel, CompetitorSearchModel];

/** One of everything a business's work leaves behind. */
async function resultsOf(businessId: string) {
  await CompetitorScoreModel.create({ business_id: businessId, owner: 'OWN', owner_id: businessId, day: '2026-11-30' });
  await CompetitorAnalysisModel.create({ business_id: businessId });
  await CompetitorSuggestionModel.create({ business_id: businessId, title: 'An idea', key: 'k' });
  await CompetitorCandidateModel.create({ business_id: businessId, name: 'Somebody', key: 'somebody' });
  await CompetitorSearchModel.create({ business_id: businessId, status: 'DONE' });
}

beforeAll(indexesReady, 60_000);

describe('a business', () => {
  it('is added with what it does, lists cleaned, and who added it', async () => {
    const saved = await svc.saveBusiness(null, { name: '  Pods ', description: ' Meetups ', keywords: ['games', ' games ', 'runs'], cities: ['Lucknow'], weights: null, is_active: null }, USER);
    expect(saved).toMatchObject({ name: 'Pods', description: 'Meetups', keywords: ['games', 'runs'], cities: ['Lucknow'], weights: null, is_active: true });
    expect(await CompetitorBusinessModel.findById(saved.id).lean()).toMatchObject({ created_by: USER, updated_by: USER });
  });

  it('is changed by its id, and its scores worked out again', async () => {
    const pods = await business({ name: 'Pods' });
    await readSourceDoc('OWN', pods._id, { web_score: 80, engagement_rate_pct: 0 });
    const saved = await svc.saveBusiness(String(pods._id), { name: 'Pods', description: 'New words', weights: weights({ WEB: 100 }), is_active: false }, USER);
    expect(saved).toMatchObject({ id: String(pods._id), description: 'New words', is_active: false });
    expect(saved.weights?.find(({ key }) => key === 'WEB')).toEqual({ key: 'WEB', weight: 100 });
    expect(await CompetitorScoreModel.findOne({ business_id: saved.id }).lean()).toMatchObject({ overall: 80, name: 'Pods' });
  });

  it('is refused when its words do not fit, or its weights are all zero', async () => {
    for (const input of [{}, { name: 'P' }, { name: 'p'.repeat(81) }, { name: 'Pods', description: 'd'.repeat(1001) }, { name: 'Pods', keywords: Array.from({ length: 31 }, (_unused, index) => `k${index}`) }, { name: 'Pods', cities: [''] }, { name: 'Pods', weights: { REACH: 5 } }]) {
      expect((await refusal(svc.saveBusiness(null, input, USER))).code).toBe('BAD_USER_INPUT');
    }
    expect((await refusal(svc.saveBusiness(null, { name: 'Pods', weights: weights({}) }, USER))).errors).toEqual(['weights: At least one weight must be above 0.']);
    expect((await refusal(svc.saveBusiness(null, null, USER))).code).toBe('BAD_USER_INPUT');
    expect(await CompetitorBusinessModel.countDocuments()).toBe(0);
  });

  it('names every field that is wrong when it is refused', async () => {
    const refused = await refusal(svc.saveBusiness(null, { name: 'P', cities: ['Lucknow', ''], weights: { ...weights({ WEB: 1 }), REACH: 101 } }, USER));
    expect(refused.errors.map((error) => error.split(':')[0])).toEqual(['name', 'cities[1]', 'weights.REACH']);
    expect(refused.message).toBe(refused.errors.join(' '));
  });

  it('keeps what a change does not mention, and is still named', async () => {
    const pods = await business({ name: 'Pods', description: 'Meetups', keywords: ['games'], cities: ['Lucknow'], weights: weights({ WEB: 100 }), is_active: false });
    const id = String(pods._id);
    expect(await svc.saveBusiness(id, { description: 'New words' }, USER)).toMatchObject({ name: 'Pods', description: 'New words', keywords: ['games'], cities: ['Lucknow'], is_active: false });
    expect(await svc.saveBusiness(id, { name: 'Pods two' }, USER)).toMatchObject({ name: 'Pods two', description: 'New words' });
    expect(await svc.saveBusiness(id, { description: null, keywords: null, is_active: null }, USER)).toMatchObject({ description: 'New words', keywords: ['games'], is_active: false });
    expect(await svc.saveBusiness(id, { keywords: [], description: '' }, USER)).toMatchObject({ keywords: [], description: '', cities: ['Lucknow'] });
    expect(await svc.saveBusiness(id, null, USER)).toMatchObject({ name: 'Pods two', cities: ['Lucknow'] });
    expect((await reload.business(id)).weights).toMatchObject({ WEB: 100 });
    expect((await refusal(svc.saveBusiness(id, { name: 'P' }, USER))).errors[0]).toMatch(/^name: /);
    expect((await refusal(svc.saveBusiness(null, { description: 'No name' }, USER))).errors[0]).toMatch(/^name: /);
    expect((await reload.business(id)).name).toBe('Pods two');
  });

  it('keeps its weights when they are left out or not said', async () => {
    const pods = await business({ weights: weights({ WEB: 100 }) });
    await svc.saveBusiness(String(pods._id), { weights: undefined, description: 'New words' }, USER);
    expect((await reload.business(pods._id)).weights).toMatchObject({ WEB: 100 });
  });

  it('follows the weights of Settings again when its own are cleared', async () => {
    const pods = await business({ weights: weights({ WEB: 100 }) });
    expect(await svc.saveBusiness(String(pods._id), { weights: null }, USER)).toMatchObject({ name: pods.name, weights: null });
    expect((await reload.business(pods._id)).weights).toBeNull();
  });

  it('takes names and lists just inside the limits', async () => {
    expect(await svc.saveBusiness(null, { name: 'Po', keywords: Array.from({ length: 30 }, (_unused, index) => `k${index}`), description: 'd'.repeat(1000) }, USER)).toMatchObject({ name: 'Po' });
    expect((await svc.saveBusiness(null, { name: 'p'.repeat(80) }, USER)).name).toHaveLength(80);
  });

  it('has a name of its own, whatever its case', async () => {
    const pods = await business({ name: 'Pods' });
    const store = await business({ name: 'Store' });
    expect(await refusal(svc.saveBusiness(null, { name: 'PODS' }, USER))).toMatchObject({ code: 'CONFLICT', message: 'There is already a business with this name.' });
    expect((await refusal(svc.saveBusiness(String(store._id), { name: 'pods' }, USER))).code).toBe('CONFLICT');
    expect(await svc.saveBusiness(String(pods._id), { name: 'PODS' }, USER)).toMatchObject({ name: 'PODS' });
  });

  it('is refused when it is gone, or there are too many', async () => {
    expect((await refusal(svc.saveBusiness(gone(), { name: 'Pods' }, USER))).code).toBe('NOT_FOUND');
    expect((await refusal(svc.saveBusiness('not-an-id', { name: 'Pods' }, USER))).code).toBe('NOT_FOUND');
    await Promise.all(Array.from({ length: LIMITS.businesses }, () => business()));
    expect(await refusal(svc.saveBusiness(null, { name: 'One more' }, USER))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Up to 20 businesses can be kept.' });
  });

  it('says what went wrong when the database refuses for another reason', async () => {
    const create = jest.spyOn(CompetitorBusinessModel, 'create').mockRejectedValueOnce(new Error('the database is down') as never);
    await expect(svc.saveBusiness(null, { name: 'Pods' }, USER)).rejects.toThrow('the database is down');
    create.mockRestore();
  });

  it('is listed with the active ones first, by name', async () => {
    await business({ name: 'Zed' });
    await business({ name: 'Off', is_active: false });
    await business({ name: 'Alpha' });
    expect((await svc.businesses()).map(({ name }) => name)).toEqual(['Alpha', 'Zed', 'Off']);
  });
});

describe('deleting a business', () => {
  it('takes everything of it along, and leaves the rest', async () => {
    const [pods, store] = [await business(), await business()];
    const [podsId, storeId] = ids(pods, store);
    const both = await competitor([pods, store]);
    await source('OWN', podsId);
    await item('OWN', podsId);
    await snapshot('s1', 'OWN', podsId, '2026-11-30', 5);
    const kept = await source('OWN', storeId);
    await resultsOf(podsId ?? '');
    await resultsOf(storeId ?? '');
    expect(await svc.removeBusiness(podsId ?? '')).toBe(true);
    expect(await CompetitorBusinessModel.findById(podsId)).toBeNull();
    expect((await reload.competitor(both._id)).business_ids).toEqual([storeId]);
    expect((await CompetitorSourceModel.find().lean()).map(({ _id }) => String(_id))).toEqual([String(kept._id)]);
    expect(await CompetitorItemModel.countDocuments()).toBe(0);
    expect(await CompetitorSnapshotModel.countDocuments()).toBe(0);
    for (const model of everyResult) expect(await (model as typeof CompetitorAnalysisModel).countDocuments({ business_id: podsId })).toBe(0);
    for (const model of everyResult) expect(await (model as typeof CompetitorAnalysisModel).countDocuments({ business_id: storeId })).toBe(1);
    expect(unindexBusiness).toHaveBeenCalledWith(podsId);
  });

  it('is refused while a competitor is only in it, and changes nothing', async () => {
    const pods = await business();
    await competitor([pods], { status: 'ARCHIVED' });
    expect(await refusal(svc.removeBusiness(String(pods._id)))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('only in this business') });
    expect(await CompetitorBusinessModel.countDocuments()).toBe(1);
    expect(unindexBusiness).not.toHaveBeenCalled();
  });

  it('is refused when it is already gone', async () => {
    expect((await refusal(svc.removeBusiness(gone()))).code).toBe('NOT_FOUND');
  });
});

describe('adding a competitor', () => {
  it('keeps it with its accounts, each told from its address', async () => {
    const pods = await business();
    const saved = await svc.create({ name: ' Misfits ', description: 'Sports', notes: 'Strong', city: 'Delhi', business_ids: ids(pods), links: ['https://misfits.in', 'instagram.com/misfits', 'https://www.instagram.com/Misfits/', 'https://misfits.in/pricing'] }, USER);
    expect(saved).toMatchObject({ name: 'Misfits', description: 'Sports', notes: 'Strong', city: 'Delhi', business_ids: ids(pods), status: 'ACTIVE', origin: 'MANUAL', source_count: 3 });
    const sources = await svc.sources('COMPETITOR', saved.id);
    expect(sources.map(({ kind, origin, status }) => [kind, origin, status])).toEqual([
      ['INSTAGRAM', 'MANUAL', 'NEW'],
      ['REFERENCE', 'MANUAL', 'NEW'],
      ['WEBSITE', 'MANUAL', 'NEW'],
    ]);
    expect(await CompetitorSourceModel.countDocuments({ created_by: USER })).toBe(3);
  });

  it('is refused whole when one link cannot be read', async () => {
    const pods = await business();
    expect(await refusal(svc.create({ name: 'Misfits', business_ids: ids(pods), links: ['https://misfits.in', 'javascript:alert(1)'] }, USER))).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('not a link Duncit can read') });
    expect(await CompetitorModel.countDocuments()).toBe(0);
    expect(await CompetitorSourceModel.countDocuments()).toBe(0);
  });

  it('is refused without a name, a business, or with words that do not fit', async () => {
    const pods = ids(await business());
    for (const input of [{ business_ids: pods }, { name: 'M', business_ids: pods }, { name: 'Misfits' }, { name: 'Misfits', business_ids: [] }, { name: 'Misfits', business_ids: pods, notes: 'n'.repeat(2001) }, { name: 'Misfits', business_ids: pods, status: 'GONE' }, { name: 'Misfits', business_ids: pods, links: Array.from({ length: 26 }, () => 'https://a.in') }]) {
      expect((await refusal(svc.create(input, USER))).code).toBe('BAD_USER_INPUT');
    }
    expect(await CompetitorModel.countDocuments()).toBe(0);
  });

  it('is refused in a business that is not on the list', async () => {
    const pods = ids(await business());
    for (const business_ids of [[...pods, gone()], ['not-an-id'], [gone()]]) {
      expect(await refusal(svc.create({ name: 'Misfits', business_ids }, USER))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Pick businesses from the list.' });
    }
  });

  it('is refused under a name that is taken', async () => {
    const pods = ids(await business());
    await svc.create({ name: 'Misfits', business_ids: pods }, USER);
    expect(await refusal(svc.create({ name: 'MISFITS', business_ids: pods }, USER))).toMatchObject({ code: 'CONFLICT', message: 'There is already a competitor with this name.' });
  });
});

describe('the most that are tracked', () => {
  const FULL = { code: 'BAD_USER_INPUT', message: 'Up to 100 competitors can be tracked.' };
  const track = (count: number, status: string, business_ids: string[]) =>
    CompetitorModel.collection.insertMany(Array.from({ length: count }, (_unused, index) => ({ name: `${status} ${index}`, status, business_ids })) as never);

  it('refuses one more, paused ones counted and archived ones not', async () => {
    const pods = ids(await business());
    await track(60, 'ACTIVE', pods);
    await track(39, 'PAUSED', pods);
    await track(5, 'ARCHIVED', pods);
    expect(await svc.create({ name: 'The hundredth', business_ids: pods }, USER)).toMatchObject({ status: 'ACTIVE' });
    expect(await refusal(svc.create({ name: 'One more', business_ids: pods }, USER))).toMatchObject(FULL);
    expect(await svc.create({ name: 'Archived at once', business_ids: pods, status: 'ARCHIVED' }, USER)).toMatchObject({ status: 'ARCHIVED' });
  });

  it('refuses bringing an archived one back, and nothing else about it', async () => {
    const pods = ids(await business());
    await track(LIMITS.competitors, 'ACTIVE', pods);
    const old = await competitor([], { name: 'Old', status: 'ARCHIVED', business_ids: pods });
    const id = String(old._id);
    for (const status of ['ACTIVE', 'PAUSED']) expect(await refusal(svc.update(id, { status }, USER))).toMatchObject(FULL);
    expect(await svc.update(id, { notes: 'Came up again', status: 'ARCHIVED' }, USER)).toMatchObject({ notes: 'Came up again', status: 'ARCHIVED' });
    const one = await CompetitorModel.findOne({ name: 'ACTIVE 0' }).lean();
    expect(await svc.update(String(one?._id), { status: 'PAUSED' }, USER)).toMatchObject({ status: 'PAUSED' });
    expect(await svc.update(String(one?._id), { status: 'ARCHIVED' }, USER)).toMatchObject({ status: 'ARCHIVED' });
    expect(await svc.update(id, { status: 'ACTIVE' }, USER)).toMatchObject({ status: 'ACTIVE' });
  });
});

describe('changing a competitor', () => {
  it('changes only what it is given', async () => {
    const pods = await business();
    const doc = await competitor([pods], { name: 'Misfits', notes: 'Kept', city: 'Delhi' });
    const saved = await svc.update(String(doc._id), { description: 'New words', city: null }, USER);
    expect(saved).toMatchObject({ name: 'Misfits', description: 'New words', notes: 'Kept', city: 'Delhi', business_ids: ids(pods), status: 'ACTIVE' });
    expect(await CompetitorModel.findById(doc._id).lean()).toMatchObject({ updated_by: USER });
  });

  it('moves it to another business, and both are scored again', async () => {
    const [pods, store] = [await business(), await business()];
    const doc = await competitor([pods]);
    await svc.update(String(doc._id), { business_ids: ids(store) }, USER);
    expect((await reload.competitor(doc._id)).business_ids).toEqual(ids(store));
    expect(await CompetitorScoreModel.countDocuments({ owner: 'COMPETITOR', business_id: String(store._id) })).toBe(1);
    expect(await CompetitorScoreModel.countDocuments({ owner: 'COMPETITOR', business_id: String(pods._id) })).toBe(0);
    expect(await CompetitorScoreModel.countDocuments({ owner: 'OWN' })).toBe(2);
  });

  it('takes it out of Intel when it is archived', async () => {
    const doc = await competitor([await business()]);
    await svc.update(String(doc._id), { status: 'PAUSED' }, USER);
    expect(unindexCompetitor).not.toHaveBeenCalled();
    expect(await svc.update(String(doc._id), { status: 'ARCHIVED' }, USER)).toMatchObject({ status: 'ARCHIVED' });
    expect(unindexCompetitor).toHaveBeenCalledWith(String(doc._id));
  });

  it('is refused when it is gone, its name is taken, or its businesses are not on the list', async () => {
    const pods = await business();
    const doc = await competitor([pods], { name: 'Misfits' });
    await competitor([pods], { name: 'Meetup' });
    const id = String(doc._id);
    expect((await refusal(svc.update(gone(), { name: 'X Y' }, USER))).code).toBe('NOT_FOUND');
    expect((await refusal(svc.update('not-an-id', { name: 'X Y' }, USER))).code).toBe('NOT_FOUND');
    expect((await refusal(svc.update(id, { name: 'meetup' }, USER))).code).toBe('CONFLICT');
    expect((await refusal(svc.update(id, { business_ids: [gone()] }, USER))).message).toBe('Pick businesses from the list.');
    expect((await refusal(svc.update(id, { business_ids: [] }, USER))).code).toBe('BAD_USER_INPUT');
    expect((await refusal(svc.update(id, { name: ' ' }, USER))).code).toBe('BAD_USER_INPUT');
    expect(await reload.competitor(id)).toMatchObject({ name: 'Misfits', business_ids: ids(pods) });
  });
});

describe('deleting a competitor', () => {
  it('takes everything read about it along, and its name off what rested on it', async () => {
    const pods = await business();
    const [doc, other] = [await competitor([pods]), await competitor([pods])];
    const id = String(doc._id);
    for (const owner of [doc, other]) {
      await readSourceDoc('COMPETITOR', owner._id, { followers: 5 });
      await item('COMPETITOR', owner._id);
      await snapshot(owner._id, 'COMPETITOR', owner._id, '2026-11-30', 5);
    }
    await CompetitorScoreModel.create({ business_id: String(pods._id), owner: 'COMPETITOR', owner_id: id, day: '2026-11-30' });
    await CompetitorSuggestionModel.create({ business_id: String(pods._id), title: 'Idea', key: 'k', competitor_ids: [id, String(other._id)] });
    await CompetitorCandidateModel.create({ business_id: String(pods._id), name: 'Misfits', key: 'misfits', status: 'ADDED', competitor_id: id });
    expect(await svc.remove(id)).toBe(true);
    expect(await CompetitorModel.countDocuments()).toBe(1);
    expect(await CompetitorSourceModel.countDocuments({ owner_id: id })).toBe(0);
    expect([await CompetitorItemModel.countDocuments(), await CompetitorSnapshotModel.countDocuments()]).toEqual([1, 1]);
    expect(await CompetitorScoreModel.countDocuments({ owner_id: id })).toBe(0);
    expect((await CompetitorSuggestionModel.findOne().lean())?.competitor_ids).toEqual([String(other._id)]);
    expect(await CompetitorCandidateModel.findOne().lean()).toMatchObject({ status: 'DISMISSED', competitor_id: '' });
    expect(unindexCompetitor).toHaveBeenCalledWith(id);
    expect(await CompetitorScoreModel.countDocuments({ owner_id: String(other._id) })).toBe(1);
  });

  it('is refused when it is already gone', async () => {
    expect((await refusal(svc.remove(gone()))).code).toBe('NOT_FOUND');
  });
});

describe('the list of competitors', () => {
  const names = async (...args: Parameters<typeof svc.table>) => (await svc.table(...args)).rows.map(({ name }) => name);

  it('is the best score first, without the archived, and of one business when asked', async () => {
    const [pods, store] = [await business(), await business()];
    await competitor([pods], { name: 'Low', last_score: 10 });
    await competitor([pods, store], { name: 'High', last_score: 90 });
    await competitor([store], { name: 'Paused', status: 'PAUSED' });
    await competitor([pods], { name: 'Old', status: 'ARCHIVED', last_score: 99 });
    expect(await names()).toEqual(['High', 'Low', 'Paused']);
    expect(await names(null, String(store._id))).toEqual(['High', 'Paused']);
    expect(await names({ filters: [{ field: 'status', op: 'eq', value: 'ARCHIVED' }] })).toEqual(['Old']);
    expect(await names({ filters: [{ field: 'last_score', op: 'gte', value: '50' }] }, String(pods._id))).toEqual(['High']);
    expect(await names({ sort_by: 'name', sort_dir: 'asc' })).toEqual(['High', 'Low', 'Paused']);
  });

  it('is searched in what it is, and paged', async () => {
    const pods = await business();
    await competitor([pods], { name: 'Misfits', city: 'Delhi' });
    await competitor([pods], { name: 'Meetup', context: { summary: 'Groups in Delhi' } });
    await competitor([pods], { name: 'Playo' });
    expect(await names({ search: 'delhi', sort_by: 'name', sort_dir: 'asc' })).toEqual(['Meetup', 'Misfits']);
    expect(await svc.table({ page: 2, page_size: 2, sort_by: 'name', sort_dir: 'asc' })).toMatchObject({ total: 3, page: 2, page_size: 2, rows: [{ name: 'Playo' }] });
  });
});
