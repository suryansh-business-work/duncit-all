// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The plan requests table. The shared table is @duncit/table's subject and the
 * status dialog has its own spec, so both are stand-ins that hand back what the
 * table gives them; each column and the save path run against real rows.
 */
interface Column {
  field: string;
  type: string;
  valueGetter?: (row: Row) => unknown;
  cellRenderer?: (row: Row) => ReactNode;
  options?: { value: string; label: string }[];
}
interface Row {
  id: string;
  plan: 'BASIC' | 'SMART' | 'AI_SMART_PLUS';
  name: string;
  email: string;
  phone_extension: string;
  phone_number: string;
  description: string;
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';
  note: string;
  created_at: string;
}
interface FormProps {
  name: string | null;
  initial: { status: string; note: string };
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: { status: string; note: string }) => Promise<void>;
}

const mocks = vi.hoisted(() => ({
  columns: [] as Column[],
  tableProps: {} as Record<string, unknown>,
  form: null as unknown as FormProps,
  setStatus: vi.fn(),
  saving: false,
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useApolloClient: () => ({}),
  useMutation: () => [mocks.setStatus, { loading: mocks.saving }],
}));
vi.mock('@duncit/table', () => ({
  useApolloTableFetch: () => 'fetch-rows',
  DuncitTable: (props: { columns: Column[] } & Record<string, unknown>) => {
    mocks.columns = props.columns;
    mocks.tableProps = props;
    return null;
  },
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: mocks.notifyError,
  notifySuccess: mocks.notifySuccess,
}));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  logs: { portal: { venues: { warn: mocks.warn } } },
}));
vi.mock('../../../src/pages/plan-requests/plan-request-status', () => ({
  PlanRequestStatusForm: (props: FormProps) => {
    mocks.form = props;
    return null;
  },
}));

import PlanRequestsTable from '../../../src/pages/plan-requests/PlanRequestsTable';

const ROW: Row = {
  id: 'r1',
  plan: 'AI_SMART_PLUS',
  name: 'Asha Verma',
  email: 'asha@brewlab.in',
  phone_extension: '+91',
  phone_number: '9876543210',
  description: 'Two cafes, we want the cameras.',
  status: 'CONTACTED',
  note: 'Call after 5',
  created_at: '2026-12-20T10:00:00.000Z',
};
const column = (field: string) => mocks.columns.find((c) => c.field === field) as Column;

function setup(refetch: (() => void) | null = vi.fn()) {
  const refetchRef = { current: refetch };
  const onChanged = vi.fn();
  render(<PlanRequestsTable refetchRef={refetchRef} onChanged={onChanged} />);
  return { refetchRef, onChanged };
}

/** Clicks Update on `row`, as the actions cell draws it. */
function openRequest(row: Row) {
  const { unmount } = render(<>{column('actions').cellRenderer?.(row)}</>);
  fireEvent.click(screen.getByRole('button', { name: `Update the request from ${row.name}` }));
  unmount();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.saving = false;
});
afterEach(cleanup);

describe('PlanRequestsTable', () => {
  it('pages the server table, newest first, searchable', () => {
    setup();
    expect(mocks.tableProps).toMatchObject({
      tableId: 'venues-plan-requests',
      ariaLabel: 'Plan requests',
      fetchRows: 'fetch-rows',
      defaultSort: { field: 'created_at', dir: 'desc' },
      searchPlaceholder: 'Search name, email or mobile',
      emptyText: 'No venue has asked to buy a plan yet.',
    });
    expect((mocks.tableProps.getRowId as (r: Row) => string)(ROW)).toBe('r1');
  });

  it('shows when it came, the plan, who sent it, the message, the status and the note', () => {
    setup();
    expect(mocks.columns.map((c) => c.field)).toEqual([
      'created_at',
      'plan',
      'name',
      'email',
      'phone_number',
      'description',
      'status',
      'note',
      'actions',
    ]);
    expect(column('created_at').valueGetter?.(ROW)).toBe('at 2026-12-20T10:00:00.000Z');
    expect(column('phone_number').valueGetter?.(ROW)).toBe('+91 9876543210');
    expect(column('actions').type).toBe('actions');
  });

  it('names each plan as the website does and filters by the paid plans only', () => {
    setup();
    expect(column('plan').valueGetter?.(ROW)).toBe('AI Smart Plus');
    expect(column('plan').valueGetter?.({ ...ROW, plan: 'BASIC' })).toBe('Basic');
    expect(column('plan').options).toEqual([
      { value: 'BASIC', label: 'Basic' },
      { value: 'SMART', label: 'Smart' },
      { value: 'AI_SMART_PLUS', label: 'AI Smart Plus' },
    ]);
  });

  it('says each status in words and filters by all four', () => {
    setup();
    expect(column('status').valueGetter?.(ROW)).toBe('Contacted');
    expect(column('status').valueGetter?.({ ...ROW, status: 'CONVERTED' })).toBe('Bought a plan');
    expect(column('status').options?.map((o) => o.value)).toEqual(['NEW', 'CONTACTED', 'CONVERTED', 'NOT_INTERESTED']);
    expect(column('status').options?.map((o) => o.label)).toEqual(['New', 'Contacted', 'Bought a plan', 'Not interested']);
  });

  it('keeps the dialog closed until Update is clicked, then opens it on that request', () => {
    setup();
    expect(mocks.form.name).toBeNull();
    expect(mocks.form.initial).toEqual({ status: 'NEW', note: '' });
    openRequest(ROW);
    expect(mocks.form.name).toBe('Asha Verma');
    expect(mocks.form.initial).toEqual({ status: 'CONTACTED', note: 'Call after 5' });
  });

  it('saves the new status and note, then closes and refreshes the table and the counts', async () => {
    mocks.setStatus.mockResolvedValue({});
    const { refetchRef, onChanged } = setup();
    openRequest(ROW);
    await act(() => mocks.form.onSubmit({ status: 'CONVERTED', note: 'Paid for the year' }));
    expect(mocks.setStatus).toHaveBeenCalledWith({ variables: { input: { id: 'r1', status: 'CONVERTED', note: 'Paid for the year' } } });
    expect(mocks.notifySuccess).toHaveBeenCalledWith('Request updated');
    expect(refetchRef.current).toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalled();
    expect(mocks.form.name).toBeNull();
  });

  it('says why a save was refused, logs it and keeps the dialog open', async () => {
    mocks.setStatus.mockRejectedValue(new Error('Access Denied'));
    const { onChanged } = setup();
    openRequest(ROW);
    await act(() => mocks.form.onSubmit({ status: 'NOT_INTERESTED', note: '' }));
    expect(mocks.notifyError).toHaveBeenCalledWith('Access Denied');
    expect(mocks.warn).toHaveBeenCalledWith('venuePlanRequests', 'setStatus', { msg: 'Plan request status change failed', reason: 'Access Denied' });
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
    expect(mocks.form.name).toBe('Asha Verma');
  });

  it('closes on Cancel without saving', () => {
    setup();
    openRequest(ROW);
    act(() => mocks.form.onClose());
    expect(mocks.form.name).toBeNull();
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it('saves nothing when no request is open', async () => {
    setup();
    await act(() => mocks.form.onSubmit({ status: 'CONTACTED', note: '' }));
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it('holds the dialog while a save is on its way', () => {
    mocks.saving = true;
    setup();
    expect(mocks.form.submitting).toBe(true);
  });

  it('survives a table that has not handed back its refetch yet', async () => {
    mocks.setStatus.mockResolvedValue({});
    const { onChanged } = setup(null);
    openRequest(ROW);
    await act(() => mocks.form.onSubmit({ status: 'CONTACTED', note: '' }));
    expect(onChanged).toHaveBeenCalled();
  });
});
