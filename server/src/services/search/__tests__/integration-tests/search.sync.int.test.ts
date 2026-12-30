import '../../search.register';
import mongoose, { Schema, Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodIdeaModel } from '@modules/pods/podIdea/podIdea.model';
import { isSchedulerLeader } from '@utils/schedulerLeader';
import { compareSearch } from '../../search.compare';
import { searchClient } from '../../search.config';
import {
  buildIndex,
  canRollBack,
  indexesOf,
  loadTargets,
  maintainIndexes,
  reconcile,
  requestRebuild,
  requestRollback,
  rollbackIndex,
} from '../../search.indexer';
import { clearMatchCache } from '../../search.match';
import { searchMetrics } from '../../search.metrics';
import { SEARCH_SETTINGS_ID, SearchFailureModel, SearchIndexModel, SearchSettingsModel } from '../../search.model';
import { answersSearch, refreshSearchState, resetSearchState, searchMode, searchSynonyms } from '../../search.state';
import { applyChanges, followChanges, startSearch, type ChangeSource } from '../../search.sync';
import { MAX_ATTEMPTS, currentVersion, replayFailures, syncRecords, versionOf, writeRecords } from '../../search.write';
import { fakeOpenSearch } from './fake-opensearch';

jest.mock('../../search.config', () => ({ ...jest.requireActual('../../search.config'), searchClient: jest.fn() }));
jest.mock('@utils/schedulerLeader', () => ({ ...jest.requireActual('@utils/schedulerLeader'), isSchedulerLeader: jest.fn(() => true) }));

let node: ReturnType<typeof fakeOpenSearch>;
const club = (club_name: string) => {
  const _id = new Types.ObjectId();
  return { _id, club_name, club_id: String(_id) };
};
const insert = (...docs: Record<string, unknown>[]) => ClubModel.collection.insertMany(docs as never);
const rowOf = (entity = 'Club') => SearchIndexModel.findById(entity).lean();
const time = (seconds: number, inc = 1) => ({ getHighBits: () => seconds, getLowBitsUnsigned: () => inc });
const saved = { ...process.env };

beforeEach(() => {
  process.env.OPENSEARCH_URL = 'http://fake';
  node = fakeOpenSearch();
  jest.mocked(searchClient).mockReturnValue(node.client as never);
  jest.mocked(isSchedulerLeader).mockReturnValue(true);
  resetSearchState();
  clearMatchCache();
  searchMetrics.reset();
});
afterEach(async () => {
  process.env = { ...saved };
  await loadTargets().catch(() => undefined);
});

describe('versions', () => {
  it('orders two writes of one second by their place in it', () => {
    expect(versionOf(time(10, 2))).toBeGreaterThan(versionOf(time(10, 1)));
    expect(versionOf(time(11, 1))).toBeGreaterThan(versionOf(time(10, 9_999_999)));
  });

  it('uses the database clock when it has one, this clock when not', async () => {
    const command = jest.spyOn(mongoose.connection.db as NonNullable<typeof mongoose.connection.db>, 'command');
    command.mockResolvedValueOnce({ operationTime: time(77, 3) } as never);
    await expect(currentVersion()).resolves.toBe(77_000_003);
    command.mockResolvedValueOnce({} as never);
    await expect(currentVersion()).resolves.toBeGreaterThan(1.7e15);
    command.mockRestore();
  });
});

describe('writing records', () => {
  it('does nothing without records or without an index', async () => {
    await expect(writeRecords('Club', ['x'], [], [], 1)).resolves.toBe(0);
    await expect(writeRecords('Club', [], [club('A')], [], 1)).resolves.toBe(0);
    expect(node.client.bulk).not.toHaveBeenCalled();
  });

  it('writes what is stored, removes what is gone and ignores an older copy', async () => {
    node.indexes.set('i', new Map());
    const doc = club('Yoga');
    await insert(doc);
    await syncRecords('Club', ['i'], [doc._id], 5);
    expect(node.at('i').get(String(doc._id))?.doc).toMatchObject({ club_name: ['Yoga'] });
    await writeRecords('Club', ['i'], [{ ...doc, club_name: 'Old' }], [], 4);
    expect(node.at('i').get(String(doc._id))?.doc).toMatchObject({ club_name: ['Yoga'] });
    await ClubModel.collection.deleteOne({ _id: doc._id });
    await syncRecords('Club', ['i'], [doc._id, new Types.ObjectId()], 6);
    expect(node.at('i').size).toBe(0);
    await expect(SearchFailureModel.countDocuments()).resolves.toBe(0);
  });

  it('keeps a refused record, waits longer each time and gives up after the last try', async () => {
    node.indexes.set('i', new Map());
    const doc = club('Bad');
    await insert(doc);
    node.refusals.set(String(doc._id), 400);
    await expect(syncRecords('Club', ['i'], [doc._id], 1)).resolves.toBe(1);
    await expect(SearchFailureModel.findOne().lean()).resolves.toMatchObject({ entity: 'Club', attempts: 0, error: 'mapper_parsing_exception: bad' });
    await expect(replayFailures(() => ['i'], new Date(0))).resolves.toBe(0);
    const now = new Date(Date.now() + 60_000);
    await expect(replayFailures(() => ['i'], now)).resolves.toBe(0);
    const waiting = await SearchFailureModel.findOne().lean();
    expect(waiting?.attempts).toBe(1);
    expect(waiting?.next_attempt_at.getTime()).toBe(now.getTime() + 60_000);
    await SearchFailureModel.updateMany({}, { $set: { attempts: MAX_ATTEMPTS, next_attempt_at: new Date(0) } });
    node.client.bulk.mockClear();
    await replayFailures(() => ['i']);
    expect(node.client.bulk).not.toHaveBeenCalled();
    await SearchFailureModel.updateMany({}, { $set: { attempts: 0 } });
    node.refusals.clear();
    await expect(replayFailures(() => ['i'])).resolves.toBe(1);
    await expect(SearchFailureModel.countDocuments()).resolves.toBe(0);
  });

  it('names a refusal without a reason by its status', async () => {
    node.indexes.set('i', new Map());
    const doc = club('Odd');
    await insert(doc);
    node.refusals.set(String(doc._id), 413);
    await syncRecords('Club', ['i'], [doc._id], 1);
    await expect(SearchFailureModel.findOne().lean()).resolves.toMatchObject({ error: '413: refused' });
  });

  it.each([403, 429, 503])('blames the node, not the record, for status %i', async (status) => {
    node.indexes.set('i', new Map());
    const doc = club('Fine');
    await insert(doc);
    node.refusals.set(String(doc._id), status);
    await expect(syncRecords('Club', ['i'], [doc._id], 1)).rejects.toThrow(`OpenSearch took no writes: ${status}`);
    await expect(SearchFailureModel.countDocuments()).resolves.toBe(0);
  });
});

describe('building indexes', () => {
  it('builds every loaded entity once and leaves a healthy one alone', async () => {
    await insert(club('A'), club('B'));
    await maintainIndexes();
    await expect(rowOf()).resolves.toMatchObject({ status: 'READY', indexed: 2, stored: 2, previous: null });
    await expect(rowOf('PodIdea')).resolves.toMatchObject({ status: 'READY', indexed: 0 });
    expect(PodIdeaModel.modelName).toBe('PodIdea');
    node.client.indices.create.mockClear();
    await maintainIndexes();
    expect(node.client.indices.create).not.toHaveBeenCalled();
  });

  it('checks an index not checked for six hours', async () => {
    await maintainIndexes();
    await SearchIndexModel.updateOne({ _id: 'Club' }, { $set: { checked_at: new Date(0) } });
    await maintainIndexes();
    expect((await rowOf())?.checked_at?.getTime()).toBeGreaterThan(Date.now() - 60_000);
    await SearchIndexModel.updateOne({ _id: 'Club' }, { $set: { checked_at: null } });
    await maintainIndexes();
    expect((await rowOf())?.checked_at).toBeInstanceOf(Date);
  });

  it('carries on after a restart, and starts over when a rebuild was asked for meanwhile', async () => {
    await insert(...Array.from({ length: 1_001 }, (_, i) => club(`Club ${i}`)));
    let steps = 0;
    await expect(buildIndex('Club', () => (steps += 1) < 2)).resolves.toBe(false);
    const paused = await rowOf();
    expect(paused).toMatchObject({ status: 'BUILDING', indexed: 1_000 });
    await loadTargets();
    expect(indexesOf('Club')).toEqual([paused?.building]);
    await buildIndex('Club');
    const first = await rowOf();
    expect(first).toMatchObject({ live: paused?.building, indexed: 1_001 });
    steps = 0;
    await requestRebuild(['Club']);
    await buildIndex('Club', () => (steps += 1) < 2);
    const second = (await rowOf())?.building as string;
    await requestRebuild(['Club']);
    await buildIndex('Club');
    expect(node.indexes.has(second)).toBe(false);
    await expect(rowOf()).resolves.toMatchObject({ previous: first?.live });
  });

  it('keeps one earlier index and deletes the one before', async () => {
    const live: string[] = [];
    const clock = jest.spyOn(Date, 'now');
    for (let i = 0; i < 3; i += 1) {
      clock.mockReturnValue(1_800_000_000_000 + i);
      await requestRebuild(['Club']);
      await buildIndex('Club');
      live.push((await rowOf())?.live as string);
    }
    clock.mockRestore();
    expect(live.map((name) => node.indexes.has(name))).toEqual([false, true, true]);
  });

  it('stops between entities when it is no longer the leader', async () => {
    await maintainIndexes(() => false);
    expect(indexesOf('NeverBuilt')).toEqual([]);
    await expect(SearchIndexModel.countDocuments()).resolves.toBe(0);
  });

  it('records why an index could not be built, and keeps a working one in use', async () => {
    node.client.indices.create.mockRejectedValue(new Error('disk full'));
    await maintainIndexes();
    await expect(rowOf()).resolves.toMatchObject({ status: 'FAILED', live: null, last_error: 'disk full' });
    node = fakeOpenSearch();
    jest.mocked(searchClient).mockReturnValue(node.client as never);
    await maintainIndexes();
    await requestRebuild(['Club']);
    node.client.indices.create.mockRejectedValue(new Error('disk full'));
    await maintainIndexes();
    await expect(rowOf()).resolves.toMatchObject({ status: 'READY', live: expect.any(String), last_error: 'disk full' });
  });
});

describe('rolling back', () => {
  it('puts the earlier index back with what it missed', async () => {
    await insert(club('A'));
    await buildIndex('Club');
    const first = (await rowOf())?.live;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1_900_000_000_000);
    await requestRebuild(['Club']);
    await buildIndex('Club');
    clock.mockRestore();
    await insert(club('B'));
    await requestRollback('Club');
    await maintainIndexes();
    const row = await rowOf();
    expect(row).toMatchObject({ live: first, rollback_requested: false });
    expect(node.at(first as string).size).toBe(2);
    expect(indexesOf('Club')).toEqual([first]);
  });

  it('refuses without an earlier index, or with one of another mapping', async () => {
    await buildIndex('Club');
    await requestRollback('Club');
    await expect(rollbackIndex('Club')).resolves.toBe(false);
    await SearchIndexModel.updateOne({ _id: 'Club' }, { $set: { previous: 'duncit-local-club-vother-1' } });
    await expect(rollbackIndex('Club')).resolves.toBe(false);
    await expect(rowOf()).resolves.toMatchObject({ rollback_requested: false });
    expect(canRollBack('Club', null)).toBe(false);
  });
});

describe('reconciling', () => {
  it('has nothing to compare before the first build', async () => {
    await expect(reconcile('Club')).resolves.toEqual({ stored: 0, indexed: 0, matched: false });
  });

  it('looks again before calling a late write drift, then asks for a rebuild', async () => {
    await insert(club('A'));
    await buildIndex('Club');
    await expect(reconcile('Club')).resolves.toMatchObject({ matched: true });
    node.at((await rowOf())?.live as string).clear();
    await expect(reconcile('Club')).resolves.toEqual({ stored: 1, indexed: 0, matched: false });
    await expect(rowOf()).resolves.toMatchObject({ rebuild_requested: true });
  }, 15_000);
});

describe('applying changes', () => {
  const change = (over: Record<string, unknown>) => ({ _id: 1, operationType: 'update', ns: { coll: ClubModel.collection.collectionName }, ...over });

  it('writes each record once per batch and skips what is not indexed', async () => {
    const doc = club('Yoga');
    await insert(doc);
    await buildIndex('Club');
    node.client.bulk.mockClear();
    const key = { documentKey: { _id: doc._id } };
    await applyChanges([
      change({ ...key, clusterTime: time(1_900_000_000) }),
      change({ ...key, clusterTime: time(1_900_000_001) }),
      change({ ...key }),
      change({ ...key, clusterTime: time(1), ns: { coll: 'unrelated' } }),
    ]);
    expect(node.client.bulk).toHaveBeenCalledTimes(1);
    expect(node.at((await rowOf())?.live as string).get(String(doc._id))?.version).toBe(versionOf(time(1_900_000_001)));
  });

  it('asks for a rebuild when a collection, or the whole database, was replaced', async () => {
    await maintainIndexes();
    await applyChanges([change({ operationType: 'drop' })]);
    await expect(rowOf()).resolves.toMatchObject({ rebuild_requested: true });
    await expect(rowOf('PodIdea')).resolves.toMatchObject({ rebuild_requested: false });
    await applyChanges([{ _id: 2, operationType: 'dropDatabase' }]);
    await expect(rowOf('PodIdea')).resolves.toMatchObject({ rebuild_requested: true });
  });
});

describe('following changes', () => {
  const source = (steps: (unknown | Error)[], resumeToken: unknown = { at: 1 }) => {
    const close = jest.fn(async () => undefined);
    const stream: ChangeSource = {
      resumeToken,
      close,
      tryNext: async () => {
        const step = steps.shift();
        if (step instanceof Error) throw step;
        return step ?? null;
      },
    };
    return { stream, close };
  };
  const times = (n: number) => {
    let left = n;
    return () => (left -= 1) >= 0;
  };

  it('saves the place it reached and says it is following', async () => {
    const { stream, close } = source([]);
    const onFollowing = jest.fn();
    await followChanges(times(3), onFollowing, async () => ({ stream, resumed: true }));
    expect(onFollowing).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    await expect(SearchSettingsModel.findById(SEARCH_SETTINGS_ID).lean()).resolves.toMatchObject({ resume_token: { at: 1 }, synced_at: expect.any(Date) });
  });

  it('rebuilds what it cannot know about when it starts from now', async () => {
    await buildIndex('Club');
    const { stream } = source([], null);
    await followChanges(times(2), undefined, async () => ({ stream, resumed: false }));
    await expect(rowOf()).resolves.toMatchObject({ rebuild_requested: true });
    await expect(SearchSettingsModel.countDocuments()).resolves.toBe(0);
  });

  it('writes a waiting batch, then keeps the token of the last one written', async () => {
    const doc = club('Yoga');
    await insert(doc);
    await buildIndex('Club');
    const live = (await rowOf())?.live as string;
    node.at(live).clear();
    const { stream } = source([{ _id: 1, operationType: 'insert', ns: { coll: ClubModel.collection.collectionName }, documentKey: { _id: doc._id }, clusterTime: time(1_900_000_000) }]);
    await followChanges(times(2), undefined, async () => ({ stream, resumed: true }));
    expect(node.at(live).size).toBe(1);
  });

  it('tries again after a failure, and forgets a place MongoDB no longer has', async () => {
    await SearchSettingsModel.create({ _id: SEARCH_SETTINGS_ID, resume_token: { old: true } });
    const lost = Object.assign(new Error('history lost'), { code: 286 });
    const { stream } = source([lost]);
    stream.close = jest.fn(async () => Promise.reject(new Error('already closed')));
    const open = jest.fn().mockResolvedValueOnce({ stream, resumed: true }).mockRejectedValueOnce(new Error('down'));
    await followChanges(times(3), undefined, open);
    expect(open).toHaveBeenCalledTimes(2);
    await expect(SearchSettingsModel.findById(SEARCH_SETTINGS_ID).lean()).resolves.toMatchObject({ resume_token: null });
  }, 10_000);

  it('opens the change stream where it stopped, or from now', async () => {
    const db = mongoose.connection.db as NonNullable<typeof mongoose.connection.db>;
    const watch = jest.spyOn(db, 'watch').mockImplementation(() => source([]).stream as never);
    await followChanges(times(2));
    await followChanges(times(2));
    expect(watch.mock.calls[0][1]).not.toHaveProperty('resumeAfter');
    expect(watch.mock.calls[1][1]).toMatchObject({ resumeAfter: { at: 1 } });
    watch.mockRestore();
  });

  it('waits for the database connection', async () => {
    const connection = jest.spyOn(mongoose, 'connection', 'get').mockReturnValue({ ...mongoose.connection, db: undefined } as never);
    const running = followChanges(times(1));
    await running;
    connection.mockRestore();
    await expect(SearchSettingsModel.countDocuments()).resolves.toBe(0);
  });
});

describe('starting search', () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('does nothing in tests or where there is no OpenSearch', () => {
    startSearch()();
    process.env.NODE_ENV = 'production';
    delete process.env.OPENSEARCH_URL;
    startSearch()();
    expect(isSchedulerLeader).not.toHaveBeenCalled();
  });

  it('leads: follows changes first, then builds; stops when told', async () => {
    process.env.NODE_ENV = 'production';
    const db = mongoose.connection.db as NonNullable<typeof mongoose.connection.db>;
    const watch = jest.spyOn(db, 'watch').mockImplementation(
      () => ({ resumeToken: { at: 1 }, tryNext: () => wait(20).then(() => null), close: async () => undefined }) as never
    );
    // The replay after the first build fails: the leader reports it and carries on.
    const replay = jest.spyOn(SearchFailureModel, 'find').mockImplementation(() => {
      throw new Error('database down');
    });
    const stop = startSearch();
    for (let i = 0; i < 100 && !replay.mock.calls.length; i += 1) await wait(50);
    stop();
    expect(replay).toHaveBeenCalled();
    await expect(rowOf()).resolves.toMatchObject({ status: 'READY' });
    await wait(100);
    replay.mockRestore();
    watch.mockRestore();
  }, 20_000);

  it('follows only the settings when another process leads', async () => {
    process.env.NODE_ENV = 'production';
    jest.mocked(isSchedulerLeader).mockReturnValue(false);
    await SearchIndexModel.create({ _id: 'Club', status: 'READY', live: 'x' });
    const stop = startSearch();
    for (let i = 0; i < 50 && !answersSearch('Club'); i += 1) await wait(20);
    stop();
    expect(answersSearch('Club')).toBe(true);
    expect(node.client.indices.create).not.toHaveBeenCalled();
  });

  it('survives a start that fails', async () => {
    process.env.NODE_ENV = 'production';
    const find = jest.spyOn(SearchIndexModel, 'find').mockImplementation(() => {
      throw new Error('database down');
    });
    const stop = startSearch();
    await wait(50);
    stop();
    expect(find).toHaveBeenCalled();
    find.mockRestore();
  });
});

describe('routing searches', () => {
  it('reads the switch and which indexes are ready, only where OpenSearch exists', async () => {
    delete process.env.OPENSEARCH_URL;
    await refreshSearchState();
    expect(searchMode()).toBe('MONGO');
    process.env.OPENSEARCH_URL = 'http://fake';
    await refreshSearchState();
    expect(searchMode()).toBe('OPENSEARCH');
    expect(searchSynonyms()).toEqual([]);
    await SearchSettingsModel.create({ _id: SEARCH_SETTINGS_ID, mode: 'MONGO', synonyms: [['a', 'b']] });
    await refreshSearchState();
    expect(searchMode()).toBe('MONGO');
    expect(searchSynonyms()).toEqual([['a', 'b']]);
  });

  const search = () => ClubModel.find({ club_name: /yoga/i }).lean();

  it('answers finds, counts, distincts and aggregates from the index', async () => {
    await insert(club('Lucknow Yoga'), club('Chess'));
    await buildIndex('Club');
    await expect(search()).resolves.toHaveLength(1);
    expect(node.client.search).not.toHaveBeenCalled();
    await refreshSearchState();
    await expect(search()).resolves.toHaveLength(1);
    await expect(ClubModel.countDocuments({ club_name: /yoga/i })).resolves.toBe(1);
    await expect(ClubModel.distinct('club_name', { club_name: /yoga/i })).resolves.toEqual(['Lucknow Yoga']);
    await expect(ClubModel.aggregate([{ $match: { club_name: /yoga/i } }])).resolves.toHaveLength(1);
    expect(node.client.search).toHaveBeenCalledTimes(1);
    await ClubModel.aggregate([{ $sort: { _id: 1 } }]);
    await ClubModel.aggregate([{ $match: { club_id: 'x' } }]);
    await ClubModel.find({ club_name: /yoga/i }).setOptions({ searchInMongo: true }).lean();
    expect(node.client.search).toHaveBeenCalledTimes(1);
  });

  it('finds records whose id is a word, not an ObjectId', async () => {
    node.client.search.mockResolvedValue({ body: { hits: { hits: [{ fields: { id: ['plain-key'] } }] } } });
    await SearchIndexModel.create({ _id: 'Club', status: 'READY', live: 'x' });
    await refreshSearchState();
    await expect(ClubModel.aggregate([{ $match: { club_name: /yoga/i } }])).resolves.toEqual([]);
    expect(node.client.search).toHaveBeenCalled();
  });

  it('counts a search of records nobody registered', async () => {
    await refreshSearchState();
    const Unlisted = mongoose.model('SearchTestUnlisted', new Schema({ note: String }));
    await Unlisted.find({ note: /disk/i }).lean();
    await search();
    expect(searchMetrics.snapshot().not_indexed).toEqual([{ name: 'SearchTestUnlisted.*', count: 1 }]);
  });
});

describe('comparing with MongoDB', () => {
  it('agrees on a healthy index and counts what a broken one misses or adds', async () => {
    await insert(club('Lucknow Yoga Circle'), club('Chess'), club('  '));
    await buildIndex('Club');
    const healthy = await compareSearch('Club', 5);
    expect(healthy).toMatchObject({ different: 0, missing: 0, extra: 0 });
    // Two names and three club ids; the blank name is nothing anybody could type.
    expect(healthy.compared).toBe(5);
    const live = node.at((await rowOf())?.live as string);
    live.clear();
    await expect(compareSearch('Club', 5)).resolves.toMatchObject({ compared: 5, different: 5, extra: 0 });
    await ClubModel.collection.deleteMany({});
    await expect(compareSearch('Club', 5)).resolves.toEqual({ compared: 0, different: 0, missing: 0, extra: 0, opensearch_ms: 0, mongo_ms: 0 });
  });
});
