import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { deleteAudienceListMock, duplicateAudienceListMock, makeAudienceListRow } from '../mocks';
import { __setTableRows } from './table-mock';

/** What the page asked the table to fetch: which document, and with which kind. */
const fetchMock = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchMock.calls.push(args);
      return mock.useApolloTableFetch();
    },
  };
});
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date) => `fmt:${d.toISOString()}` }),
}));
const navigateMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigateMock.fn,
}));
const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
}));

import AudienceListsPage from '../../src/pages/target-audience-page/AudienceListsPage';
import { getAudienceListColumns } from '../../src/pages/target-audience-page/audience-list-columns';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const crmRow = makeAudienceListRow({ id: 'l1', kind: 'CRM', name: 'Pune venues', mode: 'GROWING', lead_types: ['VENUE_LEAD', 'HOST_LEAD'], filters: [] });

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  navigateMock.fn.mockClear();
  dialogsMock.notifySuccess.mockClear();
});

describe('AudienceListsPage, of CRM leads', () => {
  it('asks for CRM lists only, and shows what each draws from and how it updates', async () => {
    __setTableRows([crmRow]);
    renderWithProviders(<AudienceListsPage kind="CRM" />);
    expect(screen.getByRole('heading', { name: 'CRM Audience' })).toBeInTheDocument();
    expect(screen.getByText('Saved lists of CRM leads.')).toBeInTheDocument();
    expect(fetchMock.calls[0][2]).toBe('audienceListsTable');
    expect(fetchMock.calls[0][3]).toEqual({ extraVariables: { kind: 'CRM' } });

    const row = await screen.findByTestId('table-row');
    expect(within(row).getByTestId('cell-lead_types')).toHaveTextContent('Venue leads, Host leads');
    expect(within(row).getByTestId('cell-mode')).toHaveTextContent('Live, add only');
    expect(within(row).queryByTestId('cell-criteria')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('rowclick-0'));
    expect(navigateMock.fn).toHaveBeenCalledWith('/audience/l1');
  });

  it('says so when there are none, and starts the CRM wizard', async () => {
    renderWithProviders(<AudienceListsPage kind="CRM" />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No CRM lists yet. Create one to get started.');
    fireEvent.click(screen.getByRole('button', { name: /Create list/ }));
    expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm/new');
  });

  it('goes back to the two kinds', async () => {
    renderWithProviders(<AudienceListsPage kind="CRM" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Back to Audiences' }));
    expect(navigateMock.fn).toHaveBeenCalledWith('/audience');
  });

  it('deletes one, naming it', async () => {
    __setTableRows([crmRow]);
    renderWithProviders(<AudienceListsPage kind="CRM" />, { mocks: [deleteAudienceListMock('l1')] });
    await screen.findByTestId('table-row');
    fireEvent.click(screen.getByRole('button', { name: 'Delete list' }));
    expect(await screen.findByText('“Pune venues” will be removed. Nobody in it is affected.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('“Pune venues” deleted'));
  });
});

describe('AudienceListsPage, of Duncit accounts', () => {
  it('asks for In-App lists only', async () => {
    renderWithProviders(<AudienceListsPage kind="IN_APP" />);
    await screen.findByTestId('table-empty');
    expect(fetchMock.calls[0][3]).toEqual({ extraVariables: { kind: 'IN_APP' } });
  });
});

describe('the columns', () => {
  const columns = (kind: 'IN_APP' | 'CRM') => getAudienceListColumns({ kind, formatDate: String, onDelete: vi.fn(), onDuplicate: vi.fn() }, t);
  const column = (kind: 'IN_APP' | 'CRM', field: string) => columns(kind).find((one) => one.field === field);

  it('count people in one kind and leads in the other', () => {
    expect(column('IN_APP', 'member_count')?.headerName).toBe('People');
    expect(column('CRM', 'member_count')?.headerName).toBe('Leads');
  });

  it('let a list be found by how it updates, whichever kind it is', () => {
    for (const kind of ['IN_APP', 'CRM'] as const) {
      const mode = column(kind, 'mode');
      expect(mode).toMatchObject({ type: 'enum', options: [{ value: 'LIVE' }, { value: 'FIXED' }, { value: 'GROWING' }] });
      expect(mode?.valueGetter?.(makeAudienceListRow({ mode: 'FIXED' }))).toBe('Fixed');
    }
  });

  it('opening the copy from a row does not also open the list', () => {
    const onDuplicate = vi.fn();
    const onRow = vi.fn();
    const actions = getAudienceListColumns({ kind: 'CRM', formatDate: String, onDelete: vi.fn(), onDuplicate }, t).find((one) => one.field === 'actions');
    render(<div role="presentation" onClick={onRow}>{actions?.cellRenderer?.(crmRow)}</div>);
    fireEvent.click(screen.getByLabelText('Duplicate as Fixed'));
    expect(onDuplicate).toHaveBeenCalledWith(crmRow);
    expect(onRow).not.toHaveBeenCalled();
  });
});

describe('Duplicate as Fixed', () => {
  const open = async (mocks: Parameters<typeof renderWithProviders>[1] = {}) => {
    __setTableRows([makeAudienceListRow({ id: 'l1', name: 'Pune regulars' })]);
    renderWithProviders(<AudienceListsPage kind="IN_APP" />, mocks);
    await screen.findByTestId('table-row');
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate as Fixed' }));
    return screen.findByRole('dialog', { name: 'Duplicate as a Fixed list' });
  };
  const nameField = () => screen.getByLabelText(/Name of the copy/);
  const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));

  it('says what the copy will hold and suggests a name for it', async () => {
    await open();
    expect(screen.getByText('Copies whoever “Pune regulars” holds right now. The copy never changes; the original is left as it is.')).toBeInTheDocument();
    expect(nameField()).toHaveValue('Pune regulars (fixed)');
  });

  it('makes the copy under the name typed, and says it is there', async () => {
    await open({ mocks: [duplicateAudienceListMock('Pune, 30 Nov')] });
    fireEvent.change(nameField(), { target: { value: '  Pune, 30 Nov ' } });
    confirm();
    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('“Pune, 30 Nov” saved'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('refuses a copy with no name or too long a one, before asking the server', async () => {
    await open();
    fireEvent.change(nameField(), { target: { value: '   ' } });
    confirm();
    expect(await screen.findByText('Give the copy a name')).toBeInTheDocument();
    fireEvent.change(nameField(), { target: { value: 'x'.repeat(121) } });
    confirm();
    expect(await screen.findByText('Keep the name under 120 characters')).toBeInTheDocument();
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps the dialog open with the reason when it fails', async () => {
    await open({ mocks: [duplicateAudienceListMock('Pune regulars (fixed)', { failWith: 'Audience list not found' })] });
    confirm();
    expect(await screen.findByText('Audience list not found')).toBeInTheDocument();
    expect(nameField()).toHaveValue('Pune regulars (fixed)');
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('can be called off', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
