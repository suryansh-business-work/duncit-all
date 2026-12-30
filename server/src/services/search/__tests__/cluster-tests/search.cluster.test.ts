import { eventually, startCluster } from './cluster';
import mongoose, { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { findInScope } from '@modules/platform/backgroundJob/bulkDelete.runner';
import { runTableQuery } from '@utils/table-query';
import { escapeRegExp } from '@utils/regex';
import { FULL_NAME } from '@utils/user-search';
import { compareSearch } from '../../search.compare';
import { searchClient } from '../../search.config';
import { buildIndex, indexesOf, loadTargets, maintainIndexes, reconcile, requestRebuild, requestRollback } from '../../search.indexer';
import { aliasOf } from '../../search.mapping';
import { clearMatchCache } from '../../search.match';
import { searchMetrics } from '../../search.metrics';
import { SEARCH_SETTINGS_ID, SearchFailureModel, SearchIndexModel, SearchSettingsModel } from '../../search.model';
import { refreshSearchState } from '../../search.state';
import { followChanges } from '../../search.sync';
import { currentVersion, replayFailures, syncRecords, writeRecords } from '../../search.write';

jest.setTimeout(120_000);

let cluster: Awaited<ReturnType<typeof startCluster>>;
let following: Promise<void>;
let running = true;

const contains = (term: string) => ({ $regex: escapeRegExp(term), $options: 'i' });
const club = (club_name: string, more: Record<string, unknown> = {}) => ({ _id: new Types.ObjectId(), club_name, club_id: club_name.toLowerCase().replaceAll(' ', '-'), ...more });

/** The clubs a search box finds, asked the way the server asks. */
async function clubs(term: string, filter: Record<string, unknown> = {}): Promise<string[]> {
  clearMatchCache();
  const rows = await ClubModel.find({ ...filter, $or: [{ club_name: contains(term) }, { locality: contains(term) }] })
    .sort({ club_name: 1 })
    .lean();
  return rows.map((row) => row.club_name);
}

const insert = (docs: Record<string, unknown>[]) => ClubModel.collection.insertMany(docs as never);

beforeAll(async () => {
  cluster = await startCluster('search-test');
  await SearchSettingsModel.create({
    _id: SEARCH_SETTINGS_ID,
    synonyms: [['football', 'soccer', 'futsal']],
  });
  await insert([
    club('Lucknow Yoga Circle', { locality: 'Gomti Nagar' }),
    club('Kriket Sunday League', { locality: 'Hazratganj' }),
    club('क्रिकेट मोहल्ला', { locality: 'अलीगंज' }),
    club('Dosti Board Games', { locality: 'Indira Nagar' }),
    club('Soccer Saturdays', { locality: 'Aliganj' }),
    club('50% Off (Weekend) Club', { locality: 'C++ Lane' }),
    club('Secret Running Club', { locality: 'Gomti Nagar', is_active: false }),
    club('Pottery Studio', { locality: 'Mahanagar' }),
  ]);
  await UserModel.collection.insertMany([
    { _id: new Types.ObjectId(), profile: { first_name: 'Asha', last_name: 'Verma' }, auth: { email: 'asha@example.test', phone: { extension: '+91', number: '9000000001' } } },
    { _id: new Types.ObjectId(), profile: { first_name: 'Aashi', last_name: 'Varma' }, auth: { email: 'aashi@example.test', phone: { extension: '+91', number: '9000000002' } } },
  ] as never);
  await PaymentModel.collection.insertMany([{ _id: new Types.ObjectId(), payment_id: 'PAY-1001', user_name: 'Asha Verma', invoice_no: 'INV-7' }] as never);
  await loadTargets();
  await new Promise<void>((resolve) => {
    following = followChanges(() => running, resolve);
  });
  await maintainIndexes();
  await refreshSearchState();
});

afterAll(async () => {
  running = false;
  await following;
  await cluster.stop();
});

describe('what a search finds', () => {
  it('finds text anywhere in a field, whatever its case', async () => {
    expect(await clubs('YOGA')).toEqual(['Lucknow Yoga Circle']);
    expect(await clubs('ucknow yo')).toEqual(['Lucknow Yoga Circle']);
    expect(await clubs('aliganj')).toEqual(['Soccer Saturdays']);
  });

  it('takes pattern characters as plain text', async () => {
    expect(await clubs('50% Off (Week')).toEqual(['50% Off (Weekend) Club']);
    expect(await clubs('C++')).toEqual(['50% Off (Weekend) Club']);
    expect(await clubs('*')).toEqual([]);
    expect(await clubs('?ucknow')).toEqual([]);
  });

  it('finds Devanagari text as typed', async () => {
    expect(await clubs('मोहल्ला')).toEqual(['क्रिकेट मोहल्ला']);
  });

  it('forgives a typing mistake when nothing holds the text', async () => {
    expect(await clubs('potery studoi')).toEqual(['Pottery Studio']);
    expect(await clubs('lukhnow')).toContain('Lucknow Yoga Circle');
  });

  it('finds Hindi, Hinglish and English spellings of one word', async () => {
    const both = ['Kriket Sunday League', 'क्रिकेट मोहल्ला'];
    expect(await clubs('cricket')).toEqual(both);
    expect(await clubs('योगा')).toEqual(['Lucknow Yoga Circle']);
    expect(await clubs('दोस्ती')).toEqual(['Dosti Board Games']);
  });

  it('puts exact matches first: a near spelling is offered only when there are none', async () => {
    expect(await clubs('kriket')).toEqual(['Kriket Sunday League']);
  });

  it('finds the configured synonyms', async () => {
    expect(await clubs('futsal')).toEqual(['Soccer Saturdays']);
  });

  it('answers nothing for a word no record is near', async () => {
    expect(await clubs('xylophone')).toEqual([]);
  });

  it('never offers a near match for a person or a payment', async () => {
    const people = (term: string) => UserModel.find({ 'profile.last_name': contains(term) }).lean();
    expect(await people('verma')).toHaveLength(1);
    expect(await people('vermaa')).toHaveLength(0);
    expect(await PaymentModel.find({ payment_id: contains('PAY-1002') }).lean()).toHaveLength(0);
    expect(await PaymentModel.find({ payment_id: contains('ay-1001') }).lean()).toHaveLength(1);
  });

  it('matches a full name through the computed field', async () => {
    const rows = await UserModel.find({ $or: [{ $expr: { $regexMatch: { input: FULL_NAME, regex: 'sha ver', options: 'i' } } }] }).lean();
    expect(rows).toHaveLength(1);
  });
});

describe('what stays decided by MongoDB', () => {
  it('keeps every other condition, so a hidden record is never shown', async () => {
    expect(await clubs('running')).toEqual(['Secret Running Club']);
    expect(await clubs('running', { is_active: { $ne: false } })).toEqual([]);
  });

  it('keeps totals, sorting and paging of a table', async () => {
    const config = { searchFields: ['club_name', 'locality'], sortFields: { name: 'club_name' }, filterFields: {}, defaultSort: { _id: -1 as const } };
    const input = { search: 'nagar', page: 1, page_size: 2, sort_by: 'name', sort_dir: 'desc' as const };
    const page = await runTableQuery<{ club_name: string }>(ClubModel, { is_active: { $ne: false } }, input, config);
    // "Mahanagar", "Gomti Nagar" and "Indira Nagar"; not the hidden club in Gomti Nagar.
    expect(page.total).toBe(3);
    expect(page.docs.map((doc) => doc.club_name)).toEqual(['Pottery Studio', 'Lucknow Yoga Circle']);
  });

  it('answers a count, a distinct and an aggregate like a list', async () => {
    const filter = { locality: contains('gomti') };
    expect(await ClubModel.countDocuments(filter)).toBe(2);
    expect(await ClubModel.distinct('locality', filter)).toEqual(['Gomti Nagar']);
    expect(await ClubModel.aggregate([{ $match: filter }, { $count: 'n' }])).toEqual([{ n: 2 }]);
  });

  it('reads MongoDB itself to decide what a bulk delete covers', async () => {
    const before = searchMetrics.snapshot().searches;
    const scope = { model: ClubModel, filter: {}, includeDeleted: false } as never;
    expect(await findInScope(scope, { club_name: contains('pottery') }).lean()).toHaveLength(1);
    expect(await findInScope(scope, { club_name: contains('potery') }).countDocuments()).toBe(0);
    expect(searchMetrics.snapshot().searches).toBe(before);
  });

  it('agrees with MongoDB on pieces of every stored value', async () => {
    const result = await compareSearch('Club', 20);
    expect(result).toMatchObject({ different: 0, missing: 0, extra: 0 });
    expect(result.compared).toBeGreaterThan(10);
  });
});

describe('keeping up with changes', () => {
  it('finds a new, a changed and no longer a deleted record within five seconds', async () => {
    const doc = club('Kayak Mornings');
    await insert([doc]);
    expect(await eventually(async () => (await clubs('kayak')).length === 1, 5_000)).toBeLessThan(5_000);
    await ClubModel.updateOne({ _id: doc._id }, { $set: { club_name: 'Paddle Mornings' } });
    await eventually(async () => (await clubs('paddle')).length === 1, 5_000);
    expect(await clubs('kayak')).toEqual([]);
    await ClubModel.deleteOne({ _id: doc._id });
    const indexed = async () => (await searchClient().count({ index: aliasOf('Club'), body: { query: { term: { id: String(doc._id) } } } })).body.count;
    await eventually(async () => (await indexed()) === 0, 5_000);
  });

  it('refuses an older copy that arrives late', async () => {
    const doc = club('Newest Name');
    await insert([doc]);
    await eventually(async () => (await clubs('newest name')).length === 1);
    await writeRecords('Club', indexesOf('Club'), [{ ...doc, club_name: 'Oldest Name' }], [], (await currentVersion()) - 60_000_000);
    await searchClient().indices.refresh({ index: aliasOf('Club') });
    expect(await clubs('newest name')).toEqual(['Newest Name']);
    expect(await reconcile('Club')).toMatchObject({ matched: true });
  });

  it('keeps a refused record and replays it once it can be written', async () => {
    const index = indexesOf('Venue')[0];
    const doc = { _id: new Types.ObjectId(), venue_name: 'Refused Terrace' };
    // A strict mapping refuses the record while the index in place lacks its field.
    await searchClient().indices.create({ index: `${index}-narrow`, body: { mappings: { dynamic: 'strict', properties: { id: { type: 'keyword' } } } } } as never);
    await VenueModel.collection.insertOne(doc as never);
    expect(await syncRecords('Venue', [`${index}-narrow`], [doc._id], await currentVersion())).toBe(1);
    const failure = await SearchFailureModel.findOne({ entity: 'Venue' }).lean();
    expect(failure).toMatchObject({ attempts: 0 });
    expect(failure?.error).toContain('strict');
    const later = new Date(Date.now() + 60_000);
    expect(await replayFailures(() => [`${index}-narrow`], later)).toBe(0);
    expect(await SearchFailureModel.findOne({ entity: 'Venue' }).lean()).toMatchObject({ attempts: 1 });
    expect(await replayFailures(indexesOf, new Date(Date.now() + 3_600_000))).toBe(1);
    expect(await SearchFailureModel.countDocuments()).toBe(0);
  });

  it('finds drift and repairs it with a rebuild', async () => {
    const doc = club('Vanished Walkers');
    await insert([doc]);
    await eventually(async () => (await clubs('vanished')).length === 1);
    await searchClient().delete({ index: aliasOf('Club'), id: String(doc._id), refresh: true });
    expect(await reconcile('Club')).toMatchObject({ matched: false });
    await maintainIndexes();
    expect(await clubs('vanished')).toEqual(['Vanished Walkers']);
    expect(await reconcile('Club')).toMatchObject({ matched: true });
  });

  it('rebuilds everything a data clone replaced', async () => {
    await PaymentModel.collection.drop();
    await PaymentModel.collection.insertMany([{ _id: new Types.ObjectId(), payment_id: 'PAY-2002' }] as never);
    await eventually(async () => Boolean((await SearchIndexModel.findById('Payment').lean())?.rebuild_requested));
    await maintainIndexes();
    clearMatchCache();
    expect(await PaymentModel.find({ payment_id: contains('2002') }).lean()).toHaveLength(1);
    expect(await reconcile('Payment')).toMatchObject({ stored: 1, indexed: 1, matched: true });
  });
});

describe('building, switching and rolling back', () => {
  const rowOf = async () => SearchIndexModel.findById('Club').lean();

  it('answers all through a rebuild and keeps the index it replaced', async () => {
    const before = (await rowOf())?.live;
    await requestRebuild(['Club']);
    let gaps = 0;
    let building = true;
    const asking = (async () => {
      while (building) if ((await clubs('yoga')).length !== 1) gaps += 1;
    })();
    await buildIndex('Club');
    building = false;
    await asking;
    expect(gaps).toBe(0);
    expect(await rowOf()).toMatchObject({ status: 'READY', previous: before, building: null });
  });

  it('carries on an interrupted build where it stopped', async () => {
    await VenueModel.collection.insertMany(Array.from({ length: 1_500 }, (_, i) => ({ _id: new Types.ObjectId(), venue_name: `Hall ${i}` })) as never);
    await requestRebuild(['Venue']);
    let batches = 0;
    expect(await buildIndex('Venue', () => (batches += 1) <= 1)).toBe(false);
    const paused = await SearchIndexModel.findById('Venue').lean();
    expect(paused).toMatchObject({ status: 'BUILDING', indexed: 1_000 });
    expect(await buildIndex('Venue')).toBe(true);
    const done = await SearchIndexModel.findById('Venue').lean();
    expect(done).toMatchObject({ status: 'READY', live: paused?.building });
    expect(done?.indexed).toBe(done?.stored);
  });

  it('rolls back to the previous index with the changes it missed', async () => {
    const now = await rowOf();
    await insert([club('Late Arrivals')]);
    await eventually(async () => (await clubs('late arr')).length === 1);
    await requestRollback('Club');
    await maintainIndexes();
    expect(await rowOf()).toMatchObject({ live: now?.previous, previous: now?.live });
    await eventually(async () => (await clubs('late arr')).length === 1);
    expect(await reconcile('Club')).toMatchObject({ matched: true });
  });
});

describe('switching back and outages', () => {
  it('goes back to MongoDB on the admin switch', async () => {
    await SearchSettingsModel.updateOne({ _id: SEARCH_SETTINGS_ID }, { $set: { mode: 'MONGO' } });
    await refreshSearchState();
    const before = searchMetrics.snapshot().searches;
    expect(await clubs('yoga')).toEqual(['Lucknow Yoga Circle']);
    expect(await clubs('yogaa')).toEqual([]);
    expect(searchMetrics.snapshot().searches).toBe(before);
    await SearchSettingsModel.updateOne({ _id: SEARCH_SETTINGS_ID }, { $set: { mode: 'OPENSEARCH' } });
    await refreshSearchState();
  });

  it('says search is unavailable instead of scanning when the index cannot answer', async () => {
    const live = (await SearchIndexModel.findById('Club').lean())?.live as string;
    await searchClient().indices.close({ index: live });
    await expect(clubs('yoga')).rejects.toMatchObject({ extensions: { code: 'SEARCH_UNAVAILABLE' } });
    expect(await ClubModel.find({ club_id: 'pottery-studio' }).lean()).toHaveLength(1);
    await searchClient().indices.open({ index: live });
    await eventually(async () => (await clubs('yoga').catch(() => [])).length === 1);
    expect(mongoose.connection.readyState).toBe(1);
  });
});
