import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import {
  businessesMock,
  candidatesMock,
  createCompetitorMock,
  deleteCompetitorMock,
  makeBusiness,
  makeCompetitorRow,
  searchesMock,
  seeTours,
  STORE,
  syncMock,
  trackedMock,
  trackedNothingMock,
  updateCompetitorMock,
  type Asked,
} from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));

import CompetitorsListPage from '../../src/pages/competitors/list';
import { POLL_MS } from '../../src/pages/competitors/usePolling';

/** Marketing › Competitors › All Competitors: who is tracked in a business. */

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

const open = (mocks: MockedResponse[], path = '/competitors/all') =>
  renderWithProviders(<div />, {
    mocks,
    initialEntries: [path],
    routes: (
      <>
        <Route
          path="/competitors/all"
          element={
            <>
              <CompetitorsListPage />
              <Where />
            </>
          }
        />
        <Route path="*" element={<Where />} />
      </>
    ),
  });

const row = async () => within(await screen.findByTestId('table-row'));
const menuOf = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Options for ${name}` }));
  return within(await screen.findByRole('menu'));
};
const press = async (name: string, item: string) => fireEvent.click((await menuOf(name)).getByRole('menuitem', { name: item }));

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
  userCtx.roles = ['MARKETING_MANAGER'];
  seeTours();
});

describe('the list', () => {
  it('is of the business that is shown, the highest score first', async () => {
    const asked: Asked = [];
    open([businessesMock(), trackedMock(undefined, { asked })], '/competitors/all?business=b2');
    await row();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ business_id: 'b2', query: { sort_by: 'last_score', sort_dir: 'desc', page: 1 } });
    expect(screen.getByRole('region', { name: 'All Competitors' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search competitors')).toBeInTheDocument();
    // Without it the grid offers no GET API, change log or bulk delete.
    expect(screen.getByRole('region', { name: 'All Competitors' })).toHaveAttribute('data-source', 'competitorsTable');
  });

  it('shows each one with its score, its businesses, its accounts and when it was read', async () => {
    open([businessesMock(), trackedMock([makeCompetitorRow({ business_ids: ['b1', 'b2', 'gone'], logo_url: 'https://cdn.duncit.com/misfits.png' })])]);
    const misfits = await row();
    expect(misfits.getByRole('link', { name: 'Misfits' })).toHaveAttribute('href', '/competitors/all/c1');
    expect(misfits.getByTestId('cell-last_score')).toHaveTextContent('61.5');
    expect(misfits.getByTestId('cell-businesses')).toHaveTextContent('Pods, Store');
    expect(misfits.getByTestId('cell-city')).toHaveTextContent('Gurugram');
    expect(misfits.getByTestId('cell-source_count')).toHaveTextContent('3');
    expect(misfits.getByTestId('cell-source_count')).not.toHaveTextContent('failing');
    expect(within(misfits.getByTestId('cell-status')).getAllByText('Active').length).toBeGreaterThan(0);
    expect(misfits.getByTestId('cell-last_synced_at')).toHaveTextContent('at 2026-11-30T06:00');
    // The picture says nothing the name does not: a screen reader passes over it.
    expect(misfits.getByTestId('cell-name').querySelector('img')).toHaveAttribute('alt', '');
  });

  it('says how many accounts fail, and that a score was not measured', async () => {
    open([businessesMock(), trackedMock([makeCompetitorRow({ failing_sources: 2, last_score: null, last_synced_at: null, status: 'PAUSED' })])]);
    const misfits = await row();
    expect(misfits.getByTestId('cell-source_count')).toHaveTextContent('3 (2 failing)');
    expect(misfits.getByTestId('cell-last_score')).toHaveTextContent('Not measured');
    expect(misfits.getByTestId('cell-last_synced_at')).toHaveTextContent('—');
    expect(misfits.getByTestId('cell-status')).toHaveTextContent('Paused');
    // No picture: the first letter stands for it.
    expect(within(misfits.getByTestId('cell-name')).getByText('M')).toBeInTheDocument();
  });

  it('says there is none yet', async () => {
    open([businessesMock(), trackedMock([])]);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No competitors tracked in this business yet.');
  });

  it('opens one from its row, and from its name without opening the row too', async () => {
    const { unmount } = open([businessesMock(), trackedMock()]);
    await row();
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    expect(await screen.findByTestId('where')).toHaveTextContent('/competitors/all/c1');
    unmount();
    open([businessesMock(), trackedMock()]);
    fireEvent.click((await row()).getByRole('link', { name: 'Misfits' }));
    expect(await screen.findByTestId('where')).toHaveTextContent('/competitors/all/c1');
  });

  it('has the tab the link names, and keeps it in the link', async () => {
    open([businessesMock(), trackedMock(), candidatesMock(), searchesMock()]);
    expect(await screen.findByRole('tab', { name: 'Tracked' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Tracked');
    fireEvent.click(screen.getByRole('tab', { name: 'Found online' }));
    expect(await screen.findByTestId('competitor-searches')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('selectedtab=found');
    expect(screen.queryByTestId('add-competitor')).not.toBeInTheDocument();
  });
});

describe('while one is being read', () => {
  const reading = makeCompetitorRow({ syncing: true });
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the list is asked again until it has been read, and no longer', async () => {
    const listed: Asked = [];
    open([businessesMock(), trackedMock([reading], { asked: listed, times: 2 }), trackedMock([makeCompetitorRow({ last_score: 80 })], { asked: listed })]);
    await row();
    expect(listed).toHaveLength(1);
    await wait(POLL_MS);
    await waitFor(() => expect(listed).toHaveLength(2));
    await wait(POLL_MS);
    await waitFor(() => expect(screen.getByTestId('cell-last_score')).toHaveTextContent('80'));
    expect(listed).toHaveLength(3);
    await wait(POLL_MS * 3);
    expect(listed).toHaveLength(3);
  });

  it('an answer that names nobody lists nobody, and is not asked again', async () => {
    const listed: Asked = [];
    open([businessesMock(), trackedNothingMock(listed)]);
    await waitFor(() => expect(listed).toHaveLength(1));
    await wait(POLL_MS * 3);
    expect(listed).toHaveLength(1);
    expect(screen.queryByTestId('table-row')).not.toBeInTheDocument();
    expect(screen.getByTestId('add-competitor')).toBeEnabled();
  });

  it('it is asked no more once the page is left', async () => {
    const listed: Asked = [];
    const { unmount } = open([businessesMock(), trackedMock([reading], { asked: listed })]);
    await row();
    unmount();
    await wait(POLL_MS * 3);
    expect(listed).toHaveLength(1);
  });

  it('nothing is asked again when none is being read', async () => {
    const listed: Asked = [];
    open([businessesMock(), trackedMock(undefined, { asked: listed })]);
    await row();
    await wait(POLL_MS * 3);
    expect(listed).toHaveLength(1);
  });
});

describe('a row’s menu', () => {
  it('reads one now, and reads the list again', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([businessesMock(), trackedMock(undefined, { asked: listed }), syncMock({ asked })]);
    await press('Misfits', 'Read now');
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Reading has started. New figures appear here as they come in.', 'success'));
    expect(asked).toEqual([{ id: 'c1' }]);
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it('cannot read one that is being read', async () => {
    open([businessesMock(), trackedMock([makeCompetitorRow({ syncing: true })])]);
    const menu = await menuOf('Misfits');
    expect(menu.getByRole('menuitem', { name: 'Reading…' })).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    ['ACTIVE', 'Pause', 'PAUSED'],
    ['ACTIVE', 'Archive', 'ARCHIVED'],
    ['PAUSED', 'Make active', 'ACTIVE'],
    ['PAUSED', 'Archive', 'ARCHIVED'],
    ['ARCHIVED', 'Make active', 'ACTIVE'],
  ] as const)('from %s: %s makes it %s', async (status, item, next) => {
    const asked: Asked = [];
    open([businessesMock(), trackedMock([makeCompetitorRow({ status })]), updateCompetitorMock(undefined, { asked })]);
    await press('Misfits', item);
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ id: 'c1', input: { status: next } }]);
  });

  it('offers only what changes something', async () => {
    const items = async (status: 'ACTIVE' | 'ARCHIVED') => {
      const { unmount } = open([businessesMock(), trackedMock([makeCompetitorRow({ status })])]);
      const names = (await menuOf('Misfits')).getAllByRole('menuitem').map((item) => item.textContent);
      unmount();
      return names;
    };
    expect(await items('ACTIVE')).toEqual(['Read now', 'Pause', 'Archive', 'Delete']);
    expect(await items('ARCHIVED')).toEqual(['Read now', 'Make active', 'Delete']);
  });

  it('keeps the list as it is when a change is refused', async () => {
    const listed: Asked = [];
    open([businessesMock(), trackedMock(undefined, { asked: listed }), updateCompetitorMock(undefined, { failWith: 'Access denied' })]);
    await press('Misfits', 'Pause');
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
    expect(listed).toHaveLength(1);
  });

  it('deletes one once that is confirmed, saying what goes with it', async () => {
    const asked: Asked = [];
    open([businessesMock(), trackedMock(), deleteCompetitorMock({ asked })]);
    await press('Misfits', 'Delete');
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Deleted', 'success'));
    expect(dialogs.confirm).toHaveBeenCalledExactlyOnceWith({
      title: 'Delete Misfits?',
      message: 'Everything read about this competitor is deleted with it. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    expect(asked).toEqual([{ id: 'c1' }]);
  });

  it('deletes nothing when that is not confirmed', async () => {
    const asked: Asked = [];
    dialogs.confirm.mockResolvedValue(false);
    open([businessesMock(), trackedMock(), deleteCompetitorMock({ asked })]);
    await press('Misfits', 'Delete');
    await waitFor(() => expect(dialogs.confirm).toHaveBeenCalledTimes(1));
    expect(asked).toEqual([]);
    expect(dialogs.notify).not.toHaveBeenCalled();
  });

  it('never offers deleting to an editor', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([businessesMock(), trackedMock()]);
    const menu = await menuOf('Misfits');
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Read now', 'Pause', 'Archive']);
  });
});

describe('Add competitor', () => {
  const dialog = async () => {
    fireEvent.click(await screen.findByTestId('add-competitor'));
    return within(await screen.findByRole('dialog', { name: 'Add competitor' }));
  };
  const type = (form: ReturnType<typeof within>, name: RegExp, value: string) => fireEvent.change(form.getByRole('textbox', { name }), { target: { value } });

  it('starts in the business that is shown, sends the links one by one, and reads the list again', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([businessesMock(), trackedMock(undefined, { asked: listed }), createCompetitorMock(undefined, { asked })], '/competitors/all?business=b2');
    const form = await dialog();
    expect(form.getByRole('form', { name: 'Competitor' })).toBeInTheDocument();
    expect(form.queryByRole('combobox', { name: /Status/ })).not.toBeInTheDocument();
    type(form, /^Name/, '  Misfits  ');
    type(form, /^City/, 'Gurugram');
    type(form, /^Links/, 'misfits.net.in\n\nhttps://www.instagram.com/misfits/');
    type(form, /^What it is/, 'Sports meetups');
    type(form, /^Our notes/, 'Strong');
    fireEvent.click(form.getByTestId('competitor-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Added. Its accounts are being read now.', 'success'));
    expect(asked).toEqual([
      {
        input: {
          name: 'Misfits',
          description: 'Sports meetups',
          notes: 'Strong',
          city: 'Gurugram',
          business_ids: ['b2'],
          status: 'ACTIVE',
          links: ['misfits.net.in', 'https://www.instagram.com/misfits/'],
        },
      },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it('may be in several businesses, and in at least one', async () => {
    const asked: Asked = [];
    open([businessesMock(), trackedMock(), createCompetitorMock(undefined, { asked })]);
    const form = await dialog();
    type(form, /^Name/, 'Misfits');
    fireEvent.mouseDown(form.getByRole('combobox', { name: /Businesses/ }));
    const options = within(await screen.findByRole('listbox'));
    fireEvent.click(options.getByRole('option', { name: 'Pods' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    fireEvent.click(form.getByTestId('competitor-submit'));
    expect(await form.findByText('Pick at least one business.')).toBeInTheDocument();
    expect(asked).toEqual([]);
    fireEvent.mouseDown(form.getByRole('combobox', { name: /Businesses/ }));
    const again = within(await screen.findByRole('listbox'));
    fireEvent.click(again.getByRole('option', { name: 'Store' }));
    fireEvent.click(again.getByRole('option', { name: 'Pods' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    fireEvent.click(form.getByTestId('competitor-submit'));
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]).toMatchObject({ input: { business_ids: ['b2', 'b1'] } });
  });

  it('says what is wrong beside the field, and sends nothing', async () => {
    const asked: Asked = [];
    open([businessesMock(), trackedMock(), createCompetitorMock(undefined, { asked })]);
    const form = await dialog();
    fireEvent.click(form.getByTestId('competitor-submit'));
    expect(await form.findByText('Give it a name of at least 2 characters.')).toBeInTheDocument();
    expect(form.getByRole('textbox', { name: /^Name/ })).toHaveAttribute('aria-invalid', 'true');
    type(form, /^Name/, 'Misfits');
    type(form, /^Links/, Array.from({ length: 26 }, (_unused, index) => `site${index}.in`).join('\n'));
    fireEvent.click(form.getByTestId('competitor-submit'));
    expect(await form.findByText('Add up to 25 links at a time.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('keeps what was typed when it is refused, and forgets it when it is cancelled', async () => {
    open([businessesMock([makeBusiness(), STORE]), trackedMock(), createCompetitorMock(undefined, { failWith: 'Misfits is already tracked' })]);
    const form = await dialog();
    type(form, /^Name/, 'Misfits');
    fireEvent.click(form.getByTestId('competitor-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Misfits is already tracked', 'error'));
    expect(form.getByRole('textbox', { name: /^Name/ })).toHaveValue('Misfits');
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await dialog()).getByRole('textbox', { name: /^Name/ })).toHaveValue('');
  });
});
