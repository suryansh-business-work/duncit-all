import { searchClient } from '../../search.config';
import { MAX_MATCHES, clearMatchCache, exactQuery, matchIds, nearQuery } from '../../search.match';
import { searchMetrics } from '../../search.metrics';
import { searchSynonyms } from '../../search.state';

jest.mock('../../search.config', () => ({ ...jest.requireActual('../../search.config'), searchClient: jest.fn() }));
jest.mock('../../search.state', () => ({ searchSynonyms: jest.fn(() => []) }));

const search = jest.fn();
const hits = (ids: string[], sort?: unknown[]) => ({ body: { hits: { hits: ids.map((id) => ({ fields: { id: [id] }, sort })) } } });

beforeEach(() => {
  clearMatchCache();
  searchMetrics.reset();
  search.mockReset();
  jest.mocked(searchClient).mockReturnValue({ search } as never);
});

describe('queries', () => {
  it('takes wildcard characters as text', () => {
    expect(JSON.stringify(exactQuery(['a.b'], String.raw`50*?\x`))).toContain(JSON.stringify(String.raw`*50\*\?\\x*`));
  });

  it('adds the other words of a synonym group the search names, whole or as one of its words', () => {
    jest.mocked(searchSynonyms).mockReturnValue([['football', 'Soccer'], ['board games', 'chess'], ['gym', 'fitness']]);
    const asText = (term: string) => JSON.stringify(nearQuery(['name'], term));
    expect(asText('sunday football')).toContain('"Soccer"');
    expect(asText('Board Games')).toContain('"chess"');
    expect(asText('sunday football')).not.toContain('fitness');
  });
});

describe('matchIds', () => {
  it('asks for near spellings only when nothing holds the text, and only of catalogue records', async () => {
    search.mockResolvedValueOnce(hits([])).mockResolvedValueOnce(hits(['n1']));
    await expect(matchIds('Club', ['club_name'], 'yogaa')).resolves.toEqual(['n1']);
    expect(search.mock.calls[1][0].body.size).toBe(200);
    search.mockResolvedValue(hits([]));
    for (const [entity, term] of [['User', 'vermaa'], ['Club', 'ab'], ['Club', 'club 7']] as const) {
      search.mockClear();
      await expect(matchIds(entity, ['x'], term)).resolves.toEqual([]);
      expect(search).toHaveBeenCalledTimes(1);
    }
    expect(searchMetrics.snapshot()).toMatchObject({ near_matches: 1, searches: 4 });
  });

  it('reads further pages, and stops at the most a search may match', async () => {
    const full = hits(Array.from({ length: 10_000 }, (_, i) => String(i)), [1, 'x']);
    search.mockResolvedValueOnce(full).mockResolvedValueOnce(hits(['last']));
    await expect(matchIds('User', ['a'], 'as')).resolves.toHaveLength(10_001);
    expect(search.mock.calls[1][0].body.search_after).toEqual([1, 'x']);
    search.mockClear().mockResolvedValue(full);
    await expect(matchIds('User', ['a'], 'a')).resolves.toHaveLength(MAX_MATCHES);
    expect(search).toHaveBeenCalledTimes(5);
    expect(searchMetrics.snapshot().capped).toBe(1);
  });

  it('shares one answer between requests made together, for two seconds', async () => {
    search.mockResolvedValue(hits(['1']));
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await Promise.all([matchIds('Club', ['a'], 'yoga'), matchIds('Club', ['a'], 'yoga')]);
    expect(search).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_002_001);
    await matchIds('Club', ['a'], 'yoga');
    expect(search).toHaveBeenCalledTimes(2);
    now.mockRestore();
    expect(searchMetrics.snapshot().cache_hit_rate).toBeCloseTo(1 / 3);
  });

  it('forgets the oldest answer once it holds five hundred', async () => {
    search.mockResolvedValue(hits(['1']));
    for (let i = 0; i <= 500; i += 1) await matchIds('Club', ['a'], `term${i}`);
    search.mockClear();
    await matchIds('Club', ['a'], 'term500');
    expect(search).not.toHaveBeenCalled();
    await matchIds('Club', ['a'], 'term0');
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('says search is unavailable when OpenSearch does not answer, and asks again next time', async () => {
    search.mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.1'));
    await expect(matchIds('Club', ['a'], 'yoga')).rejects.toMatchObject({
      message: 'Search is not available right now. Please try again in a minute.',
      extensions: { code: 'SEARCH_UNAVAILABLE' },
    });
    search.mockResolvedValue({ body: { hits: { hits: [{}, { fields: { id: ['1'] } }] } } });
    await expect(matchIds('Club', ['a'], 'yoga')).resolves.toEqual(['1']);
    expect(searchMetrics.snapshot().errors).toBe(1);
  });
});
