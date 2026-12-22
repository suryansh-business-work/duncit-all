import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { storeChecklist } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import StoreStatusPage from '../../src/pages/mobile-apps/status';
import { versionLabel } from '../../src/pages/mobile-apps/status/statusColumns';

/** Tech › Mobile Applications › Status: every application on Android and iOS, read from the stores. */

type Row = Parameters<typeof versionLabel>[0];
const blocker = (key: string, detail = `${key} is missing.`, fix = `Fix ${key}.`) => ({ __typename: 'ReleaseCheck' as const, key, status: 'BLOCK' as const, detail, fix });
const row = (over: Partial<Row> = {}): Row =>
  ({
    __typename: 'StoreStatusRow',
    app: 'CRM',
    app_name: 'Duncit CRM',
    platform: 'IOS',
    store: 'APP_STORE',
    configured: true,
    version: '1.1.0',
    build_number: '42',
    state: 'IN_REVIEW',
    store_state: 'IN_REVIEW',
    rollout_pct: null,
    live_version: '1.0.0',
    last_submit_at: '2026-12-20T10:00:00.000Z',
    availability: 'INDIA',
    blockers: [],
    warning_count: 0,
    error: '',
    fetched_at: '2026-12-22T09:00:00.000Z',
    ...over,
  }) as Row;
const refetch = vi.fn(() => Promise.resolve({}));
const seed = (rows: Row[] | undefined, extra: Record<string, unknown> = {}) => {
  ops.q.StoreStatusTable = { data: rows ? { storeStatusTable: rows } : undefined, refetch, ...extra };
};
const rowOf = async (name: string) => (await screen.findByText(name)).closest('[role="row"]') as HTMLElement;

beforeEach(() => {
  resetOps();
  refetch.mockClear();
});

describe('versionLabel', () => {
  it('names the version with its build, the version alone, or says there is none', () => {
    expect(versionLabel(row(), 'None')).toBe('1.1.0 (42)');
    expect(versionLabel(row({ build_number: '' }), 'None')).toBe('1.1.0');
    expect(versionLabel(row({ version: '' }), 'None')).toBe('None');
  });
});

describe('the status table', () => {
  it('shows each application and platform with its version, store state, live version, last send and where it is sold', async () => {
    seed([row(), row({ app: 'DUNCIT', app_name: 'Duncit', platform: 'ANDROID', store: 'GOOGLE_PLAY', state: 'RELEASED', store_state: 'LIVE', version: '1.88.0', build_number: '', availability: 'GLOBAL', live_version: '1.88.0', last_submit_at: null })]);
    renderWithProviders(<StoreStatusPage />);
    expect(screen.getByRole('heading', { name: 'Release status' })).toBeInTheDocument();
    const crm = await rowOf('Duncit CRM');
    expect(crm).toHaveTextContent('iOS');
    expect(crm).toHaveTextContent('1.1.0 (42)');
    expect(within(crm).getByText('In review')).toBeInTheDocument();
    expect(crm).toHaveTextContent('1.0.0');
    expect(crm).toHaveTextContent('India only');
    expect(within(crm).getByText('Ready to release')).toBeInTheDocument();
    const duncit = await rowOf('Duncit');
    expect(duncit).toHaveTextContent('Android');
    expect(within(duncit).getByText('Released')).toBeInTheDocument();
    expect(duncit).toHaveTextContent('Global');
    expect(ops.queryVars.StoreStatusTable).toBeUndefined();
  });

  it('names the first blockers, folds the rest into a count, and keeps the exact fix in the hint', async () => {
    seed([row({ blockers: [blocker('ios_icon'), blocker('ios_screens'), blocker('ios_privacy'), blocker('something_new')] })]);
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    expect(within(crm).getByText('App icon')).toBeInTheDocument();
    expect(within(crm).getByText('+2 more')).toBeInTheDocument();
    expect(within(crm).queryByText('Ready to release')).not.toBeInTheDocument();
    expect(within(crm).getByText('App icon').closest('[aria-label]')).toHaveAttribute('aria-label', 'ios_icon is missing. Fix ios_icon.');
  });

  it('names a blocker the portal has no copy for as needing attention, and shows no count when all fit', async () => {
    seed([row({ blockers: [blocker('something_new')] })]);
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    expect(within(crm).getByText('Needs attention')).toBeInTheDocument();
    expect(within(crm).queryByText(/more$/)).not.toBeInTheDocument();
  });

  it('says why a row could not be read instead of looking ready', async () => {
    seed([row({ blockers: [], error: 'App Store Connect refused the key.', state: null, store_state: '', version: '', build_number: '', last_submit_at: null })]);
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    expect(crm).toHaveTextContent('App Store Connect refused the key.');
    expect(within(crm).queryByText('Ready to release')).not.toBeInTheDocument();
    expect(crm).toHaveTextContent('No release listed');
  });

  it('says a store is not configured when it has no release because nothing is connected', async () => {
    seed([row({ configured: false, state: null, store_state: '', version: '', build_number: '', live_version: '', availability: '' })]);
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    expect(crm).toHaveTextContent('Not configured');
  });

  it('keeps the blockers and the reason together when the store could be read but the check could not', async () => {
    seed([row({ blockers: [blocker('ios_icon')], error: 'ASC down' })]);
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    expect(within(crm).getByText('App icon')).toBeInTheDocument();
  });

  it('searches by application, version and live version, and shows a state with no colour of its own plainly', async () => {
    seed([row({ state: 'DRAFT', store_state: 'PREPARE_FOR_SUBMISSION' }), row({ app: 'DUNCIT', app_name: 'Duncit', version: '9.9.9', live_version: '8.8.8' })]);
    renderWithProviders(<StoreStatusPage />);
    const draft = await rowOf('Duncit CRM');
    expect(within(draft).getByText('Draft')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Search application or version'), { target: { value: '8.8.8' } });
    await waitFor(() => expect(screen.queryByText('Duncit CRM')).not.toBeInTheDocument());
    expect(screen.getByText('Duncit')).toBeInTheDocument();
  });

  it('reads the stores again on Refresh, asking the server to skip its five-minute copy', async () => {
    seed([row()]);
    renderWithProviders(<StoreStatusPage />);
    await rowOf('Duncit CRM');
    fireEvent.click(screen.getByRole('button', { name: 'Read Google Play and App Store Connect again' }));
    expect(refetch).toHaveBeenCalledWith({ refresh: true });
  });

  it('cannot be refreshed while it is already reading', async () => {
    seed([row()], { loading: true });
    renderWithProviders(<StoreStatusPage />);
    await rowOf('Duncit CRM');
    expect(screen.getByRole('button', { name: 'Read Google Play and App Store Connect again' })).toBeDisabled();
  });

  it('opens the pre-flight check of that application on that store, and closes it again', async () => {
    seed([row()]);
    ops.q.StoreChecklist = { data: { storeChecklist: storeChecklist({ app: 'CRM', platform: 'IOS', items: [], can_submit: true, declarations: null }) } };
    renderWithProviders(<StoreStatusPage />);
    const crm = await rowOf('Duncit CRM');
    fireEvent.click(within(crm).getByRole('button', { name: 'Open the pre-flight check of Duncit CRM on iOS' }));
    expect(screen.getByRole('dialog', { name: /Pre-flight check: Duncit CRM, App Store/ })).toBeInTheDocument();
    expect(ops.queryVars.StoreChecklist).toEqual({ app: 'CRM', platform: 'IOS' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows when the stores were read', async () => {
    seed([row()]);
    renderWithProviders(<StoreStatusPage />);
    await rowOf('Duncit CRM');
    expect(screen.getByText(/^Read /)).toBeInTheDocument();
  });

  it('shows a skeleton while the first read is under way, and nothing to read the time from yet', () => {
    seed(undefined, { loading: true });
    renderWithProviders(<StoreStatusPage />);
    expect(screen.getByTestId('status-loading')).toBeInTheDocument();
    expect(screen.queryByText(/^Read /)).not.toBeInTheDocument();
  });

  it('shows the server\'s error in words', () => {
    seed(undefined, { error: new Error('You may not manage the mobile applications.') });
    renderWithProviders(<StoreStatusPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('You may not manage the mobile applications.');
    expect(screen.queryByTestId('status-loading')).not.toBeInTheDocument();
  });
});
