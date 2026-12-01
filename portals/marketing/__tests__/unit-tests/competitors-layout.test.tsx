import type { JSX } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import {
  businessesMock,
  candidatesMock,
  comparisonMock,
  dashboardMock,
  detailMock,
  makeBusiness,
  searchesMock,
  seeTours,
  settingsMock,
  STORE,
  suggestionsMock,
  trackedMock,
  type Asked,
} from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
vi.mock('react-chartjs-2', () => ({ Line: () => <div role="img" />, Bar: () => <div role="img" /> }));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | undefined }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.roles ? { user_id: 'u1', roles: userCtx.roles } : null }),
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

import CompetitorsLayout from '../../src/pages/competitors/CompetitorsLayout';
import { competitorRoutes } from '../../src/pages/competitors/routes';
import { useBusinesses } from '../../src/pages/competitors/useBusinesses';

/** The frame of every Competitors page: which business it is on, and what it says while there is none to show. */

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

function Page({ needsBusiness }: Readonly<{ needsBusiness?: boolean }>) {
  const state = useBusinesses();
  return (
    <>
      <CompetitorsLayout id="list" title="All" subtitle="Who is tracked" summary="What this is for" steps={['Add one']} tour={[]} state={state} needsBusiness={needsBusiness} actions={<button type="button">Read now</button>}>
        <p>{`On ${state.business?.name ?? 'nothing'}`}</p>
      </CompetitorsLayout>
      <Where />
    </>
  );
}

const open = (mocks: MockedResponse[], path = '/competitors/all', needsBusiness?: boolean) => renderWithProviders(<Page needsBusiness={needsBusiness} />, { mocks, initialEntries: [path] });

beforeEach(() => {
  vi.clearAllMocks();
  polls.length = 0;
  userCtx.roles = ['MARKETING_MANAGER'];
  seeTours();
});

describe('the business a page is on', () => {
  it('is loading, then the first active one, with its actions beside the picker', async () => {
    open([businessesMock([makeBusiness({ id: 'b0', name: 'Old', is_active: false }), makeBusiness(), STORE])]);
    expect(screen.getByRole('progressbar', { name: 'Loading competitors' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'All' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read now' })).not.toBeInTheDocument();
    expect(await screen.findByText('On Pods')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Business' })).toHaveTextContent('Pods');
    expect(screen.getByRole('button', { name: 'Read now' })).toBeInTheDocument();
    expect(screen.queryByTestId('competitors-loading')).not.toBeInTheDocument();
  });

  it('is the one the link names', async () => {
    open([businessesMock()], '/competitors/all?business=b2');
    expect(await screen.findByText('On Store')).toBeInTheDocument();
  });

  it('falls back when the link names one that is gone, and to a paused one when none is active', async () => {
    const { unmount } = open([businessesMock()], '/competitors/all?business=gone');
    expect(await screen.findByText('On Pods')).toBeInTheDocument();
    unmount();
    open([businessesMock([makeBusiness({ name: 'Paused one', is_active: false })])]);
    expect(await screen.findByText('On Paused one')).toBeInTheDocument();
  });

  it('is kept in the link when another is picked, with the rest of the link', async () => {
    open([businessesMock()], '/competitors/all?selectedtab=found');
    await screen.findByText('On Pods');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Business' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Store' }));
    expect(await screen.findByText('On Store')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/competitors/all?selectedtab=found&business=b2');
  });

  it('asks again only while a business is being read or compared', async () => {
    const { unmount } = open([businessesMock()]);
    await screen.findByText('On Pods');
    expect(polls).not.toContain(true);
    unmount();
    const reading = open([businessesMock([makeBusiness({ syncing: true })])]);
    await screen.findByText('On Pods');
    expect(polls.at(-1)).toBe(true);
    reading.unmount();
    polls.length = 0;
    open([businessesMock([makeBusiness(), { ...STORE, comparing: true }])]);
    await screen.findByText('On Pods');
    expect(polls.at(-1)).toBe(true);
  });
});

describe('when there is nothing to show', () => {
  it('a manager is told to add the first business, and where', async () => {
    open([businessesMock([])]);
    const empty = within(await screen.findByTestId('no-business'));
    expect(empty.getByText('No business yet')).toBeInTheDocument();
    expect(empty.getByText('Add one of Duncit’s businesses, then the competitors it has.')).toBeInTheDocument();
    expect(empty.getByRole('link', { name: 'Add business' })).toHaveAttribute('href', '/competitors/settings?selectedtab=businesses');
    expect(screen.queryByTestId('business-picker')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read now' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^On /)).not.toBeInTheDocument();
  });

  it.each([[['MARKETING_EDITOR']], [undefined]])('anyone else is told whom to ask (%s)', async (roles) => {
    userCtx.roles = roles;
    open([businessesMock([])]);
    const empty = within(await screen.findByTestId('no-business'));
    expect(empty.getByText('Ask a marketing manager to add the first business in Competitors › Settings.')).toBeInTheDocument();
    expect(empty.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says why they could not be read, never that there are none, and tries again', async () => {
    const asked: Asked = [];
    open([businessesMock([], { failWith: 'The database is busy', times: 1, asked }), businessesMock(undefined, { asked })]);
    expect(await screen.findByTestId('competitors-error')).toHaveTextContent('The database is busy');
    expect(screen.queryByTestId('no-business')).not.toBeInTheDocument();
    expect(screen.queryByText(/^On /)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('On Pods')).toBeInTheDocument();
    expect(screen.queryByTestId('competitors-error')).not.toBeInTheDocument();
    expect(asked).toHaveLength(2);
  });

  it('a page that needs no business is drawn at once, without a picker', async () => {
    open([businessesMock([])], '/competitors/settings', false);
    expect(screen.getByText('On nothing')).toBeInTheDocument();
    expect(screen.queryByTestId('competitors-loading')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('no-business')).not.toBeInTheDocument());
    expect(screen.queryByTestId('business-picker')).not.toBeInTheDocument();
  });
});

describe('the routes', () => {
  const authed = (element: JSX.Element) => <div data-testid="signed-in">{element}</div>;
  const everything = [businessesMock(), dashboardMock(), trackedMock(), detailMock(), comparisonMock(), suggestionsMock(), settingsMock(), candidatesMock(), searchesMock()];
  const go = (path: string) =>
    renderWithProviders(<div />, {
      mocks: everything,
      initialEntries: [path],
      routes: (
        <>
          {competitorRoutes(authed)}
          <Route path="*" element={<p>Nowhere</p>} />
        </>
      ),
    });

  it.each([
    ['/competitors', 'Competitors'],
    ['/competitors/all', 'All Competitors'],
    ['/competitors/all/c1', 'Misfits'],
    ['/competitors/analysis', 'Competitors vs Duncit'],
    ['/competitors/suggestions', 'Suggestions'],
    ['/competitors/settings', 'Competitor Settings'],
  ])('%s is %s, behind the sign-in', async (path, title) => {
    go(path);
    expect(await within(await screen.findByTestId('signed-in')).findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });
});

describe('a first visit', () => {
  it.each([
    ['/competitors', ['Pick a business', 'Your score in every business']],
    ['/competitors/all', ['Tracked and found', 'Pick a business']],
    ['/competitors/analysis', ['Pick a business', 'Side by side']],
    ['/competitors/suggestions', ['Pick a business', 'What to do']],
    ['/competitors/settings', ['Everything that runs by itself']],
  ])('%s is walked through once, and can be walked through again', async (path, steps) => {
    localStorage.clear();
    renderWithProviders(<div />, { mocks: [businessesMock(), dashboardMock(), trackedMock(), comparisonMock(), suggestionsMock(), settingsMock()], initialEntries: [path], routes: competitorRoutes((element) => element) });
    for (const [index, step] of steps.entries()) {
      expect(await screen.findByRole('dialog', { name: step })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: index === steps.length - 1 ? 'Done' : 'Next' }));
    }
    expect(screen.queryByTestId('portal-tour')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('page-intro')).getByRole('button', { name: 'Start tour' }));
    expect(screen.getByRole('dialog', { name: steps[0] })).toBeInTheDocument();
  });
});
