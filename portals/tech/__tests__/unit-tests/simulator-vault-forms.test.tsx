import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { ASHA, RAVI, account, choose, holds, refusal, type, vaultApplication } from '../mocks/simulator-admin.mock';

const spies = vi.hoisted(() => ({ client: { query: vi.fn() } }));
vi.mock('@apollo/client/react', async (io) => ({ ...(await (await import('../mocks/ops')).apolloOpsFactory(io)), useApolloClient: () => spies.client }));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
// The picker's own text box is segmented and belongs to MUI; what it hands over is what is under test.
vi.mock('@mui/x-date-pickers/DateTimePicker', async () => (await import('../mocks/simulator-picker')).pickerFactory());

import VaultPage from '../../src/pages/app-web-simulator/vault';
import { toAccountInput, toMetadataInput, toAccountForm } from '../../src/pages/app-web-simulator/vault/account';

const CREATE = 'TechSimulatorAdminCreateAccount';
const UPDATE = 'TechSimulatorAdminUpdateAccount';
const ACCESS = 'TechSimulatorAdminSetAccountAccess';
const ROTATE = 'TechSimulatorAdminRotateAccount';
const REVOKE = 'TechSimulatorAdminRevokeAccount';
const APPLICATIONS = 'TechSimulatorAdminVaultApplications';
const HOME = { key: 'mweb', environment: 'STAGING' } as const;

beforeEach(() => {
  resetOps();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  spies.client.query.mockReset();
  spies.client.query.mockImplementation(async () => ({ data: { simulatorAccountsTable: { rows: ops.tableRows, total: ops.tableRows.length } } }));
  ops.tableRows = [account()];
  ops.q[APPLICATIONS] = { data: { simulatorApplications: [vaultApplication(), vaultApplication({ id: 'app-2', key: 'crm', name: 'CRM', environment: 'PRODUCTION', auth_types: ['EMAIL_PASSWORD'] })] } };
  holds(...['create', 'update', 'use', 'rotate', 'revoke', 'manage_access'].map((name) => `simulator.credentials.${name}`));
});

const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
const submit = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByTestId('form-actions-row-submit'));
const gone = (name: string) => waitFor(() => expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument());

describe('adding an account', () => {
  const start = async () => {
    renderWithProviders(<VaultPage />);
    await screen.findByTestId('tech-simulator-vault-row-acc-1');
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    return dialogNamed('Add an account');
  };
  const fill = (dialog: HTMLElement) => {
    type(within(dialog).getByLabelText(/^Label/), 'Demo venue');
  };

  it('sends the details once, for the application that was picked', async () => {
    ops.mut[CREATE] = vi.fn().mockResolvedValue({ data: { createSimulatorAccount: account() } });
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    const password = within(dialog).getByLabelText(/^Password/);
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    type(within(dialog).getByLabelText(/^Email address/), 'venue@duncit.com');
    type(password, 's3cret pass');
    fireEvent.click(within(dialog).getByRole('button', { name: 'set Expires' }));
    submit(dialog);
    await waitFor(() => expect(ops.mut[CREATE]).toHaveBeenCalled());
    expect(ops.mut[CREATE].mock.calls[0][0].variables.input).toEqual({
      label: 'Demo venue',
      application_key: 'mweb',
      environment: 'STAGING',
      auth_type: 'EMAIL_PASSWORD',
      phone_extension: '',
      allowed_operations: ['MANUAL', 'AUTOMATION', 'RECORDING'],
      ai_allowed: false,
      expires_at: '2027-01-02T03:04:00.000Z',
      rotate_every_days: 0,
      notes: '',
      identifier: 'venue@duncit.com',
      password: 's3cret pass',
    });
    await gone('Add an account');
  });

  it('can belong to every application of one environment', async () => {
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'All applications (Staging)');
    type(within(dialog).getByLabelText(/^Email address/), 'venue@duncit.com');
    type(within(dialog).getByLabelText(/^Password/), 'pw');
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ application_key: 'ALL', environment: 'STAGING' });
  });

  it.each(['1234567', '12345678', ' p@ss w0rd! '])('keeps the password %j exactly as typed, with no password policy', async (password) => {
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    type(within(dialog).getByLabelText(/^Email address/), 'venue@duncit.com');
    type(within(dialog).getByLabelText(/^Password/), password);
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input.password).toBe(password);
  });

  it('opens from the link an assistant hands over, with its application chosen', async () => {
    ops.mut[CREATE] = vi.fn().mockResolvedValue({ data: { createSimulatorAccount: account() } });
    renderWithProviders(<VaultPage />, { initialEntries: ['/app-web-simulator/vault?add=1&application=crm&environment=PRODUCTION'] });
    const dialog = await dialogNamed('Add an account');
    fill(dialog);
    type(within(dialog).getByLabelText(/^Email address/), 'crm@duncit.com');
    type(within(dialog).getByLabelText(/^Password/), '1234567');
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ application_key: 'crm', environment: 'PRODUCTION', password: '1234567' });
    await gone('Add an account');
  });

  it('ignores the link for somebody who may not add accounts', async () => {
    holds('simulator.credentials.view_metadata');
    renderWithProviders(<VaultPage />, { initialEntries: ['/app-web-simulator/vault?add=1&application=mweb&environment=STAGING'] });
    await screen.findByTestId('tech-simulator-vault-row-acc-1');
    expect(screen.queryByRole('dialog', { name: 'Add an account' })).not.toBeInTheDocument();
  });

  it('asks for no role: the application reports it after sign-in', async () => {
    const dialog = await start();
    expect(within(dialog).queryByLabelText(/^Purpose/)).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/^Roles after sign-in/)).not.toBeInTheDocument();
  });

  it('offers a shared account the methods some application of its environment has', async () => {
    const dialog = await start();
    await choose(/^Application/, 'All applications (Production)');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^Sign-in method/ }));
    const list = within(await screen.findByRole('listbox'));
    expect(list.getByRole('option', { name: 'Phone and password' })).toHaveAttribute('aria-disabled', 'true');
    expect(list.getByRole('option', { name: 'Email and password' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('says what is missing beside each field', async () => {
    const dialog = await start();
    fill(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'break Expires' }));
    submit(dialog);
    expect(await within(dialog).findByText('Enter a full date and time.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'set Expires' }));
    submit(dialog);
    expect(await within(dialog).findByText('Pick an application.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter the password of this account.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter the email address of this account.')).toBeInTheDocument();
    expect(mutation(CREATE)).not.toHaveBeenCalled();
  });

  it('asks a phone account for digits and a country code', async () => {
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    await choose(/^Sign-in method/, 'Phone and password');
    type(within(dialog).getByLabelText(/^Phone number/), '98-76');
    submit(dialog);
    expect(await within(dialog).findByText('Enter the phone number, 6 to 15 digits.')).toBeInTheDocument();
    expect(within(dialog).getByText('Use a country code such as 91.')).toBeInTheDocument();
    type(within(dialog).getByLabelText(/^Phone number/), '9876543210');
    type(within(dialog).getByLabelText(/^Country code/), '91');
    type(within(dialog).getByLabelText(/^Password/), 'pw');
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ auth_type: 'PHONE_PASSWORD', phone_extension: '91', identifier: '9876543210' });
  });

  it('asks a guest for nothing, and sends nothing typed before', async () => {
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    type(within(dialog).getByLabelText(/^Email address/), 'left@over.com');
    await choose(/^Sign-in method/, 'Guest');
    expect(within(dialog).getByText(/no saved sign-in details/)).toBeInTheDocument();
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ auth_type: 'GUEST', identifier: '', password: '' });
  });

  it('offers only the methods the application has', async () => {
    const dialog = await start();
    await choose(/^Application/, 'CRM (Production)');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /^Sign-in method/ }));
    const list = within(await screen.findByRole('listbox'));
    expect(list.getByRole('option', { name: 'Guest' })).toHaveAttribute('aria-disabled', 'true');
    expect(list.getByRole('option', { name: 'Email and password' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('clears the password and keeps the rest when the server refuses', async () => {
    ops.mut[CREATE] = vi.fn().mockRejectedValue(refusal('An account with that label already exists in this environment.', 'CONFLICT'));
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    type(within(dialog).getByLabelText(/^Email address/), 'venue@duncit.com');
    type(within(dialog).getByLabelText(/^Password/), 'pw');
    submit(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('An account with that label already exists in this environment.'));
    expect(within(dialog).getByLabelText(/^Password/)).toHaveValue('');
    expect(within(dialog).getByLabelText(/^Email address/)).toHaveValue('venue@duncit.com');
  });

  it('lets the server refuse an application that went away meanwhile', async () => {
    const applications = [vaultApplication()];
    ops.q[APPLICATIONS] = { data: { simulatorApplications: applications } };
    const dialog = await start();
    fill(dialog);
    await choose(/^Application/, 'Duncit (Staging)');
    await choose(/^Sign-in method/, 'Guest');
    applications.length = 0;
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ application_key: '' });
  });

  it.each([
    [{ data: { simulatorApplications: [] } }, /no application you can open/],
    [{ error: new Error('No connection') }, /No connection/],
  ])('explains why there is no form', async (state, text) => {
    ops.q[APPLICATIONS] = state;
    const dialog = await start();
    expect(within(dialog).getByText(text)).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await gone('Add an account');
  });

  it('waits for the applications', async () => {
    ops.q[APPLICATIONS] = { loading: true };
    const dialog = await start();
    expect(within(dialog).queryByTestId('form-actions-row-submit')).not.toBeInTheDocument();
  });
});

describe('changing an account', () => {
  const start = async (button: string, title: string) => {
    renderWithProviders(<VaultPage />);
    fireEvent.click(within(await screen.findByTestId('tech-simulator-vault-row-acc-1')).getByText('Demo host'));
    fireEvent.click(within(await dialogNamed('Demo host')).getByRole('button', { name: button }));
    return dialogNamed(title);
  };

  it('edits the description and shows the changed account', async () => {
    ops.mut[UPDATE] = vi.fn().mockResolvedValue({ data: { updateSimulatorAccount: account({ label: 'Demo host 2' }) } });
    const dialog = await start('Edit', 'Edit account');
    expect(within(dialog).queryByLabelText(/^Password/)).not.toBeInTheDocument();
    type(within(dialog).getByLabelText(/^Label/), 'Demo host 2');
    submit(dialog);
    await waitFor(() => expect(ops.mut[UPDATE]).toHaveBeenCalled());
    const { variables } = ops.mut[UPDATE].mock.calls[0][0];
    expect(variables).toMatchObject({ id: 'acc-1', input: { label: 'Demo host 2', application_key: 'mweb', environment: 'STAGING' } });
    expect(variables.input).not.toHaveProperty('password');
    // Left out, so the server keeps what an older form saved for this account.
    expect(variables.input).not.toHaveProperty('role_label');
    expect(variables.input).not.toHaveProperty('expected_roles');
    expect(await dialogNamed('Demo host 2')).toBeInTheDocument();
    await gone('Edit account');
  });

  it('asks for the country code of a phone account again', async () => {
    ops.tableRows = [account({ auth_type: 'PHONE_PASSWORD' })];
    const dialog = await start('Edit', 'Edit account');
    expect(within(dialog).getByText(/The saved one is not shown/)).toBeInTheDocument();
    submit(dialog);
    expect(await within(dialog).findByText('Use a country code such as 91.')).toBeInTheDocument();
    expect(mutation(UPDATE)).not.toHaveBeenCalled();
  });

  it('keeps the dialog when an edit is refused', async () => {
    ops.mut[UPDATE] = vi.fn().mockRejectedValue(refusal('Account not found'));
    const dialog = await start('Edit', 'Edit account');
    submit(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Account not found'));
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await gone('Edit account');
  });

  it('rotates with new details and leaves nothing typed behind', async () => {
    ops.mut[ROTATE] = vi.fn().mockResolvedValue({ data: { rotateSimulatorAccount: account() } });
    const dialog = await start('Rotate sign-in details', 'Rotate sign-in details');
    submit(dialog);
    expect(await within(dialog).findByText('Enter the password of this account.')).toBeInTheDocument();
    type(within(dialog).getByLabelText(/^Email address/), 'host@duncit.com');
    type(within(dialog).getByLabelText(/^Password/), 'n3w');
    submit(dialog);
    await waitFor(() => expect(ops.mut[ROTATE]).toHaveBeenCalledWith({ variables: { id: 'acc-1', input: { identifier: 'host@duncit.com', password: 'n3w' } } }));
    await gone('Rotate sign-in details');
    expect(ops.notifySuccess).toHaveBeenCalledWith('Sign-in details rotated.');
  });

  it('revokes with a reason only', async () => {
    ops.mut[REVOKE] = vi.fn().mockResolvedValue({ data: { revokeSimulatorAccount: account({ status: 'REVOKED', revoke_reason: 'Left the team' }) } });
    const dialog = await start('Revoke', 'Revoke this account?');
    submit(dialog);
    expect(await within(dialog).findByText('Use 4 to 300 characters.')).toBeInTheDocument();
    type(within(dialog).getByLabelText(/^Reason/), '  Left the team ');
    submit(dialog);
    await waitFor(() => expect(ops.mut[REVOKE]).toHaveBeenCalledWith({ variables: { id: 'acc-1', input: { reason: 'Left the team' } } }));
    await gone('Revoke this account?');
  });

  it('sets the owner, the people and the roles', async () => {
    ops.q.TechSimulatorAdminRoles = { data: { publicRoles: [{ key: 'HOST', name: 'Host' }, { key: 'TESTS_MANAGER', name: 'Tests Manager' }] } };
    ops.mut[ACCESS] = vi.fn().mockResolvedValue({ data: { setSimulatorAccountAccess: account() } });
    const dialog = await start('Manage access', 'Manage access');
    expect(within(dialog).getByText('Asha Rao')).toBeInTheDocument();
    // Nobody named him, so he is shown by id.
    expect(within(dialog).getByText(RAVI)).toBeInTheDocument();
    await choose(/^Roles that may use it/, 'Host');
    fireEvent.keyDown(await screen.findByRole('listbox'), { key: 'Escape' });
    submit(dialog);
    await waitFor(() =>
      expect(ops.mut[ACCESS]).toHaveBeenCalledWith({
        variables: { id: 'acc-1', input: { owner_id: ASHA, authorized_user_ids: [RAVI], authorized_roles: ['TESTS_MANAGER', 'HOST'] } },
      }),
    );
    await gone('Manage access');
  });

  it('refuses something that is not a person', async () => {
    const dialog = await start('Manage access', 'Manage access');
    const people = within(dialog).getByRole('combobox', { name: /^People/ });
    type(people, 'somebody');
    fireEvent.keyDown(people, { key: 'Enter' });
    submit(dialog);
    expect(await within(dialog).findByText(/enter a valid user id/)).toBeInTheDocument();
    expect(mutation(ACCESS)).not.toHaveBeenCalled();
  });
});

describe('what is sent', () => {
  it('sends a country code only for a phone account, and the expiry as a moment', () => {
    const form = { ...toAccountForm(account({ expires_at: '2027-01-02T03:04:00.000Z' })), phone_extension: '91', identifier: 'x', password: 'y' };
    expect(toMetadataInput(form, HOME)).toMatchObject({ phone_extension: '', expires_at: '2027-01-02T03:04:00.000Z' });
    expect(toAccountInput({ ...form, auth_type: 'HUMAN_ASSISTED' }, HOME)).toMatchObject({ identifier: '', password: '' });
  });
});
