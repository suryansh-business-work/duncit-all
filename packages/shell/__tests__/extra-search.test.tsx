/**
 * A console's own section in the header search: it answers on its own, sits
 * above the pages and records, and says when it failed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GlobalSearchDialog } from '../src/chrome/global-search/GlobalSearchDialog';
import { SearchExtraProvider, type SearchExtraSource } from '../src/chrome/global-search/search-extra';
import { GLOBAL_SEARCH } from '../src/chrome/global-search/queries';
import { MY_PORTAL_ACCESS } from '../src/chrome/jump-to-portal/queries';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router', () => ({ useNavigate: () => navigate }));

const access = { request: { query: MY_PORTAL_ACCESS }, result: { data: { myPortalAccess: [] } } };

const noRecords = (query: string) => ({
  request: { query: GLOBAL_SEARCH, variables: { query, per_group: 5 } },
  result: { data: { globalSearch: { __typename: 'GlobalSearchResult', text: query, groups: [], searched: 40, skipped: 0, failed: 0 } } },
});

const hits = [
  { id: 'v1', title: 'Making a call', subtitle: 'Calling basics', thumbnailUrl: 'https://img.test/a.jpg', meta: '1:05', path: '/watch/v1' },
  { id: 'v2', title: 'Ending a call', thumbnailUrl: null, path: '/watch/v2' },
];

const sourceWith = (search: SearchExtraSource['search']): SearchExtraSource => ({
  id: 'videos',
  heading: 'Videos',
  failedMessage: 'We could not search the videos.',
  search,
});

const mount = (source: SearchExtraSource, records: ReturnType<typeof noRecords>[] = []) => {
  const onClose = vi.fn();
  const view = render(
    <MockedProvider mocks={[access, ...records]}>
      <SearchExtraProvider value={source}>
        <GlobalSearchDialog open onClose={onClose} items={[{ label: 'Call reports', to: '/reports' }]} currentPortal="learning" />
      </SearchExtraProvider>
    </MockedProvider>,
  );
  return { ...view, onClose };
};

const type = (value: string) => fireEvent.change(screen.getByTestId('global-search-input'), { target: { value } });

beforeEach(() => navigate.mockClear());

describe('the console’s own search section', () => {
  it('shows its rows above the pages, with picture and length, and opens the one chosen', async () => {
    const search = vi.fn().mockResolvedValue(hits);
    const { onClose } = mount(sourceWith(search));

    type('call');

    expect(await screen.findByText('Making a call')).toBeInTheDocument();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('call');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent('Making a call');
    expect(options[0]).toHaveTextContent('Calling basics');
    expect(options[0]).toHaveTextContent('1:05');
    expect(options[1]).toHaveTextContent('Ending a call');
    expect(screen.getByTestId('result-thumbnail')).toHaveAttribute('src', 'https://img.test/a.jpg');
    // A new list moves the highlight back to its first row in an effect. Let that run before
    // the arrow key, or on a slow machine it runs after it and undoes the move.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    fireEvent.keyDown(screen.getByTestId('global-search-input'), { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(options[0]);

    expect(navigate).toHaveBeenCalledWith('/watch/v1');
    expect(onClose).toHaveBeenCalled();
  });

  it('asks nothing for a single letter, and says it is working until its answer is in', async () => {
    let answer: (rows: typeof hits) => void = () => undefined;
    const search = vi.fn().mockImplementation(() => new Promise<typeof hits>((resolve) => (answer = resolve)));
    mount(sourceWith(search), [noRecords('zz')]);

    type('z');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(search).not.toHaveBeenCalled();

    type('zz');
    await waitFor(() => expect(search).toHaveBeenCalledWith('zz'));
    // The other records answered with nothing, but the console's own search has not: still working, not "no results".
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(screen.queryByText(/Nothing found/)).toBeNull();
    await act(async () => answer([]));
    expect(await screen.findByText(/Nothing found/)).toBeInTheDocument();
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('drops an answer that arrives after the words changed', async () => {
    const resolvers: ((rows: typeof hits) => void)[] = [];
    const rejecters: ((error: Error) => void)[] = [];
    const search = vi.fn().mockImplementation(
      () =>
        new Promise<typeof hits>((resolve, reject) => {
          resolvers.push(resolve);
          rejecters.push(reject);
        }),
    );
    mount(sourceWith(search));

    type('call');
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    type('dial');
    await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    type('ring');
    await waitFor(() => expect(search).toHaveBeenCalledTimes(3));
    await act(async () => {
      resolvers[0](hits);
      rejecters[1](new Error('late'));
    });

    expect(screen.queryByText('Making a call')).toBeNull();
    expect(screen.queryByText('We could not search the videos.')).toBeNull();
  });

  it('says it failed and searches again on Retry', async () => {
    const search = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(hits);
    mount(sourceWith(search));

    type('call');
    expect(await screen.findByText('We could not search the videos.')).toBeInTheDocument();
    // The records search can fail on its own line too; press the one for the videos.
    const line = screen.getByText('We could not search the videos.').closest('[data-testid="global-search-error"]') as HTMLElement;
    fireEvent.click(within(line).getByRole('button', { name: /retry|try again/i }));

    expect(await screen.findByText('Making a call')).toBeInTheDocument();
    expect(search).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('We could not search the videos.')).toBeNull();
  });
});
