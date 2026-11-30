import '../helpers/agGridEnv';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { logs } from '@duncit/logs';
import type { WaSelection } from '@duncit/utils';
import { WA_AI_JOB, WA_START_AI_TAGGING } from '@/components/wa-shared/waOps.gql';
import { WA_CLEAN_DATA, WA_DELETE_SELECTED_USER_LEADS, WA_DELETE_USER_LEADS, WA_IMPORT_USER_LEADS, WA_LEAD_STATS } from '@/pages/tools/whatsapp/whatsappQueries';
import CleanDataButton from '@/pages/user-leads/CleanDataButton';
import UserLeadsPage from '@/pages/user-leads/UserLeadsPage';
import { WA_BULK_UPDATE, WA_COUNT_LEADS, WA_EXPORT_LEADS, WA_LEADS_PAGE, type LeadRow } from '@/pages/user-leads/waLeads.gql';
import { facetsMock, leadRow, listsMock, opsMock } from '../fixtures/waLeads';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { downloadBase64File, notifySuccess, notifyError, grid, sent } = vi.hoisted(() => ({
  downloadBase64File: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  grid: { select: null as ((rows: unknown[]) => void) | null, openRow: null as ((row: unknown) => void) | null },
  sent: { selection: null as unknown, count: 0 },
}));

vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), downloadBase64File }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess, notifyError }));
vi.mock('@/components/wa-shared/WaOpsButtons', () => ({ default: () => <div data-testid="ops-buttons" /> }));
// The wizard has its own suite; here it only shows who it was opened for.
vi.mock('@/pages/user-leads/send/BulkSendDialog', () => ({
  default: ({ open, selection, count, onCreated, onClose }: { open: boolean; selection: WaSelection; count: number; onCreated: (id: string) => void; onClose: () => void }) => {
    if (!open) return null;
    sent.selection = selection;
    sent.count = count;
    return (
      <div role="dialog" aria-label="bulk send">
        <button type="button" onClick={() => onCreated('b1')}>
          created
        </button>
        <button type="button" onClick={onClose}>
          close send
        </button>
      </div>
    );
  },
}));
// The real table; ticks and row clicks are driven through its own handlers.
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    if (props.tableId === 'crm-user-leads') {
      grid.select = props.selection?.onChange as typeof grid.select;
      grid.openRow = props.onRowClick as typeof grid.openRow;
    }
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable };
});

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const FOREVER = { maxUsageCount: Number.POSITIVE_INFINITY };

const inputs = vi.fn((_variables: Record<string, unknown>) => true);
const leadsMock = (rows: LeadRow[] = [leadRow()], total = rows.length): MockedResponse => ({
  request: { query: WA_LEADS_PAGE, variables: inputs },
  ...FOREVER,
  result: { data: { waUserLeads: { __typename: 'WaUserLeadPage', total, items: rows.map((row) => ({ __typename: 'WaUserLead', ...row })) } } },
});
const statsMock = (): MockedResponse => ({
  request: { query: WA_LEAD_STATS },
  ...FOREVER,
  result: { data: { waLeadStats: { __typename: 'WaLeadStats', total_leads: 1200, total_communities: 8, total_groups: 42, total_contacts: 3100 } } },
});
const jobMock = (job: object | null = null): MockedResponse => ({
  request: { query: WA_AI_JOB },
  ...FOREVER,
  result: { data: { waAiJob: job } },
});
const base = () => [statsMock(), facetsMock(), listsMock(), opsMock(), jobMock(), leadsMock()];

const renderPage = async (mocks: MockedResponse[] = [], route = '/user-leads', defaults = base()) => {
  renderWithApollo(<UserLeadsPage />, [...mocks, ...defaults], { route });
  await screen.findByText('Asha Rao');
};
const lastInput = () => inputs.mock.calls.at(-1)?.[0].input as Record<string, unknown>;
const bar = () => within(screen.getByTestId('wa-bulk-bar'));
const tick = (rows: LeadRow[] = [leadRow()]) => act(() => grid.select?.(rows));
const importInput = () => screen.getByTestId('wa-import-input') as HTMLInputElement;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  for (const spy of [inputs, downloadBase64File, notifySuccess, notifyError]) spy.mockClear();
  sent.selection = null;
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('WhatsApp Leads', () => {
  it('shows the heading, the counters, the health buttons and the leads, newest first', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'WhatsApp Leads' })).toBeInTheDocument();
    expect(await screen.findByText('1,200')).toBeInTheDocument();
    expect(screen.getByText('Total Leads')).toBeInTheDocument();
    expect(screen.getByTestId('ops-buttons')).toBeInTheDocument();
    expect(lastInput()).toEqual({ search: null, filters: [], advanced: null, list_id: null, page: 1, page_size: 25, sort_by: 'imported_at', sort_dir: 'desc' });
  });

  it('opens the tab the URL names and puts the chosen one there', async () => {
    renderWithApollo(<UserLeadsPage />, base(), { route: '/user-leads?selectedtab=lists' });
    expect(await screen.findByTestId('wa-lists-tab')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Leads' }));
    expect(await screen.findByTestId('wa-leads-tab')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('selectedtab=leads');
    fireEvent.click(screen.getByRole('tab', { name: 'Bulk sends' }));
    expect(await screen.findByTestId('wa-broadcasts-tab')).toBeInTheDocument();
  });

  it('says there are no leads when the server answers with none', async () => {
    renderWithApollo(<UserLeadsPage />, [
      { request: { query: WA_LEADS_PAGE, variables: inputs }, ...FOREVER, result: { data: { waUserLeads: null } } },
      ...base(),
    ]);
    expect(await screen.findByText(/No WhatsApp leads yet/)).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Export 0' })).toBeDisabled();
  });

  it('opens a lead from its row, and its edit tab from its pencil', async () => {
    await renderPage();
    fireEvent.click(screen.getByLabelText('Edit lead'));
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads/l1?selectedtab=edit');
    act(() => grid.openRow?.(leadRow({ id: 'l7' })));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/user-leads\/l7$/);
  });
});

describe('filters', () => {
  it('reads the leads of a quick chip, marks it pressed, and drops it again', async () => {
    await renderPage();
    const chip = screen.getByRole('button', { name: 'Replied' });
    fireEvent.click(chip);
    await waitFor(() => expect(lastInput().advanced).toEqual({ match: 'ALL', rules: [{ field: 'has_replied', op: 'is_true' }], groups: [] }));
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(chip);
    await waitFor(() => expect(lastInput().advanced).toBeNull());
  });

  it('applies the advanced filter, badges its rules, names them, and removes one', async () => {
    await renderPage([{ request: { query: WA_COUNT_LEADS, variables: () => true }, ...FOREVER, result: { data: { waCountLeads: 12 } } }]);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const values = await screen.findByRole('combobox', { name: 'Values' });
    fireEvent.change(values, { target: { value: 'Lucknow' } });
    fireEvent.blur(values);
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    const rule = { field: 'city', op: 'in', value: null, values: ['Lucknow'] };
    await waitFor(() => expect(lastInput().advanced).toEqual({ match: 'ALL', rules: [rule], groups: [] }));
    const summary = within(screen.getByTestId('wa-filter-summary'));
    const chip = summary.getByText('City is any of Lucknow').closest('.MuiChip-root') as HTMLElement;
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    await waitFor(() => expect(lastInput().advanced).toBeNull());
    expect(screen.queryByTestId('wa-filter-summary')).toBeNull();
  });

  it('closes the filter without applying it', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('wa-filter-panel')).toBeNull());
    expect(lastInput().advanced).toBeNull();
  });

  it('shows the leads of the list in the URL, by name, and leaves the list', async () => {
    await renderPage([], '/user-leads?list=m1');
    expect(await screen.findByText('List: Sunday walkers')).toBeInTheDocument();
    expect(lastInput().list_id).toBe('m1');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(lastInput().list_id).toBeNull());
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/user-leads$/);
  });

  it('still says a list is open when its name is not known', async () => {
    await renderPage([], '/user-leads?list=gone');
    const chip = (await screen.findByText('List: A list')).closest('.MuiChip-root') as HTMLElement;
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    await waitFor(() => expect(lastInput().list_id).toBeNull());
  });

  it('turns the chips off, and says why, while the filter matches any of several groups', async () => {
    const replied = { field: 'has_replied', op: 'is_true', value: null, values: [] };
    window.sessionStorage.setItem('crm.whatsapp-leads.view', JSON.stringify({ filter: { match: 'ANY', rules: [replied], groups: [{ match: 'ALL', rules: [replied] }] }, quick: [] }));
    await renderPage();
    expect(screen.getByRole('button', { name: 'Never messaged' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('group', { name: 'Quick filters' })).toHaveAttribute('title', expect.stringContaining('Quick filters are off'));
  });
});

describe('the bulk bar', () => {
  it('does nothing until leads are picked', async () => {
    await renderPage();
    expect(bar().getByRole('status')).toHaveTextContent('Tick leads to act on them');
    for (const name of ['Send message', 'Edit', 'Tag with AI', 'Delete']) expect(bar().getByRole('button', { name })).toBeDisabled();
  });

  it('sends to the ticked leads, and opens the bulk send it created', async () => {
    await renderPage();
    tick([leadRow(), leadRow({ id: 'l2' })]);
    expect(bar().getByRole('status')).toHaveTextContent('2 selected');
    fireEvent.click(bar().getByRole('button', { name: 'Send message' }));
    expect(sent).toEqual({ selection: { ids: ['l1', 'l2'] }, count: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'created' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/user-leads\/broadcasts\/b1$/);
  });

  it('sends to every lead the view matches, filter and list included', async () => {
    await renderPage([leadsMock([leadRow()], 840)], '/user-leads?list=m1');
    fireEvent.click(screen.getByRole('button', { name: 'Replied' }));
    await waitFor(() => expect(lastInput().advanced).not.toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Select all 840 matching' }));
    expect(bar().getByRole('status')).toHaveTextContent('840 selected');
    fireEvent.click(bar().getByRole('button', { name: 'Send message' }));
    expect(sent.selection).toEqual({
      all_matching: true,
      query: { search: null, filters: [], advanced: { match: 'ALL', rules: [{ field: 'has_replied', op: 'is_true' }], groups: [] }, list_id: 'm1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'close send' }));
    expect(bar().getByRole('button', { name: 'Delete' })).toBeEnabled();
    fireEvent.click(bar().getByRole('button', { name: 'Clear selection' }));
    expect(bar().getByRole('status')).toHaveTextContent('Tick leads to act on them');
  });

  it('edits the picked leads, reports how many changed, and reads them again', async () => {
    const updated = vi.fn(() => ({ data: { waBulkUpdateLeads: 1 } }));
    await renderPage([{ request: { query: WA_BULK_UPDATE, variables: { input: { selection: { ids: ['l1'] }, city: 'Pune' } } }, result: updated }]);
    tick();
    fireEvent.click(bar().getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit 1 lead' }));
    fireEvent.change(dialog.getByRole('combobox', { name: 'City' }), { target: { value: 'Pune' } });
    const reads = inputs.mock.calls.length;
    fireEvent.click(dialog.getByRole('button', { name: 'Change 1 lead' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('1 lead changed.'));
    expect(updated).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(inputs.mock.calls.length).toBeGreaterThan(reads));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('claims no change when the server answers without a count', async () => {
    await renderPage([{ request: { query: WA_BULK_UPDATE, variables: () => true }, result: { data: { waBulkUpdateLeads: null } } }]);
    tick();
    fireEvent.click(bar().getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit 1 lead' }));
    fireEvent.change(dialog.getByRole('combobox', { name: 'City' }), { target: { value: 'Pune' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Change 1 lead' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('0 leads changed.'));
  });

  it('keeps the edit open with the reason when the server refuses it', async () => {
    await renderPage([{ request: { query: WA_BULK_UPDATE, variables: () => true }, result: { errors: [new GraphQLError('No lead matches this selection.')] } }]);
    tick();
    fireEvent.click(bar().getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit 1 lead' }));
    fireEvent.change(dialog.getByRole('combobox', { name: 'City' }), { target: { value: 'Pune' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Change 1 lead' }));
    expect(await dialog.findByText('No lead matches this selection.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('tags the picked leads with AI', async () => {
    const job = { __typename: 'WaAiJob', id: 'j1', mode: 'LEADS', status: 'DONE', total: 1, processed: 1, tagged: 1, error: null, started_at: null, finished_at: null };
    const started = vi.fn(() => ({ data: { waStartAiTagging: { ...job, status: 'RUNNING' } } }));
    await renderPage([{ request: { query: WA_START_AI_TAGGING, variables: { input: { mode: 'LEADS', selection: { ids: ['l1'] } } } }, result: started }]);
    tick();
    fireEvent.click(bar().getByRole('button', { name: 'Tag with AI' }));
    await waitFor(() => expect(started).toHaveBeenCalledTimes(1));
  });

  it('exports exactly what the view shows', async () => {
    const exported = vi.fn((_variables: Record<string, unknown>) => true);
    await renderPage([{ request: { query: WA_EXPORT_LEADS, variables: exported }, result: { data: { waExportUserLeads: 'QkFTRTY0' } } }], '/user-leads?list=m1');
    fireEvent.click(bar().getByRole('button', { name: 'Export 1' }));
    await waitFor(() => expect(downloadBase64File).toHaveBeenCalledWith('QkFTRTY0', 'whatsapp-leads.xlsx', XLSX_MIME));
    expect(exported).toHaveBeenCalledWith({ query: { search: null, filters: [], advanced: null, list_id: 'm1' } });
  });

  it('downloads nothing when the server has no file', async () => {
    const answered = vi.fn(() => ({ data: { waExportUserLeads: '' } }));
    await renderPage([{ request: { query: WA_EXPORT_LEADS, variables: () => true }, result: answered }]);
    fireEvent.click(bar().getByRole('button', { name: 'Export 1' }));
    await waitFor(() => expect(answered).toHaveBeenCalledTimes(1));
    expect(downloadBase64File).not.toHaveBeenCalled();
  });

  it('shows why an export failed, until it is closed', async () => {
    const logError = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    await renderPage([{ request: { query: WA_EXPORT_LEADS, variables: () => true }, result: { errors: [new GraphQLError('Too many leads to export.')] } }]);
    fireEvent.click(bar().getByRole('button', { name: 'Export 1' }));
    const alert = (await screen.findByText('Too many leads to export.')).closest('[role="alert"]') as HTMLElement;
    expect(logError).toHaveBeenCalledWith('WaLeads', 'export', expect.anything());
    fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Too many leads to export.')).toBeNull();
  });

  it('deletes the ticked leads after a yes', async () => {
    const deleted = vi.fn(() => ({ data: { waDeleteUserLeads: 2 } }));
    await renderPage([{ request: { query: WA_DELETE_USER_LEADS, variables: { ids: ['l1', 'l2'] } }, result: deleted }]);
    tick([leadRow(), leadRow({ id: 'l2' })]);
    fireEvent.click(bar().getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete 2 leads?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Deleted 2 leads.'));
    expect(deleted).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(bar().getByRole('status')).toHaveTextContent('Tick leads to act on them'));
  });

  it('deletes rows From to To of the view, counted in the order it shows', async () => {
    const deleted = vi.fn(() => ({ data: { waDeleteSelectedUserLeads: 350 } }));
    const selection = { query: { search: null, filters: [], advanced: null, list_id: null, sort_by: 'imported_at', sort_dir: 'desc' }, row_from: 51, row_to: 400 };
    await renderPage([
      leadsMock([leadRow()], 840),
      { request: { query: WA_DELETE_SELECTED_USER_LEADS, variables: { selection, expected: 350 } }, result: deleted },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Select rows' }));
    const rows = within(await screen.findByRole('dialog', { name: 'Select rows' }));
    expect(rows.getByText('Rows are counted in the order shown. This view has 840 rows.')).toBeInTheDocument();
    fireEvent.change(rows.getByTestId('row-range-from'), { target: { value: '51' } });
    fireEvent.change(rows.getByTestId('row-range-to'), { target: { value: '400' } });
    fireEvent.click(rows.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(bar().getByRole('status')).toHaveTextContent('350 selected: rows 51 to 400'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(bar().getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete 350 leads?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Deleted 350 leads.'));
    expect(deleted).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(bar().getByRole('status')).toHaveTextContent('Tick leads to act on them'));
  });

  it('closes the row picker without picking', async () => {
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Select rows' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Select rows' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bar().getByRole('status')).toHaveTextContent('Tick leads to act on them');
  });

  it('deletes every matching lead, and keeps the reason when the set changed meanwhile', async () => {
    const reason = 'The selection now holds 841 leads, not 840. Nothing was deleted. Select the leads again.';
    const selection = { all_matching: true, query: { search: null, filters: [], advanced: null, list_id: null } };
    await renderPage([
      leadsMock([leadRow()], 840),
      { request: { query: WA_DELETE_SELECTED_USER_LEADS, variables: { selection, expected: 840 } }, result: { errors: [new GraphQLError(reason)] } },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Select all 840 matching' }));
    fireEvent.click(bar().getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete 840 leads?' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
    expect(await dialog.findByText(reason)).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('deletes one lead from its row, or leaves it', async () => {
    await renderPage();
    fireEvent.click(screen.getByLabelText('Delete lead'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete this lead?' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('New, Import and Clean', () => {
  it('opens the create dialog and closes it again on Cancel', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    expect(await screen.findByText('New user lead')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('New user lead')).toBeNull());
  });

  it('opens the file picker', async () => {
    const pickerClick = vi.spyOn(HTMLInputElement.prototype, 'click');
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(pickerClick.mock.instances[0]).toBe(importInput());
  });

  it.each([
    [{ __typename: 'WaImportResult', imported: 2, duplicates: 1, skipped: 3 }, 'Imported 2 new, 1 already there, 3 with no valid number.'],
    [null, 'Imported 0 new, 0 already there, 0 with no valid number.'],
  ])('uploads the picked file and reports the counts', async (counts, message) => {
    await renderPage([{ request: { query: WA_IMPORT_USER_LEADS, variables: { file_base64: 'aGk=' } }, result: { data: { waImportUserLeads: counts } } }]);
    const reads = inputs.mock.calls.length;
    fireEvent.change(importInput(), { target: { files: [new File(['hi'], 'leads.xlsx', { type: XLSX_MIME })] } });
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(message));
    expect(importInput().value).toBe('');
    await waitFor(() => expect(inputs.mock.calls.length).toBeGreaterThan(reads));
  });

  it('says an import failed and logs it', async () => {
    const logError = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    await renderPage([{ request: { query: WA_IMPORT_USER_LEADS, variables: { file_base64: 'aGk=' } }, result: { errors: [new GraphQLError('This is not a spreadsheet.')] } }]);
    fireEvent.change(importInput(), { target: { files: [new File(['hi'], 'leads.xlsx', { type: XLSX_MIME })] } });
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('This is not a spreadsheet.'));
    expect(logError).toHaveBeenCalledWith('user-leads', 'onImport', expect.objectContaining({ msg: 'Failed to import user leads' }));
  });

  it('ignores a picker closed without a file', async () => {
    await renderPage();
    fireEvent.change(importInput(), { target: { files: [] } });
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('cleans the leads after a yes and reports what went', async () => {
    await renderPage([
      { request: { query: WA_CLEAN_DATA }, result: { data: { waCleanData: { __typename: 'WaCleanResult', removed_invalid: 2, removed_duplicates: 3, removed_contacts: 0, remaining: 95 } } } },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clean now' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Removed 2 invalid and 3 duplicate leads. 95 remain.'));
  });

  it('claims no cleaning when the server answers with nothing', async () => {
    const cleaned = vi.fn(() => ({ data: { waCleanData: null } }));
    const onCleaned = vi.fn();
    renderWithApollo(<CleanDataButton onCleaned={onCleaned} />, [{ request: { query: WA_CLEAN_DATA }, result: cleaned }]);
    fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clean now' }));
    await waitFor(() => expect(cleaned).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Clean' })).toBeEnabled());
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
    expect(onCleaned).not.toHaveBeenCalled();
  });

  it('does not clean on Cancel, and says why a clean failed', async () => {
    vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    await renderPage([{ request: { query: WA_CLEAN_DATA }, result: { errors: [new GraphQLError('Cleaning is busy.')] } }]);
    fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(notifyError).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clean now' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Cleaning is busy.'));
  });
});
