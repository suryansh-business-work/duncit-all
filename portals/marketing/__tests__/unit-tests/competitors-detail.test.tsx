import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import type { ChartData } from 'chart.js';
import { renderWithProviders } from '../testkit';
import {
  businessesMock,
  detailMock,
  itemsMock,
  makeCompetitor,
  makeContext,
  makeDetail,
  makeItem,
  makeScore,
  makeSource,
  suggestionsMock,
  syncMock,
  updateCompetitorMock,
  type Asked,
} from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
vi.mock('react-chartjs-2', () => {
  const Chart = ({ data, 'aria-label': ariaLabel }: { data: ChartData; 'aria-label': string }) => (
    <div role="img" aria-label={ariaLabel} data-labels={JSON.stringify(data.labels)} data-series={JSON.stringify(data.datasets.map((set) => [set.label, set.data]))} />
  );
  return { Line: Chart, Bar: Chart };
});
const dates = vi.hoisted(() => ({
  formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}`,
  formatDate: (date: Date | string) => `on ${new Date(date).toISOString().slice(0, 10)}`,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates, formatDay: (day: string) => `day ${day}` }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));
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

import CompetitorDetailPage from '../../src/pages/competitors/detail';

/** One competitor: what it does, its score in each business, and what it posted. */

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

const page = (
  <>
    <CompetitorDetailPage />
    <Where />
  </>
);

const open = (mocks: MockedResponse[], path = '/competitors/all/c1') =>
  renderWithProviders(<div />, {
    mocks: [businessesMock(), ...mocks],
    initialEntries: [path],
    routes: (
      <>
        <Route path="/competitors/all/:competitorId" element={page} />
        <Route path="/bare" element={page} />
        <Route path="*" element={<Where />} />
      </>
    ),
  });

beforeEach(() => {
  vi.clearAllMocks();
  polls.length = 0;
});

describe('the page', () => {
  it('asks for the competitor of the link over 90 days, and is named after it', async () => {
    const asked: Asked = [];
    open([detailMock(undefined, { asked })]);
    expect(screen.getByRole('status', { name: 'Loading competitors' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Competitor' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Misfits' })).toBeInTheDocument();
    expect(screen.getByText('Last read at 2026-11-30T06:00')).toBeInTheDocument();
    expect(asked).toEqual([{ id: 'c1', days: 90 }]);
    expect(screen.queryByText('This competitor is not active, so it is not read or scored.')).not.toBeInTheDocument();
  });

  it('leads back to the list', async () => {
    open([detailMock()]);
    await screen.findByRole('heading', { level: 1, name: 'Misfits' });
    fireEvent.click(screen.getByTestId('back-header-back'));
    expect(await screen.findByTestId('where')).toHaveTextContent('/competitors/all');
  });

  it('says why it could not be read, and offers nothing to press', async () => {
    open([detailMock(undefined, { failWith: 'Competitor not found' })]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Competitor not found');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByText('Not read yet')).toBeInTheDocument();
  });

  it('asks for nobody in particular when the link names nobody', async () => {
    const asked: Asked = [];
    open([detailMock(undefined, { asked, failWith: 'Competitor not found' })], '/bare');
    await screen.findByTestId('query-guard-error');
    expect(asked).toEqual([{ id: '', days: 90 }]);
  });

  it.each(['PAUSED', 'ARCHIVED'] as const)('says one that is %s is not read or scored', async (status) => {
    open([detailMock(makeDetail({ competitor: makeCompetitor({ status, last_synced_at: null }) }))]);
    expect(await screen.findByText('This competitor is not active, so it is not read or scored.')).toBeInTheDocument();
    expect(screen.getByText('Not read yet')).toBeInTheDocument();
  });

  it('has its tabs, with how many accounts there are, and keeps the open one in the link', async () => {
    open([detailMock(makeDetail({ sources: [makeSource(), makeSource({ id: 'src2', kind: 'YOUTUBE' })] })), itemsMock(), suggestionsMock()]);
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual(['Overview', 'Accounts and links (2)', 'Posts and pages', 'Suggestions']);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Overview');
    fireEvent.click(screen.getByRole('tab', { name: 'Accounts and links (2)' }));
    expect(await screen.findAllByTestId('source-card')).toHaveLength(2);
    expect(screen.getByText('Every place this competitor is read from. Accounts its own site names are added by themselves.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Suggestions' }));
    expect(await screen.findByRole('region', { name: 'Action items' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('selectedtab=suggestions');
  });
});

describe('the overview', () => {
  it('shows its score in each business beside Duncit’s, dimension by dimension', async () => {
    open([detailMock(makeDetail({ scores: [makeScore(), makeScore({ business_id: 'b2', business_name: 'Store', overall: null, rank: null, coverage_pct: 0, own_score: null, dimensions: [] })] }))]);
    expect(await screen.findByText('Score in Pods')).toBeInTheDocument();
    expect(screen.getByText('Rank 1 of 5, 85.5% measured')).toBeInTheDocument();
    expect(screen.getAllByTestId('competitor-score').map((chip) => chip.textContent)).toEqual(['72', 'Not measured']);
    expect(screen.getAllByTestId('own-score').map((chip) => chip.textContent)).toEqual(['55.4', 'Not measured']);
    expect(screen.getByText('Score in Store')).toBeInTheDocument();
    expect(screen.getByText('Rank —, 0% measured')).toBeInTheDocument();
    // A bar is drawn only for what was measured.
    expect(screen.getAllByRole('progressbar').map((bar) => [bar.getAttribute('aria-label'), bar.getAttribute('aria-valuenow')])).toEqual([
      ['Reach', '90'],
      ['Engagement', '45'],
      ['Website', '10'],
    ]);
    expect(screen.getAllByText('Not measured')).toHaveLength(7);
  });

  it('says what the AI understood, and when', async () => {
    open([detailMock()]);
    const context = within(await screen.findByTestId('competitor-context'));
    expect(screen.getByText('Written at 2026-11-29T06:00')).toBeInTheDocument();
    for (const text of ['Runs weekly sports meetups.', 'Positioning', 'Play with strangers', 'Audience', 'People new to a city', 'Prices', '₹250 a game', 'Tone', 'Cheerful']) expect(context.getByText(text)).toBeInTheDocument();
    for (const [title, item] of [['Offers', 'First game free'], ['Content themes', 'Recap reels'], ['Recent moves', 'Opened in Noida'], ['Strengths', 'Regular venues'], ['Weaknesses', 'No pets']]) {
      expect(context.getByText(title)).toBeInTheDocument();
      expect(context.getByText(item)).toBeInTheDocument();
    }
    expect(context.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says why the AI could not write it last time, beside what it knew', async () => {
    open([detailMock(makeDetail({ competitor: makeCompetitor({ context: makeContext({ updated_at: null }), context_error: 'The AI is over its limit' }) }))]);
    const context = within(await screen.findByTestId('competitor-context'));
    expect(context.getByRole('alert')).toHaveTextContent('The last try failed: The AI is over its limit');
    expect(context.getByText('Runs weekly sports meetups.')).toBeInTheDocument();
    expect(screen.queryByText(/^Written/)).not.toBeInTheDocument();
  });

  it('before anything was written, says when it will be', async () => {
    open([detailMock(makeDetail({ competitor: makeCompetitor({ context: null }) }))]);
    expect(await screen.findByText('Nothing yet. It is written once its accounts have been read.')).toBeInTheDocument();
  });

  it('draws how its audience moved, or says nothing was read', async () => {
    const { unmount } = open([detailMock()]);
    const chart = await screen.findByRole('img', { name: 'Audience over 90 days' });
    expect(chart).toHaveAttribute('data-labels', JSON.stringify(['day 2026-11-29', 'day 2026-11-30']));
    expect(chart).toHaveAttribute('data-series', JSON.stringify([['Followers', [12000, 12400]]]));
    unmount();
    open([detailMock(makeDetail({ audience_trend: { days: ['2026-11-30'], followers: [null] } }))]);
    expect(await screen.findByText('Nothing has been read yet.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('has our own notes, or says there are none', async () => {
    const { unmount } = open([detailMock()]);
    expect(await screen.findByText('Strong in Gurugram')).toBeInTheDocument();
    expect(screen.getByText('Sports meetups')).toBeInTheDocument();
    expect(screen.queryByText('No notes yet.')).not.toBeInTheDocument();
    unmount();
    open([detailMock(makeDetail({ competitor: makeCompetitor({ notes: '', description: '' }) }))]);
    expect(await screen.findByText('No notes yet.')).toBeInTheDocument();
  });
});

describe('its posts and pages', () => {
  const tab = '/competitors/all/c1?selectedtab=content';

  it('are its own, the newest first', async () => {
    const asked: Asked = [];
    open([detailMock(), itemsMock(undefined, { asked })], tab);
    await screen.findByTestId('table-row');
    expect(asked[0]).toMatchObject({ competitor_id: 'c1', query: { sort_by: 'published_at', sort_dir: 'desc' } });
    expect(screen.getByRole('region', { name: 'Posts and pages' })).toHaveAttribute('data-source', 'competitorItemsTable');
    expect(screen.getByPlaceholderText('Search posts and pages')).toBeInTheDocument();
  });

  it('say what was read, where, and what it drew', async () => {
    open([detailMock(), itemsMock([makeItem({ title: 'Finals' }), makeItem({ id: 'i2', title: '', text: '', url: '', kind: 'MESSAGE', source_kind: 'WHATSAPP_GROUP', likes: null, comments: null, views: 9, published_at: null })])], tab);
    const [finals, message] = (await screen.findAllByTestId('table-row')).map((one) => within(one));
    expect(finals.getByTestId('cell-text')).toHaveTextContent('Finals: Sunday football recap');
    expect(finals.getByRole('link', { name: 'Finals' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    expect(finals.getByTestId('cell-source_kind')).toHaveTextContent('Instagram');
    expect(finals.getByTestId('cell-kind')).toHaveTextContent('Post');
    expect(finals.getByTestId('cell-likes')).toHaveTextContent('1,200');
    expect(finals.getByTestId('cell-comments')).toHaveTextContent('40');
    expect(finals.getByTestId('cell-views')).toHaveTextContent('—');
    expect(finals.getByTestId('cell-published_at')).toHaveTextContent('at 2026-11-28T06:00');
    expect(message.getByText('Untitled')).toBeInTheDocument();
    expect(message.queryByRole('link')).not.toBeInTheDocument();
    expect(message.getByTestId('cell-source_kind')).toHaveTextContent('WhatsApp group');
    expect(message.getByTestId('cell-kind')).toHaveTextContent('Message');
    expect(message.getByTestId('cell-likes')).toHaveTextContent('—');
    expect(message.getByTestId('cell-views')).toHaveTextContent('9');
    expect(message.getByTestId('cell-published_at')).toHaveTextContent('—');
  });

  it('say there are none yet', async () => {
    open([detailMock(), itemsMock([])], tab);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing has been read yet.');
  });
});

describe('Read now', () => {
  it('reads it, then shows it is being read', async () => {
    const asked: Asked = [];
    open([detailMock(undefined, { times: 1 }), detailMock(makeDetail({ competitor: makeCompetitor({ syncing: true }) })), syncMock({ asked })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Reading has started. New figures appear here as they come in.', 'success'));
    expect(asked).toEqual([{ id: 'c1' }]);
    expect(await screen.findByRole('button', { name: 'Reading…' })).toBeDisabled();
    await waitFor(() => expect(polls.at(-1)).toBe(true));
  });

  it('keeps what is on screen and says so when the figures could not be asked for again', async () => {
    open([detailMock(undefined, { times: 1 }), detailMock(undefined, { failWith: 'The server is busy' }), syncMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    expect(await screen.findByText('The server is busy')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Misfits' })).toBeInTheDocument();
  });

  it('says why it could not, and reads nothing again', async () => {
    const asked: Asked = [];
    open([detailMock(undefined, { asked }), syncMock({ failWith: 'Already reading' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Already reading', 'error'));
    expect(asked).toHaveLength(1);
    expect(polls).not.toContain(true);
  });
});

describe('Edit', () => {
  const edit = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    return within(await screen.findByRole('dialog', { name: 'Edit Misfits' }));
  };

  it('starts from what is saved, and sends what was changed', async () => {
    const asked: Asked = [];
    const read: Asked = [];
    open([detailMock(undefined, { asked: read }), updateCompetitorMock(makeCompetitor({ status: 'PAUSED' }), { asked })]);
    const form = await edit();
    expect(form.getByRole('textbox', { name: /^Name/ })).toHaveValue('Misfits');
    expect(form.getByRole('textbox', { name: /^Our notes/ })).toHaveValue('Strong in Gurugram');
    expect(form.getByRole('combobox', { name: /Businesses/ })).toHaveTextContent('Pods');
    // Links are added one by one later, under Accounts and links.
    expect(form.queryByRole('textbox', { name: /^Links/ })).not.toBeInTheDocument();
    fireEvent.change(form.getByRole('textbox', { name: /^City/ }), { target: { value: 'Noida' } });
    fireEvent.mouseDown(form.getByRole('combobox', { name: /Status/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Paused' }));
    fireEvent.click(form.getByTestId('competitor-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ id: 'c1', input: { name: 'Misfits', description: 'Sports meetups', notes: 'Strong in Gurugram', city: 'Noida', business_ids: ['b1'], status: 'PAUSED' } }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(read).toHaveLength(2));
  });

  it('may be closed without saving, and works before the businesses are known', async () => {
    renderWithProviders(<div />, {
      mocks: [businessesMock(undefined, { failWith: 'The database is busy' }), detailMock(makeDetail({ competitor: makeCompetitor({ business_ids: [] }) }))],
      initialEntries: ['/competitors/all/c1'],
      routes: <Route path="/competitors/all/:competitorId" element={page} />,
    });
    const form = await edit();
    fireEvent.click(form.getByTestId('competitor-submit'));
    expect(await form.findByText('Pick at least one business.')).toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(dialogs.notify).not.toHaveBeenCalled();
  });
});
