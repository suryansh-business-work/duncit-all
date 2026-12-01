import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { account, holds, refusal } from '../mocks/simulator-admin.mock';

const spies = vi.hoisted(() => ({ client: { query: vi.fn() } }));
vi.mock('@apollo/client/react', async (io) => ({ ...(await (await import('../mocks/ops')).apolloOpsFactory(io)), useApolloClient: () => spies.client }));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import VaultPage from '../../src/pages/app-web-simulator/vault';
import { buildAccountColumns } from '../../src/pages/app-web-simulator/vault/columns';
import { hasSignInDetails, stateOf } from '../../src/pages/app-web-simulator/vault/labels';

const STATUS = 'TechSimulatorAdminVaultStatus';
const RESEAL = 'TechSimulatorAdminResealVault';
const TEST = 'TechSimulatorAdminTestAccount';
const ALL = ['create', 'update', 'use', 'rotate', 'revoke', 'manage_access'].map((name) => `simulator.credentials.${name}`);

const open = async (id = 'acc-1') => {
  fireEvent.click(within(await screen.findByTestId(`tech-simulator-vault-row-${id}`)).getByText(/^Demo/));
  return screen.findByRole('dialog');
};

beforeEach(() => {
  resetOps();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  spies.client.query.mockReset();
  spies.client.query.mockImplementation(async () => ({ data: { simulatorAccountsTable: { rows: ops.tableRows, total: ops.tableRows.length } } }));
  ops.tableRows = [account()];
});

describe('the account list', () => {
  it('shows metadata only, and says a password is never shown again', async () => {
    holds('simulator.credentials.view_metadata');
    ops.tableRows = [account(), account({ id: 'acc-2', label: 'Demo old', expired: true })];
    renderWithProviders(<VaultPage />);
    const row = within(await screen.findByTestId('tech-simulator-vault-row-acc-1'));
    expect(row.getByText('d•••@duncit.com')).toBeInTheDocument();
    expect(row.getByText('Active')).toBeInTheDocument();
    expect(row.getByText('Due soon')).toBeInTheDocument();
    expect(within(await screen.findByTestId('tech-simulator-vault-row-acc-2')).getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText(/can never be shown again/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add account' })).not.toBeInTheDocument();
    expect(screen.queryByText('Vault key')).not.toBeInTheDocument();
  });

  it('gives every column the words the export and the filter read', () => {
    const value = (field: string, row = account()) => buildAccountColumns((key) => key).find((column) => column.field === field)?.valueGetter?.(row);
    expect(value('status', account({ expired: true }))).toBe('simulatorAdmin.vault.state.expired');
    expect(value('rotation_status')).toBe('simulatorAdmin.vault.rotation.dueSoon');
    expect(value('application_key')).toBe('mweb');
    expect(value('application_key', account({ application_key: 'ALL' }))).toBe('simulatorAdmin.vault.allApplications');
    expect(value('auth_type')).toBe('simulatorAdmin.vault.auth.email');
    expect(value('owner_name', account({ owner_name: '' }))).toBe('—');
    expect(value('expires_at')).toBe('—');
  });

  it('knows which accounts have details and which are usable', () => {
    expect(['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'].map(hasSignInDetails)).toEqual([false, true, true, false]);
    expect(stateOf({ status: 'REVOKED', expired: true })).toBe('REVOKED');
  });
});

describe('the vault key', () => {
  beforeEach(() => holds('simulator.credentials.rotate'));

  it('shows a derived key with accounts waiting, and re-seals after a yes', async () => {
    const refetch = vi.fn().mockResolvedValue({});
    ops.q[STATUS] = { data: { simulatorVaultStatus: { key_id: 'k-7', dedicated: false, accounts: 4, waiting: 2 } }, refetch };
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<VaultPage />);
    expect(screen.getByText('k-7')).toBeInTheDocument();
    expect(screen.getByText(/Re-seal them before/)).toBeInTheDocument();
    expect(screen.getByText(/no key of its own/)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Re-seal accounts' });
    fireEvent.click(button);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation(RESEAL)).not.toHaveBeenCalled();
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(mutation(RESEAL)).toHaveBeenCalled());
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(ops.notifySuccess).toHaveBeenCalledWith('Accounts re-sealed.');
  });

  it('is quiet about a dedicated key with nothing waiting, and reports a refusal', async () => {
    const refetch = vi.fn();
    ops.q[STATUS] = { data: { simulatorVaultStatus: { key_id: 'k-8', dedicated: true, accounts: 4, waiting: 0 } }, refetch };
    ops.confirm.mockResolvedValue(true);
    ops.mut[RESEAL] = vi.fn().mockRejectedValue(refusal('An account could not be opened'));
    renderWithProviders(<VaultPage />);
    expect(screen.getByText('The vault’s own key')).toBeInTheDocument();
    expect(screen.queryByText(/Re-seal them before/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Re-seal accounts' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('An account could not be opened'));
    expect(refetch).not.toHaveBeenCalled();
  });

  it('shows why the status could not be read, and offers nothing', () => {
    ops.q[STATUS] = { error: new Error('Vault is down') };
    renderWithProviders(<VaultPage />);
    expect(screen.getByText('Vault is down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-seal accounts' })).toBeDisabled();
  });

  it('waits for the status', () => {
    ops.q[STATUS] = { loading: true };
    renderWithProviders(<VaultPage />);
    expect(screen.queryByText('Key id')).not.toBeInTheDocument();
  });
});

describe('the account drawer', () => {
  it('shows who may use it and how its sign-ins went', async () => {
    holds('simulator.credentials.view_metadata');
    ops.q.TechSimulatorAdminRoles = { data: { publicRoles: [{ key: 'HOST', name: 'Host' }] } };
    ops.tableRows = [account({ application_key: 'ALL', ai_allowed: true, rotate_every_days: 0, last_failure_code: 'BAD_PASSWORD' })];
    renderWithProviders(<VaultPage />);
    const drawer = within(await open());
    expect(drawer.getByText('Host')).toBeInTheDocument();
    // A role with no name here reads as its key.
    expect(drawer.getByText('TESTS_MANAGER')).toBeInTheDocument();
    expect(drawer.getByText('By hand, Recording')).toBeInTheDocument();
    expect(drawer.getByText('All applications')).toBeInTheDocument();
    expect(drawer.getByText('BAD_PASSWORD')).toBeInTheDocument();
    expect(drawer.getByText('Yes')).toBeInTheDocument();
    expect(drawer.getByText('No schedule')).toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('offers each action to whoever holds its permission', async () => {
    holds(...ALL);
    renderWithProviders(<VaultPage />);
    const drawer = within(await open());
    ['Test sign-in', 'Edit', 'Manage access', 'Rotate sign-in details', 'Revoke'].forEach((name) => expect(drawer.getByRole('button', { name })).toBeEnabled());
    expect(drawer.getByText('Every 30 days')).toBeInTheDocument();
  });

  it('has nothing to test or rotate on a guest, and nothing at all on a revoked account', async () => {
    holds(...ALL);
    ops.tableRows = [account({ auth_type: 'GUEST' }), account({ id: 'acc-2', label: 'Demo gone', status: 'REVOKED', revoke_reason: 'Left the team' })];
    renderWithProviders(<VaultPage />);
    const guest = within(await open());
    expect(guest.queryByRole('button', { name: 'Test sign-in' })).not.toBeInTheDocument();
    expect(guest.queryByRole('button', { name: 'Rotate sign-in details' })).not.toBeInTheDocument();
    fireEvent.click(guest.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const revoked = within(await open('acc-2'));
    expect(revoked.getByText('Left the team')).toBeInTheDocument();
    expect(revoked.queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument();
  });

  it('does not offer a test on an expired account', async () => {
    holds(...ALL);
    ops.tableRows = [account({ expired: true })];
    renderWithProviders(<VaultPage />);
    expect(within(await open()).queryByRole('button', { name: 'Test sign-in' })).not.toBeInTheDocument();
  });
});

describe('testing a sign-in', () => {
  beforeEach(() => holds(...ALL));
  const test = async () => {
    const drawer = await open();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Test sign-in' }));
    return within(drawer);
  };

  it('says it worked when the account reports a newer good sign-in', async () => {
    ops.mut[TEST] = vi.fn().mockResolvedValue({ data: { testSimulatorAccount: account({ last_success_at: '2026-11-22T09:00:00.000Z' }) } });
    renderWithProviders(<VaultPage />);
    const drawer = await test();
    expect(await drawer.findByText('The sign-in worked.')).toBeInTheDocument();
    expect(ops.mut[TEST]).toHaveBeenCalledWith({ variables: { id: 'acc-1' } });
    expect(ops.confirm).not.toHaveBeenCalled();
  });

  it.each([
    ['BAD_PASSWORD', 'The sign-in did not work: BAD_PASSWORD.'],
    ['', 'The sign-in did not work: no reason was given.'],
  ])('says it did not work (%s)', async (code, text) => {
    ops.mut[TEST] = vi.fn().mockResolvedValue({ data: { testSimulatorAccount: account({ last_failure_code: code }) } });
    renderWithProviders(<VaultPage />);
    expect(await (await test()).findByText(text)).toBeInTheDocument();
  });

  it('reports a refusal without claiming a result', async () => {
    ops.mut[TEST] = vi.fn().mockRejectedValue(refusal('You already have an open session.'));
    renderWithProviders(<VaultPage />);
    const drawer = await test();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('You already have an open session.'));
    expect(drawer.queryByText(/The sign-in/)).not.toBeInTheDocument();
  });

  it('asks before it opens production', async () => {
    ops.tableRows = [account({ environment: 'PRODUCTION' })];
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<VaultPage />);
    const drawer = await test();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation(TEST)).not.toHaveBeenCalled();
    const button = drawer.getByRole('button', { name: 'Test sign-in' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(mutation(TEST)).toHaveBeenCalled());
  });
});
