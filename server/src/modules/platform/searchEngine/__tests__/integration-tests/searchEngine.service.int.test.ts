import { ClubModel } from '@modules/clubs/club/club.model';
import { searchClient } from '@services/search/search.config';
import { buildIndex, requestRebuild } from '@services/search/search.indexer';
import { SEARCH_SETTINGS_ID, SearchFailureModel, SearchIndexModel, SearchSettingsModel } from '@services/search/search.model';
import { refreshSearchState, resetSearchState, searchMode } from '@services/search/search.state';
import { MAX_ATTEMPTS } from '@services/search/search.write';
import { fakeOpenSearch } from '@services/search/__tests__/integration-tests/fake-opensearch';
import { searchEngineService as service } from '../../searchEngine.service';

jest.mock('@services/search/search.config', () => ({ ...jest.requireActual('@services/search/search.config'), searchClient: jest.fn() }));

let node: ReturnType<typeof fakeOpenSearch>;
const saved = { ...process.env };

beforeEach(async () => {
  process.env.OPENSEARCH_URL = 'http://fake';
  node = fakeOpenSearch();
  jest.mocked(searchClient).mockReturnValue(node.client as never);
  resetSearchState();
  await ClubModel.collection.insertOne({ club_name: 'Lucknow Yoga', club_id: 'yoga' } as never);
});
afterEach(() => {
  process.env = { ...saved };
});

const failure = (record_id: string, attempts: number, error: string, at: number) => ({ entity: 'Club', record_id, attempts, error, next_attempt_at: new Date(at) });

describe('overview', () => {
  it('describes the node, the sync, every index and what was refused', async () => {
    await buildIndex('Club');
    await refreshSearchState();
    await SearchSettingsModel.create({ _id: SEARCH_SETTINGS_ID, synonyms: [['gym', 'fitness']], synced_at: new Date(Date.now() - 4_000) });
    await SearchFailureModel.create([failure('1', 0, 'older', 1_000), failure('2', MAX_ATTEMPTS, 'newer', 2_000)]);
    await SearchIndexModel.create({ _id: 'RemovedModel', status: 'READY', live: 'gone' });
    const overview = await service.overview();
    expect(overview).toMatchObject({
      configured: true,
      mode: 'OPENSEARCH',
      cluster: { available: true, version: '3.10.1', status: 'green', heap_used_percent: 41, disk_used_percent: 35, disk_free_bytes: 1000 },
      synonyms: [['gym', 'fitness']],
      failures: [{ entity: 'Club', records: 2, gave_up: 1, last_error: 'newer' }],
    });
    expect(overview.sync_age_seconds).toBeGreaterThanOrEqual(4);
    expect(overview.indexes).toEqual([
      expect.objectContaining({ entity: 'Club', state: 'READY', live: true, documents: 1, stored: 1, size_bytes: 2048, can_roll_back: false, waiting: false, last_error: null }),
    ]);
  });

  it('still opens while OpenSearch is down, and before anything was built', async () => {
    node.client.cluster.health.mockRejectedValue(new Error('down'));
    await SearchIndexModel.create({ _id: 'Club', status: 'BUILDING', indexed: 7, rollback_requested: true });
    const overview = await service.overview();
    expect(overview).toMatchObject({ cluster: { available: false, version: null }, synced_at: null, sync_age_seconds: null, mode: 'OPENSEARCH', synonyms: [] });
    expect(overview.indexes[0]).toMatchObject({ documents: 7, size_bytes: 0, live: false, waiting: true, built_at: null });
  });

  it('reads an index with no numbers yet as empty', async () => {
    await buildIndex('Club');
    const live = (await SearchIndexModel.findById('Club').lean())?.live as string;
    node.client.cat.indices.mockResolvedValue({ body: [{ index: live, 'docs.count': null, 'store.size': null }] } as never);
    expect((await service.overview()).indexes[0]).toMatchObject({ documents: 0, size_bytes: 0 });
  });

  it('asks nothing of a node that is not there', async () => {
    delete process.env.OPENSEARCH_URL;
    await expect(service.overview()).resolves.toMatchObject({ configured: false, cluster: { available: false } });
    expect(node.client.cluster.health).not.toHaveBeenCalled();
  });
});

describe('changes', () => {
  it('switches what answers searches, here at once', async () => {
    await service.setMode('MONGO');
    expect(searchMode()).toBe('MONGO');
    await service.setMode('OPENSEARCH');
    expect(searchMode()).toBe('OPENSEARCH');
  });

  it('refuses every change where there is no OpenSearch', async () => {
    delete process.env.OPENSEARCH_URL;
    const refused = { extensions: { code: 'SEARCH_NOT_CONFIGURED' } };
    await expect(service.setMode('OPENSEARCH')).rejects.toMatchObject(refused);
    await expect(service.rebuild()).rejects.toMatchObject(refused);
    await expect(service.rollBack('Club')).rejects.toMatchObject(refused);
    await expect(service.retryFailures()).rejects.toMatchObject(refused);
    await expect(service.compare('Club')).rejects.toMatchObject(refused);
  });

  it('saves clean synonym groups', async () => {
    await expect(service.setSynonyms([[' Football ', 'soccer', 'football', '']])).resolves.toEqual([['football', 'soccer']]);
    await expect(SearchSettingsModel.findById(SEARCH_SETTINGS_ID).lean()).resolves.toMatchObject({ synonyms: [['football', 'soccer']] });
  });

  it.each([
    ['one word', [['yoga', 'Yoga']], 'Synonym group 1 needs at least two different words.'],
    ['too many words', [Array.from({ length: 21 }, (_, i) => `w${i}`)], 'Synonym group 1 has more than 20 words.'],
    ['a long word', [['a', 'b'], ['a', 'x'.repeat(61)]], 'Synonym group 2 has a word longer than 60 characters.'],
    ['too many groups', Array.from({ length: 201 }, () => ['a', 'b']), 'At most 200 synonym groups are allowed.'],
  ])('refuses a synonym list with %s and saves nothing', async (_label, groups, message) => {
    await expect(service.setSynonyms(groups)).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
    await expect(SearchSettingsModel.countDocuments()).resolves.toBe(0);
  });

  it('asks for a rebuild of the named indexes, or all of them', async () => {
    await SearchIndexModel.create([{ _id: 'Club', status: 'READY' }]);
    await expect(service.rebuild(['Club', 'Club'])).resolves.toBe(1);
    await expect(SearchIndexModel.findById('Club').lean()).resolves.toMatchObject({ rebuild_requested: true });
    await expect(service.rebuild([])).resolves.toBe(1);
    await expect(service.rebuild(['Club', 'Nonsense', '__proto__'])).rejects.toThrow('Not a searchable record type: Nonsense, __proto__');
  });

  it('rolls back only to an index it can use', async () => {
    await buildIndex('Club');
    await expect(service.rollBack('Club')).rejects.toThrow('Club has no earlier index to go back to.');
    await requestRebuild(['Club']);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1_900_000_000_000);
    await buildIndex('Club');
    clock.mockRestore();
    await expect(service.rollBack('Club')).resolves.toBe(true);
    await expect(SearchIndexModel.findById('Club').lean()).resolves.toMatchObject({ rollback_requested: true });
    await expect(service.rollBack('Pod')).rejects.toThrow();
  });

  it('gives every refused record new tries', async () => {
    await SearchFailureModel.create([failure('1', MAX_ATTEMPTS, 'x', 4e12)]);
    await expect(service.retryFailures()).resolves.toBe(1);
    const row = await SearchFailureModel.findOne().lean();
    expect(row?.attempts).toBe(0);
    expect(row?.next_attempt_at.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('compares only an index that answers searches', async () => {
    await expect(service.compare('Club')).rejects.toThrow('Club is not answered by OpenSearch at the moment.');
    await buildIndex('Club');
    await refreshSearchState();
    await expect(service.compare('Club')).resolves.toMatchObject({ entity: 'Club', different: 0 });
  });
});
