import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { renderWithProviders } from '../testkit';
import type { SearchEngineComparison, SearchEngineIndex, SearchEngineOverview } from '../../src/pages/search-engine/queries';

type Doc = { definitions: Array<{ name?: { value: string } }> };
const nameOf = (doc: Doc) => doc.definitions[0]?.name?.value ?? '';

let state: { data?: { searchEngineOverview: SearchEngineOverview }; loading?: boolean; error?: Error } = {};
const refetch = vi.fn().mockResolvedValue({});
const mutate = vi.fn();
const query = vi.fn();

vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: () => ({ loading: false, refetch, ...state }),
  useApolloClient: () => ({
    mutate: ({ mutation, variables }: { mutation: Doc; variables: unknown }) => mutate(nameOf(mutation), variables),
    query: ({ query: doc, variables }: { query: Doc; variables: unknown }) => query(nameOf(doc), variables),
  }),
}));

import SearchEnginePage from '../../src/pages/search-engine';

const index = (entity: string, over: Partial<SearchEngineIndex> = {}): SearchEngineIndex => ({
  entity,
  state: 'READY',
  live: true,
  documents: 120,
  stored: 120,
  size_bytes: 2048,
  can_roll_back: true,
  waiting: false,
  built_at: '2026-12-28T10:00:00.000Z',
  checked_at: '2026-12-28T11:00:00.000Z',
  last_error: null,
  ...over,
});

const overview = (over: Partial<SearchEngineOverview> = {}): SearchEngineOverview => ({
  configured: true,
  mode: 'OPENSEARCH',
  cluster: { available: true, version: '3.10.1', status: 'green', heap_used_percent: 41, disk_used_percent: 35, disk_free_bytes: 1024 ** 3 },
  synced_at: '2026-12-28T11:59:55.000Z',
  sync_age_seconds: 5,
  metrics: {
    since: '2026-12-28T09:00:00.000Z',
    searches: 400,
    per_minute: 3.5,
    errors: 0,
    error_rate: 0,
    cache_hit_rate: 0.25,
    near_matches: 4,
    capped: 0,
    p50_ms: 6,
    p95_ms: 21.5,
    p99_ms: 48,
    zero_results: [{ name: 'Tutorial', count: 7 }],
    slow: [{ entity: 'MediaFile', ms: 312, at: '2026-12-28T11:30:00.000Z' }],
    not_indexed: [{ name: 'GiftCard.code', count: 2 }],
  },
  synonyms: [['football', 'soccer']],
  indexes: [index('Club'), index('Venue', { can_roll_back: false })],
  failures: [{ entity: 'Pod', records: 3, gave_up: 1, last_error: 'mapper_parsing_exception' }],
  ...over,
});

const show = (over?: Partial<SearchEngineOverview>) => {
  state = { data: { searchEngineOverview: overview(over) } };
  return renderWithProviders(
    <ConfirmProvider>
      <NotifyHost />
      <SearchEnginePage />
    </ConfirmProvider>,
  );
};

const rowOf = async (name: string) => (await screen.findByText(name)).closest('[role="row"], tr') as HTMLElement;
const press = async (name: string, inside?: HTMLElement) => fireEvent.click(await (inside ? within(inside) : screen).findByRole('button', { name }));

beforeEach(() => {
  state = {};
  refetch.mockClear();
  mutate.mockReset().mockResolvedValue({ data: {} });
  query.mockReset();
});

describe('what the page shows', () => {
  it('says how the node, the speed, the errors and the sync are', () => {
    show();
    expect(screen.getByTestId('search-node')).toHaveTextContent('Running');
    expect(screen.getByTestId('search-node')).toHaveTextContent('Version 3.10.1, green, 41% of its memory used, 1 GB of disk left');
    expect(screen.getByTestId('search-speed')).toHaveTextContent('21.5 ms');
    expect(screen.getByTestId('search-errors')).toHaveTextContent('0%');
    expect(screen.getByTestId('search-errors')).toHaveTextContent('25% answered from memory');
    expect(screen.getByTestId('search-sync')).toHaveTextContent('5 s ago');
  });

  it('says what an outage means, and that nothing has synced yet', () => {
    show({
      cluster: { available: false, version: null, status: null, heap_used_percent: null, disk_used_percent: null, disk_free_bytes: null },
      synced_at: null,
      sync_age_seconds: null,
    });
    expect(screen.getByTestId('search-node')).toHaveTextContent('Not answering');
    expect(screen.getByTestId('search-node')).toHaveTextContent('until you switch to MongoDB');
    expect(screen.getByTestId('search-sync')).toHaveTextContent('Never');
  });

  it('names the state of each index, the most urgent first', async () => {
    show({
      indexes: [
        index('Club'),
        index('Pod', { waiting: true }),
        index('Venue', { live: false }),
        index('User', { state: 'BUILDING', live: false }),
        index('Host', { state: 'FAILED', live: false, last_error: 'disk full', built_at: null }),
      ],
      failures: [],
    });
    expect(await rowOf('Club')).toHaveTextContent('In use');
    expect(await rowOf('Pod')).toHaveTextContent('Waiting');
    expect(await rowOf('Venue')).toHaveTextContent('MongoDB');
    expect(await rowOf('User')).toHaveTextContent('Building');
    expect(within(await rowOf('Host')).getByTitle('disk full')).toHaveTextContent('Failed');
  });

  it('lists refused records, slow searches, empty answers and fields nobody indexed', async () => {
    show();
    expect(await rowOf('mapper_parsing_exception')).toHaveTextContent('Pod');
    expect(await rowOf('MediaFile')).toHaveTextContent('312');
    expect(await rowOf('Tutorial')).toHaveTextContent('7');
    expect(await rowOf('GiftCard.code')).toHaveTextContent('2');
  });

  it('explains an environment without OpenSearch and offers nothing to press', () => {
    show({ configured: false });
    expect(screen.getByText('OpenSearch is not set up in this environment. Every search runs in MongoDB.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rebuild all' })).not.toBeInTheDocument();
  });

  it('shows it is loading, then a way to try again when it fails', async () => {
    state = { loading: true };
    const { unmount } = renderWithProviders(<ConfirmProvider><SearchEnginePage /></ConfirmProvider>);
    expect(screen.getByLabelText('Loading the search engine…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    unmount();
    state = { error: new Error('down') };
    renderWithProviders(<ConfirmProvider><SearchEnginePage /></ConfirmProvider>);
    await press('Try again');
    await press('Refresh');
    expect(refetch).toHaveBeenCalledTimes(2);
  });
});

describe('what the page changes', () => {
  it('sends searches to MongoDB only once that is agreed', async () => {
    show();
    await press('MongoDB');
    expect(await screen.findByText('Send every search to MongoDB?')).toBeInTheDocument();
    await press('Cancel');
    await waitFor(() => expect(screen.queryByText('Send every search to MongoDB?')).not.toBeInTheDocument());
    expect(mutate).not.toHaveBeenCalled();
    await press('MongoDB');
    fireEvent.click(await screen.findByRole('button', { name: 'Switch' }));
    await waitFor(() => expect(mutate).toHaveBeenCalledWith('SetSearchEngineMode', { mode: 'MONGO' }));
    expect(await screen.findByText('Saved. Every server follows within a few seconds.')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  it('warns while MongoDB answers, and switches back', async () => {
    show({ mode: 'MONGO' });
    expect(screen.getByText(/Searches run in MongoDB right now/)).toBeInTheDocument();
    await press('MongoDB');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await press('OpenSearch');
    expect(await screen.findByText('Send searches to OpenSearch?')).toBeInTheDocument();
    await press('Switch');
    await waitFor(() => expect(mutate).toHaveBeenCalledWith('SetSearchEngineMode', { mode: 'OPENSEARCH' }));
  });

  it('rebuilds one index or all of them', async () => {
    show();
    await press('Rebuild', await rowOf('Club'));
    await waitFor(() => expect(mutate).toHaveBeenCalledWith('RebuildSearchIndexes', { entities: ['Club'] }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rebuild all' })).toBeEnabled());
    await press('Rebuild all');
    await waitFor(() => expect(mutate).toHaveBeenLastCalledWith('RebuildSearchIndexes', { entities: null }));
  });

  it('puts an earlier index back only where there is one, once agreed', async () => {
    show();
    expect(within(await rowOf('Venue')).getByRole('button', { name: 'Roll back' })).toBeDisabled();
    await press('Roll back', await rowOf('Club'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Put the earlier Club index back?');
    await press('Cancel', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mutate).not.toHaveBeenCalled();
    await press('Roll back', await rowOf('Club'));
    await press('Roll back', await screen.findByRole('dialog'));
    await waitFor(() => expect(mutate).toHaveBeenCalledWith('RollBackSearchIndex', { entity: 'Club' }));
  });

  it('tells whether OpenSearch and MongoDB agree', async () => {
    const answer = (over: Partial<SearchEngineComparison>) => ({
      data: { searchEngineCompare: { entity: 'Club', compared: 20, different: 0, missing: 0, extra: 0, opensearch_ms: 4, mongo_ms: 90, ...over } },
    });
    show();
    query.mockResolvedValueOnce(answer({}));
    await press('Compare', await rowOf('Club'));
    expect(await screen.findByText('Club: 20 searches found the same records in both. OpenSearch 4 ms, MongoDB 90 ms.')).toBeInTheDocument();
    query.mockResolvedValueOnce(answer({ different: 2 }));
    await press('Compare', await rowOf('Club'));
    expect(await screen.findByText('Club: 2 of 20 searches found different records. Rebuild this index.')).toBeInTheDocument();
    query.mockResolvedValueOnce({ data: undefined });
    await press('Compare', await rowOf('Club'));
    await waitFor(() => expect(query).toHaveBeenCalledTimes(3));
  });

  it('tries refused records again, and says so when a change fails', async () => {
    mutate.mockRejectedValue(new Error('Access Denied'));
    show();
    await press('Try refused records again');
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(mutate).toHaveBeenCalledWith('RetrySearchFailures', {});
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('synonyms', () => {
  const type = (text: string) => fireEvent.change(screen.getByLabelText(/Words that mean the same/), { target: { value: text } });

  it('saves one group per line', async () => {
    show();
    expect(screen.getByLabelText(/Words that mean the same/)).toHaveValue('football, soccer');
    type('football, soccer, futsal\n\n gym ,  fitness ');
    await press('Save');
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith('SetSearchEngineSynonyms', { groups: [['football', 'soccer', 'futsal'], ['gym', 'fitness']] }),
    );
  });

  it.each([
    ['a word alone', 'football', 'Give every line at least two different words.'],
    ['one word twice', 'Yoga, yoga', 'Give every line at least two different words.'],
    ['too many words', Array.from({ length: 21 }, (_, i) => `w${i}`).join(','), 'Use at most 20 words on a line.'],
    ['a very long word', `yoga, ${'y'.repeat(61)}`, 'Keep every word to 60 characters or fewer.'],
    ['too many lines', Array.from({ length: 201 }, (_, i) => `a${i}, b${i}`).join('\n'), 'Use at most 200 lines.'],
  ])('refuses %s', async (_label, text, message) => {
    show();
    type(text);
    await press('Save');
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });
});
