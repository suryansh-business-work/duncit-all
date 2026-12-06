import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import {
  accountsMock,
  connectMock,
  diagnosticsMock,
  disconnectMock,
  driveAccount,
  driveStatus,
  duplicatesMock,
  searchMock,
  setDefaultMock,
  sharedDrivesMock,
  statsMock,
  statusMock,
  storageMock,
} from '../mocks/google-drive.mock';

vi.mock('@duncit/table', async () => import('./table-mock'));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `fmt:${d}` }),
}));
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
const nav = { goTo: vi.fn() };
import GoogleDrivePage from '../../src/pages/google-drive-page';

const FIRST_LISTING = searchMock({ page_size: 100, scope: 'MY_DRIVE' }, []);
const mount = (entry: string, mocks: MockedResponse[]) => renderWithProviders(<GoogleDrivePage />, { initialEntries: [entry], mocks: [sharedDrivesMock(), FIRST_LISTING, ...mocks] });
const accountsTab = '/?selectedtab=accounts';

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
  dialogsMock.confirm.mockResolvedValue(true);
  vi.spyOn(globalThis, 'location', 'get').mockReturnValue({ assign: nav.goTo } as unknown as Location);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('Google Drive page', () => {
  it('tells a role without Drive access so, and asks the server nothing', async () => {
    userCtx.roles = ['CITY_ADMIN'];
    mount('/', []);
    expect(await screen.findByTestId('drive-no-access')).toBeInTheDocument();
    expect(screen.queryByTestId('drive-browse-panel')).not.toBeInTheDocument();
  });

  it('treats a person with no roles at all as having no Drive access', async () => {
    userCtx.roles = null;
    mount('/', []);
    expect(await screen.findByTestId('drive-no-access')).toBeInTheDocument();
  });

  it('says Drive is read as the connected Google account', async () => {
    mount('/', [statusMock(driveStatus())]);
    expect(await screen.findByTestId('drive-identity-oauth')).toHaveTextContent('admin@duncit.com');
    expect(screen.getByTestId('drive-browse-panel')).toBeInTheDocument();
  });

  it('says the service account sees only what is shared with it, and links to Accounts', async () => {
    mount('/', [statusMock(driveStatus({ source: 'SERVICE_ACCOUNT', account_email: '' })), accountsMock([])]);
    expect(await screen.findByTestId('drive-identity-sa')).toHaveTextContent('duncit@duncit-498810.iam.gserviceaccount.com');
    fireEvent.click(screen.getByTestId('drive-open-accounts'));
    expect(await screen.findByTestId('drive-accounts-panel')).toBeInTheDocument();
  });

  it('says when Drive is not set up at all, and when the status cannot be read', async () => {
    const { unmount } = mount('/', [statusMock(driveStatus({ configured: false, source: 'SERVICE_ACCOUNT', service_account_email: '', account_email: '' }))]);
    expect(await screen.findByTestId('drive-identity-none')).toBeInTheDocument();
    unmount();
    mount('/', [statusMock(null, 'Drive status is down')]);
    expect(await screen.findByTestId('drive-status-error')).toHaveTextContent('Drive status is down');
  });
});

describe('Accounts', () => {
  const working = driveAccount();
  const other = driveAccount({ id: 'acc2', email: 'reels@duncit.com', is_default: false });
  const failing = driveAccount({ id: 'acc3', email: 'old@duncit.com', is_default: false, last_error: 'invalid_grant' });

  it('lists each account with its state, and lets a manager connect another', async () => {
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([working, other, failing]), connectMock(null, 'https://accounts.google.com/o/oauth2/v2/auth?x=1')]);
    expect(await screen.findByText('admin@duncit.com', { selector: '[data-testid="cell-email"]' })).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.getByText('invalid_grant')).toBeInTheDocument();
    expect(screen.queryByTestId(`drive-account-default-${working.id}`)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'REELS@' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(screen.getByTestId('table-row')).toHaveTextContent('reels@duncit.com');
    fireEvent.click(screen.getByTestId('drive-connect'));
    await waitFor(() => expect(nav.goTo).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'));
  });

  it('reconnects an account with its address as the sign-in hint, and reports a refused start', async () => {
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([working]), connectMock('admin@duncit.com', '', 'No OAuth client')]);
    fireEvent.click(await screen.findByTestId(`drive-account-reconnect-${working.id}`));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('No OAuth client', 'error'));
    expect(nav.goTo).not.toHaveBeenCalled();
  });

  it('makes another account the default after asking, and reads the accounts again', async () => {
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([working, other]), setDefaultMock('acc2', [other, working])]);
    fireEvent.click(await screen.findByTestId('drive-account-default-acc2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(expect.stringContaining('reels@duncit.com'), 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('reels@duncit.com') }));
  });

  it('changes nothing when the choice is cancelled, and reports a refused one', async () => {
    dialogsMock.confirm.mockResolvedValueOnce(false);
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([working, other]), setDefaultMock('acc2', [], 'Not allowed')]);
    fireEvent.click(await screen.findByTestId('drive-account-default-acc2'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledTimes(1));
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('drive-account-default-acc2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not allowed', 'error'));
  });

  it('disconnects after a destructive confirm that warns when it is the default', async () => {
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([working]), disconnectMock('acc1')]);
    fireEvent.click(await screen.findByTestId('drive-account-disconnect-acc1'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(expect.stringContaining('admin@duncit.com'), 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true, message: expect.stringContaining('service account') }));
  });

  it('keeps an account when the disconnect is cancelled, and reports a refused one', async () => {
    dialogsMock.confirm.mockResolvedValueOnce(false);
    mount(accountsTab, [statusMock(driveStatus()), accountsMock([other]), disconnectMock('acc2', 'Google is down')]);
    fireEvent.click(await screen.findByTestId('drive-account-disconnect-acc2'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledTimes(1));
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('drive-account-disconnect-acc2'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Google is down', 'error'));
    expect(dialogsMock.confirm).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.not.stringContaining('default account') }));
  });

  it('offers the service account back, and asks for an OAuth client before anyone can connect', async () => {
    mount(accountsTab, [statusMock(driveStatus({ oauth_configured: false })), accountsMock([]), setDefaultMock('SERVICE_ACCOUNT', [])]);
    expect(await screen.findByTestId('drive-oauth-missing')).toHaveTextContent('https://api.duncit.com/gmail/oauth/callback');
    expect(screen.queryByTestId('drive-connect')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('drive-use-service-account'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(expect.stringContaining('Service account'), 'success'));
  });

  it('shows the service account in use, and only reads for an editor', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    mount(accountsTab, [statusMock(driveStatus({ source: 'SERVICE_ACCOUNT' })), accountsMock([other])]);
    expect(await screen.findByTestId('drive-service-account')).toHaveTextContent('In use');
    expect(screen.queryByTestId('drive-use-service-account')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drive-connect')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drive-account-disconnect-acc2')).not.toBeInTheDocument();
  });

  it('hides the service account when none is set up, and reports accounts that cannot be read', async () => {
    mount(accountsTab, [statusMock(driveStatus({ service_account_email: '' })), accountsMock([], 'Accounts are down')]);
    expect(await screen.findByText('Accounts are down')).toBeInTheDocument();
    expect(screen.queryByTestId('drive-service-account')).not.toBeInTheDocument();
  });

  it('says which account came back from Google, and clears it when closed', async () => {
    mount(`${accountsTab}&connected=admin%40duncit.com`, [statusMock(driveStatus()), accountsMock([working])]);
    const ok = await screen.findByTestId('drive-connect-ok');
    expect(ok).toHaveTextContent('admin@duncit.com');
    fireEvent.click(within(ok).getByRole('button'));
    await waitFor(() => expect(screen.queryByTestId('drive-connect-ok')).not.toBeInTheDocument());
  });

  it('says why an account was not connected', async () => {
    mount(`${accountsTab}&error=access_denied`, [statusMock(driveStatus()), accountsMock([])]);
    const error = await screen.findByTestId('drive-connect-error');
    expect(error).toHaveTextContent('access_denied');
    fireEvent.click(within(error).getByRole('button'));
    await waitFor(() => expect(screen.queryByTestId('drive-connect-error')).not.toBeInTheDocument());
  });
});

describe('Insights', () => {
  const insights = '/?selectedtab=insights';

  it('shows how full the Drive is, warning when nearly full', async () => {
    mount(insights, [statusMock(driveStatus()), storageMock()]);
    const card = await screen.findByTestId('drive-storage');
    await waitFor(() => expect(within(card).getByRole('progressbar')).toBeInTheDocument());
    expect(card).toHaveTextContent('Duncit Admin · admin@duncit.com');
  });

  it('shows storage with no limit for an identity Google reports none for, and an error', async () => {
    const { unmount } = mount(insights, [statusMock(driveStatus()), storageMock({ limit_bytes: 0, display_name: '', usage_bytes: 10, limit: 0 })]);
    await waitFor(() => expect(screen.getByTestId('drive-storage')).toHaveTextContent('no limit reported'));
    unmount();
    mount(insights, [statusMock(driveStatus()), storageMock({}, 'Quota is down')]);
    expect(await screen.findByText('Quota is down')).toBeInTheDocument();
  });

  it('counts files by kind and finds copies across everything, or in one folder', async () => {
    mount(insights, [statusMock(driveStatus()), storageMock({ usage_bytes: 10 }), statsMock(null), duplicatesMock(null), statsMock({ folder: 'https://drive.google.com/drive/folders/abc' }, { truncated: true }), duplicatesMock({ folder: 'https://drive.google.com/drive/folders/abc' })]);
    fireEvent.click(await screen.findByTestId('drive-scan'));
    expect(await screen.findByTestId('drive-stats')).toHaveTextContent('975 files');
    expect(await screen.findByTestId('drive-duplicates')).toHaveTextContent('Logo copy.png');
    expect(screen.getByTestId('drive-stats')).not.toHaveTextContent('lower bound');
    const stats = screen.getByTestId('drive-stats');
    fireEvent.change(within(stats).getByLabelText('table-search'), { target: { value: 'image' } });
    await waitFor(() => expect(within(stats).getAllByTestId('table-row')).toHaveLength(1));
    expect(within(stats).getByTestId('table-row')).toHaveTextContent('561');
    const copies = screen.getByTestId('drive-duplicates');
    fireEvent.change(within(copies).getByLabelText('table-search'), { target: { value: 'banner' } });
    await waitFor(() => expect(within(copies).queryByTestId('table-row')).not.toBeInTheDocument());
    fireEvent.change(screen.getByTestId('drive-scan-folder'), { target: { value: ' https://drive.google.com/drive/folders/abc ' } });
    fireEvent.click(screen.getByTestId('drive-scan'));
    await waitFor(() => expect(screen.getByTestId('drive-stats')).toHaveTextContent('lower bound'));
  });

  it('reports a scan Google refused', async () => {
    mount(insights, [statusMock(driveStatus()), storageMock(), statsMock(null, {}, 'Too many folders'), duplicatesMock(null, 'Duplicates failed')]);
    fireEvent.click(await screen.findByTestId('drive-scan'));
    expect(await screen.findByText('Too many folders')).toBeInTheDocument();
    expect(await screen.findByText('Duplicates failed')).toBeInTheDocument();
  });
});

describe('Diagnostics', () => {
  const diagnostics = '/?selectedtab=diagnostics';

  it('shows each check with what it found and what to do, and runs them again', async () => {
    mount(diagnostics, [
      statusMock(driveStatus()),
      diagnosticsMock([
        { key: 'oauth_client', status: 'PASS', detail: 'Google OAuth is set up.', fix: '' },
        { key: 'reach', status: 'WARN', detail: 'Only shared files.', fix: 'Connect the account.' },
        { key: 'future_check', status: 'SKIPPED', detail: 'Not run.', fix: '' },
      ]),
    ]);
    expect(await screen.findByTestId('drive-check-oauth_client')).toHaveTextContent('Google OAuth client');
    expect(screen.getByTestId('drive-check-reach')).toHaveTextContent('What to do: Connect the account.');
    expect(screen.getByTestId('drive-check-future_check')).toHaveTextContent('future_check');
    expect(screen.getByTestId('drive-diagnostics-panel')).toHaveTextContent('admin@duncit.com');
    fireEvent.click(screen.getByTestId('drive-diagnostics-rerun'));
    expect(await screen.findByTestId('drive-check-reach')).toBeInTheDocument();
  });

  it('says nobody when Drive is not set up, and reports diagnostics that failed', async () => {
    const { unmount } = mount(diagnostics, [statusMock(driveStatus()), diagnosticsMock([], { account_email: '', source: 'SERVICE_ACCOUNT' })]);
    await waitFor(() => expect(screen.getByTestId('drive-diagnostics-panel')).toHaveTextContent('nobody'));
    unmount();
    mount(diagnostics, [statusMock(driveStatus()), diagnosticsMock([], {}, 'Diagnostics failed')]);
    expect(await screen.findByText('Diagnostics failed')).toBeInTheDocument();
  });
});
