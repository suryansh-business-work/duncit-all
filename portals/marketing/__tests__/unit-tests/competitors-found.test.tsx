import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { useApolloClient } from '@apollo/client/react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { addCandidateMock, candidatesMock, dismissCandidatesMock, makeBusiness, makeCandidate, makeSearch, searchesMock, startSearchMock, type Asked } from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
const userCtx = vi.hoisted(() => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.user }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify }));
const polls = vi.hoisted(() => [] as boolean[]);
vi.mock('../../src/pages/competitors/usePolling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/pages/competitors/usePolling')>();
  return {
    ...actual,
    usePolling: (running: boolean, start: (ms: number) => void, stop: () => void) => {
      polls.push(running);
      actual.usePolling(running, start, stop);
    },
  };
});

import FoundTab from '../../src/pages/competitors/list/FoundTab';
import SearchPanel from '../../src/pages/competitors/list/SearchPanel';
import { COMPETITOR_SEARCHES } from '../../src/pages/competitors/queries';

/** What a search of the internet found: nobody is tracked until a person adds them. */

/** Stands in for the next poll: the searches are read again. */
function PollNow() {
  const client = useApolloClient();
  return (
    <button type="button" onClick={() => client.refetchQueries({ include: [COMPETITOR_SEARCHES] })}>
      poll
    </button>
  );
}

const open = (mocks: MockedResponse[]) => renderWithProviders(<FoundTab business={makeBusiness()} />, { mocks });
const rows = async () => (await screen.findAllByTestId('table-row')).map((one) => within(one));

beforeEach(() => {
  vi.clearAllMocks();
  polls.length = 0;
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
});

describe('what was found', () => {
  it('is of the business that is shown, the closest first', async () => {
    const asked: Asked = [];
    open([searchesMock(), candidatesMock(undefined, { asked })]);
    await rows();
    expect(asked[0]).toMatchObject({ business_id: 'b1', query: { sort_by: 'fit_score', sort_dir: 'desc' } });
    expect(screen.getByRole('region', { name: 'Found online' })).toHaveAttribute('data-source', 'competitorCandidatesTable');
    expect(screen.getByPlaceholderText('Search results')).toBeInTheDocument();
  });

  it('says why each competes, how closely, and where it is, each place once', async () => {
    open([searchesMock(), candidatesMock()]);
    const [playo] = await rows();
    expect(playo.getByTestId('cell-name')).toHaveTextContent('Playo');
    expect(playo.getByTestId('cell-fit_score')).toHaveTextContent('88');
    expect(playo.getByTestId('cell-why')).toHaveTextContent('Sports games with strangers');
    expect(playo.getByTestId('cell-city')).toHaveTextContent('Bengaluru');
    expect(playo.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['playo.co', 'https://www.playo.co/'],
      ['instagram.com/playo', 'https://www.instagram.com/playo/'],
    ]);
    expect(playo.getByTestId('cell-status')).toHaveTextContent('New');
    expect(playo.getByTestId('cell-created_at')).toHaveTextContent('at 2026-11-30T06:00');
  });

  it('has a dash for one with no place, and never links what is not a web address', async () => {
    open([searchesMock(), candidatesMock([makeCandidate({ website: '', links: [], fit_score: null }), makeCandidate({ id: 'k2', name: 'Trap', website: 'javascript:alert(1)', links: [] })])]);
    const [playo, trap] = await rows();
    expect(within(playo.getByTestId('cell-website')).getByText('—')).toBeInTheDocument();
    expect(playo.getByTestId('cell-fit_score')).toHaveTextContent('Not measured');
    expect(trap.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says how to get some when there is none', async () => {
    open([searchesMock([]), candidatesMock([])]);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing found yet. Start a search above.');
  });
});

describe('the two answers', () => {
  it('Add tracks one, and the results are read again', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([searchesMock(), candidatesMock(undefined, { asked: listed }), addCandidateMock({ asked })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Playo' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Playo is now tracked', 'success'));
    expect(asked).toEqual([{ id: 'k1' }]);
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it('Dismiss takes one off', async () => {
    const asked: Asked = [];
    open([searchesMock(), candidatesMock(), dismissCandidatesMock({ asked })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss Playo' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Playo was dismissed', 'success'));
    expect(asked).toEqual([{ ids: ['k1'] }]);
  });

  it('a refusal says why, and nothing is read again', async () => {
    const listed: Asked = [];
    open([searchesMock(), candidatesMock(undefined, { asked: listed }), addCandidateMock({ failWith: 'Playo is already tracked' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Playo' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Playo is already tracked', 'error'));
    expect(listed).toHaveLength(1);
  });

  it('are offered as long as they change something', async () => {
    open([searchesMock(), candidatesMock([makeCandidate({ name: 'New' }), makeCandidate({ id: 'k2', name: 'Gone', status: 'DISMISSED' }), makeCandidate({ id: 'k3', name: 'Here', status: 'ADDED' })])]);
    const [fresh, dismissed, added] = await rows();
    expect(fresh.getAllByRole('button', { name: /^(Add|Dismiss)/ }).map((button) => button.getAttribute('aria-label'))).toEqual(['Add New', 'Dismiss New']);
    expect(dismissed.getAllByRole('button', { name: /^(Add|Dismiss)/ }).map((button) => button.getAttribute('aria-label'))).toEqual(['Add Gone']);
    expect(added.queryByRole('button', { name: /^(Add|Dismiss)/ })).not.toBeInTheDocument();
  });
});

describe('a search of the internet', () => {
  const onFinished = vi.fn();
  const panel = (mocks: MockedResponse[]) =>
    renderWithProviders(
      <>
        <SearchPanel businessId="b1" onFinished={onFinished} />
        <PollNow />
      </>,
      { mocks },
    );
  const form = () => within(screen.getByRole('form', { name: 'Search the internet for competitors' }));

  it('lists the last three, read out by themselves, with how each ended', async () => {
    const asked: Asked = [];
    panel([
      searchesMock(
        [makeSearch(), makeSearch({ id: 'q0', brief: '', status: 'FAILED', error: 'Serper is out of credits' }), makeSearch({ id: 'q2', brief: 'Pet cafes', status: 'RUNNING', created_at: null }), makeSearch({ id: 'q4', brief: 'The oldest' })],
        { asked },
      ),
    ]);
    const list = within(await screen.findByTestId('competitor-searches'));
    expect(await list.findByText('Sports meetups in Lucknow')).toBeInTheDocument();
    expect(list.getByText('at 2026-11-30T06:00 · 9 found, 4 new')).toBeInTheDocument();
    expect(list.getByText('General search')).toBeInTheDocument();
    expect(list.getByText('at 2026-11-30T06:00 · Serper is out of credits')).toBeInTheDocument();
    expect(list.getByText('Pet cafes')).toBeInTheDocument();
    expect(['Done', 'Failed', 'Searching'].map((status) => list.getByText(status).textContent)).toEqual(['Done', 'Failed', 'Searching']);
    expect(list.queryByText('The oldest')).not.toBeInTheDocument();
    expect(screen.getByTestId('competitor-searches')).toHaveAttribute('aria-live', 'polite');
    expect(asked).toEqual([{ business_id: 'b1' }]);
  });

  it('is started with what to look for, emptied, and shown as running', async () => {
    const asked: Asked = [];
    panel([searchesMock([], { times: 1 }), searchesMock([makeSearch({ status: 'RUNNING', brief: 'Pet cafes' })]), startSearchMock(undefined, { asked })]);
    const brief = form().getByRole('textbox', { name: 'What to look for (optional)' });
    fireEvent.change(brief, { target: { value: '  Pet cafes ' } });
    fireEvent.click(form().getByRole('button', { name: 'Search now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('The search has started. Results appear below.', 'success'));
    expect(asked).toEqual([{ business_id: 'b1', brief: 'Pet cafes' }]);
    expect(await screen.findByText('Searching')).toBeInTheDocument();
    await waitFor(() => expect(brief).toHaveValue(''));
    expect(brief).toBeDisabled();
    expect(polls.at(-1)).toBe(true);
  });

  it('keeps what was typed when it could not start', async () => {
    panel([searchesMock([]), startSearchMock(undefined, { failWith: 'A search is already running' })]);
    const brief = form().getByRole('textbox', { name: 'What to look for (optional)' });
    fireEvent.change(brief, { target: { value: 'Pet cafes' } });
    fireEvent.click(form().getByRole('button', { name: 'Search now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('A search is already running', 'error'));
    expect(brief).toHaveValue('Pet cafes');
  });

  it('is not started with more than the server takes', async () => {
    const asked: Asked = [];
    panel([searchesMock([]), startSearchMock(undefined, { asked })]);
    fireEvent.change(form().getByRole('textbox', { name: 'What to look for (optional)' }), { target: { value: 'x'.repeat(501) } });
    expect(await form().findByText('Keep it under 500 characters.')).toBeInTheDocument();
    fireEvent.click(form().getByRole('button', { name: 'Search now' }));
    await waitFor(() => expect(form().getByRole('textbox')).toHaveAttribute('aria-invalid', 'true'));
    expect(asked).toEqual([]);
  });

  it('once it has ended, the results are read again, once', async () => {
    panel([searchesMock([makeSearch({ status: 'RUNNING' })], { times: 1 }), searchesMock()]);
    expect(await screen.findByText('Searching')).toBeInTheDocument();
    expect(onFinished).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'poll' }));
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(polls.at(-1)).toBe(false);
  });

  it('that has long ended reads nothing again', async () => {
    panel([searchesMock()]);
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('is a manager’s: anyone else is told so, and still sees the searches', async () => {
    for (const user of [{ user_id: 'u1', roles: ['MARKETING_EDITOR'] }, null]) {
      userCtx.user = user;
      const { unmount } = panel([searchesMock()]);
      expect(await screen.findByText('Done')).toBeInTheDocument();
      expect(screen.getByText('A marketing manager can start a search.')).toBeInTheDocument();
      expect(screen.queryByRole('form')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('says why the searches could not be read', async () => {
    panel([searchesMock([], { failWith: 'The database is busy' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy');
  });
});
