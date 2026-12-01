import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { RAVI, overview, person, refusal, role, type } from '../mocks/simulator-admin.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import AccessPage from '../../src/pages/app-web-simulator/access';
import { differs, groupOf, permissionGroups } from '../../src/pages/app-web-simulator/access/permissions';
import { buildPersonColumns } from '../../src/pages/app-web-simulator/access/personColumns';
import { buildMatrixColumns, buildRoleColumns, matrixRows } from '../../src/pages/app-web-simulator/access/roleColumns';

const SAVE = 'TechSimulatorAdminSaveAccess';
const REMOVE = 'TechSimulatorAdminRemoveAccess';
const refetch = vi.fn();

const roleRow = (id: string) => screen.findByTestId(`tech-simulator-roles-row-${id}`);
const personRow = () => screen.findByTestId('tech-simulator-people-row-grant-1');

async function pick(row: HTMLElement, action: string) {
  fireEvent.click(within(row).getByTestId('row-actions-menu'));
  fireEvent.click(await screen.findByTestId(`row-actions-menu-${action}`));
}

const submit = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByTestId('form-actions-row-submit'));

beforeEach(() => {
  resetOps();
  refetch.mockReset().mockResolvedValue({});
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  ops.q.TechSimulatorAdminAccess = { data: { simulatorAccessOverview: overview() }, refetch };
  ops.q.TechSimulatorAdminRoles = { data: { publicRoles: [{ key: 'TECH_MANAGER', name: 'Tech Manager' }, { key: 'TESTS_MANAGER', name: 'Tests Manager' }] } };
});

describe('reading access', () => {
  it('waits, and then says why it could not be read', () => {
    ops.q.TechSimulatorAdminAccess = { loading: true };
    const { unmount } = renderWithProviders(<AccessPage />);
    expect(screen.queryByText('Permission matrix')).not.toBeInTheDocument();
    unmount();
    ops.q.TechSimulatorAdminAccess = { error: new Error('Not allowed') };
    renderWithProviders(<AccessPage />);
    expect(screen.getByText('Not allowed')).toBeInTheDocument();
  });

  it('marks the locked role, the changed one and the one on its defaults', async () => {
    renderWithProviders(<AccessPage />);
    const superAdmin = within(await roleRow('SUPER_ADMIN'));
    expect(superAdmin.getByText('Always everything')).toBeInTheDocument();
    expect(superAdmin.queryByTestId('row-actions-menu')).not.toBeInTheDocument();
    expect(within(await roleRow('TECH_MANAGER')).getByText('Changed')).toBeInTheDocument();
    expect(within(await roleRow('TESTS_MANAGER')).getByText('Default')).toBeInTheDocument();
  });

  it('draws the matrix with what people only may do and what was changed', async () => {
    renderWithProviders(<AccessPage />);
    const launch = within(await screen.findByTestId('tech-simulator-matrix-row-simulator.launch'));
    expect(launch.getByText('Start sessions')).toBeInTheDocument();
    expect(launch.getByRole('img', { name: 'No, changed from the default' })).toBeInTheDocument();
    const mutate = within(screen.getByTestId('tech-simulator-matrix-row-simulator.production.mutate'));
    expect(mutate.getByText('People only')).toBeInTheDocument();
  });

  it('searches roles by name and permissions by key', async () => {
    renderWithProviders(<AccessPage />);
    await roleRow('TECH_MANAGER');
    const [roles, matrix] = screen.getAllByPlaceholderText(/search/i).slice(-2);
    type(roles, 'tests');
    await waitFor(() => expect(screen.queryByTestId('tech-simulator-roles-row-TECH_MANAGER')).not.toBeInTheDocument());
    type(matrix, 'settings');
    await waitFor(() => expect(screen.queryByTestId('tech-simulator-matrix-row-simulator.launch')).not.toBeInTheDocument());
    expect(screen.getByTestId('tech-simulator-matrix-row-simulator.settings.manage')).toBeInTheDocument();
  });
});

describe('changing a role', () => {
  it('saves the ticked permissions and reads everything again', async () => {
    renderWithProviders(<AccessPage />);
    await pick(await roleRow('TECH_MANAGER'), 'edit');
    const dialog = await screen.findByRole('dialog', { name: 'Permissions of Tech Manager' });
    expect(within(dialog).queryByLabelText('Person')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Start sessions/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Open the simulator/ }));
    submit(dialog);
    await waitFor(() =>
      expect(mutation(SAVE)).toHaveBeenCalledWith({ variables: { input: { subject_type: 'ROLE', subject: 'TECH_MANAGER', permissions: ['simulator.launch'], note: '' } } }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog when the server refuses', async () => {
    ops.mut[SAVE] = vi.fn().mockRejectedValue(refusal('Pick a role from the list, or a person'));
    renderWithProviders(<AccessPage />);
    await pick(await roleRow('TESTS_MANAGER'), 'edit');
    const dialog = await screen.findByRole('dialog');
    submit(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Pick a role from the list, or a person'));
    expect(refetch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes on Escape without saving', async () => {
    renderWithProviders(<AccessPage />);
    await pick(await roleRow('TESTS_MANAGER'), 'edit');
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mutation(SAVE)).not.toHaveBeenCalled();
  });

  it('goes back to the defaults after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<AccessPage />);
    await pick(await roleRow('TECH_MANAGER'), 'defaults');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation(SAVE)).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('row-actions-menu-defaults')).not.toBeInTheDocument());
    await pick(await roleRow('TECH_MANAGER'), 'defaults');
    await waitFor(() =>
      expect(mutation(SAVE)).toHaveBeenCalledWith({
        variables: { input: { subject_type: 'ROLE', subject: 'TECH_MANAGER', permissions: ['simulator.view', 'simulator.launch'], note: '' } },
      }),
    );
  });

  it('has no defaults to go back to for a role that is on them', async () => {
    renderWithProviders(<AccessPage />);
    fireEvent.click(within(await roleRow('TESTS_MANAGER')).getByTestId('row-actions-menu'));
    expect(await screen.findByTestId('row-actions-menu-defaults')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('people with extra permissions', () => {
  const people = () => renderWithProviders(<AccessPage />, { initialEntries: ['/?selectedtab=people'] });

  it('lists them by name with what they were given', async () => {
    people();
    const row = within(await personRow());
    expect(row.getByText('Ravi Menon')).toBeInTheDocument();
    expect(row.getByText('Start sessions')).toBeInTheDocument();
    expect(row.getByText('Covers for the team')).toBeInTheDocument();
  });

  it('adds somebody, once they are a person with at least one permission', async () => {
    people();
    await personRow();
    fireEvent.click(screen.getByRole('button', { name: 'Add a person' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a person' });
    submit(dialog);
    expect(await within(dialog).findByText(/enter a valid user id/)).toBeInTheDocument();
    expect(within(dialog).getByText('Add at least one.')).toBeInTheDocument();
    const who = within(dialog).getByRole('combobox', { name: 'Person' });
    type(who, RAVI);
    fireEvent.keyDown(who, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Start sessions/ }));
    type(within(dialog).getByLabelText('Notes'), ' Covers ');
    submit(dialog);
    await waitFor(() =>
      expect(mutation(SAVE)).toHaveBeenCalledWith({ variables: { input: { subject_type: 'USER', subject: RAVI, permissions: ['simulator.launch'], note: 'Covers' } } }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens an existing entry by name, and keeps it open on a refusal', async () => {
    ops.mut[SAVE] = vi.fn().mockRejectedValue(refusal('No longer there'));
    people();
    await pick(await personRow(), 'edit');
    const dialog = await screen.findByRole('dialog', { name: 'Extra permissions of Ravi Menon' });
    expect(within(dialog).getByRole('checkbox', { name: /Start sessions/ })).toBeChecked();
    submit(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('No longer there'));
    expect(dialog).toBeInTheDocument();
  });

  it('removes somebody after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    people();
    await pick(await personRow(), 'remove');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true })));
    expect(mutation(REMOVE)).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('row-actions-menu-remove')).not.toBeInTheDocument());
    await pick(await personRow(), 'remove');
    await waitFor(() => expect(mutation(REMOVE)).toHaveBeenCalledWith({ variables: { id: 'grant-1' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Extra permissions removed.'));
  });

  it('finds somebody by their note', async () => {
    people();
    await personRow();
    type(screen.getAllByPlaceholderText(/search/i).slice(-1)[0], 'nobody');
    expect(await screen.findByText('Nobody has extra permissions.')).toBeInTheDocument();
  });
});

describe('the values behind the columns', () => {
  const t = (key: string) => key;
  const handlers = { onEdit: vi.fn(), onDefaults: vi.fn(), onRemove: vi.fn() };

  it('groups every permission, and leaves out groups with none', () => {
    expect(['simulator.view', 'simulator.credentials.use', 'odd'].map(groupOf)).toEqual(['SESSIONS', 'VAULT', 'SESSIONS']);
    expect(permissionGroups(['simulator.mcp.execute'], [], t).map((group) => group.key)).toEqual(['MCP']);
    expect(permissionGroups(['simulator.mcp.execute'], ['simulator.mcp.execute'], t)[0].options[0].mark).toBe('simulatorAdmin.access.peopleOnly');
  });

  it('compares permissions by what they are, not their order', () => {
    expect(differs(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(differs(['a', 'c'], ['b', 'a'])).toBe(true);
  });

  it('exports roles, the matrix and people as text', () => {
    const value = (field: string) => buildRoleColumns(t, (key) => key, handlers).find((column) => column.field === field)?.valueGetter?.(role());
    expect([value('role'), value('permissions'), value('customized')]).toEqual(['TESTS_MANAGER', 1, 'simulatorAdmin.access.standard']);
    const [row] = matrixRows(['simulator.view'], []);
    const cells = buildMatrixColumns(t, (key) => key, [role()]).map((column) => column.valueGetter?.(row));
    expect(cells).toEqual(['simulatorAdmin.permission.view.label', 'simulatorAdmin.access.group.sessions', 'shell.common.yes']);
    const permissions = buildPersonColumns(t, handlers).find((column) => column.field === 'permissions');
    expect(permissions?.valueGetter?.(person({ permissions: ['simulator.view', 'new.one'] }))).toBe('simulatorAdmin.permission.view.label, new.one');
    const name = buildPersonColumns(t, handlers).find((column) => column.field === 'subject_name');
    expect(name?.valueGetter?.(person({ subject_name: '' }))).toBe(RAVI);
  });
});
