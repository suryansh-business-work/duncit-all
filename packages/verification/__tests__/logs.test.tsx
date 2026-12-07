/**
 * The verification trail: what each vendor, check and outcome reads as, which
 * colour an outcome takes, and what the table asks the server for.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const fetchCalls: unknown[][] = [];
vi.mock('@duncit/table', () => ({
  useApolloTableFetch: (...args: unknown[]) => {
    fetchCalls.push(args);
    return vi.fn();
  },
  DuncitTable: ({ columns, emptyText, searchPlaceholder, tableId, getRowId }: Record<string, unknown>) => (
    <section data-testid="table">
      <output data-testid="table-id">{String(tableId)}</output>
      <output data-testid="columns">{(columns as { field: string }[]).map((c) => c.field).join(',')}</output>
      <output data-testid="empty">{String(emptyText)}</output>
      <output data-testid="search">{String(searchPlaceholder)}</output>
      <output data-testid="row-id">{(getRowId as (row: { id: string }) => string)({ id: 'log-1' })}</output>
    </section>
  ),
}));
// The table reads the admin's date format; the column test above checks how it is used.
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (iso: string) => iso }),
}));

const { DAILY_CHECKS_RANGE, KYC_VENDOR_MODES, logActionKey, logOutcomeKey, logOutcomeTone, logVendorKey, VERIFICATION_LOG_OUTCOMES } = await import('../src');
const { VerificationLogsTable, verificationLogColumns, VERIFICATION_LOGS_TABLE, useVerificationTranslation } = await import('../src/logs-mui');
const { fallbackT } = await import('../src/mui');
type VerificationLogRow = import('../src').VerificationLogRow;

const row = (over: Partial<VerificationLogRow> = {}): VerificationLogRow => ({
  id: 'log-1',
  user_id: 'u1',
  user_name: 'Asha Rao',
  actor_id: null,
  actor_name: '',
  type: 'PAN',
  vendor: 'SANDBOX',
  action: 'PAN_CHECK',
  outcome: 'MISMATCH',
  message: 'Name on record: A RAO',
  detail_last4: '234F',
  test_mode: true,
  created_at: '2026-12-06T10:00:00.000Z',
  ...over,
});

const columns = (forOnePerson = false) =>
  verificationLogColumns({ t: fallbackT, formatDateTime: (iso) => `at ${iso}`, forOnePerson });
const column = (field: string, forOnePerson = false) => {
  const found = columns(forOnePerson).find((c) => c.field === field);
  if (!found) throw new Error(`no ${field} column`);
  return found;
};

describe('trail vocabulary', () => {
  it('names every vendor, check and outcome from the bundle', () => {
    expect(fallbackT(logVendorKey('SUREPASS'))).toBe('Surepass');
    expect(fallbackT(logActionKey('AADHAAR_VERIFY'))).toBe('Aadhaar OTP check');
    for (const outcome of VERIFICATION_LOG_OUTCOMES) {
      expect(fallbackT(logOutcomeKey(outcome))).not.toBe(logOutcomeKey(outcome));
    }
  });

  it('colours a pass green, a refusal red and "an admin will look" amber', () => {
    expect(logOutcomeTone('MATCHED')).toBe('success');
    expect(logOutcomeTone('APPROVED')).toBe('success');
    for (const refusal of ['INVALID', 'REJECTED', 'FAILED', 'WRONG_OTP']) expect(logOutcomeTone(refusal)).toBe('error');
    for (const review of ['MISMATCH', 'ERROR', 'IN_PROGRESS']) expect(logOutcomeTone(review)).toBe('pending');
    expect(logOutcomeTone('SENT')).toBe('neutral');
    expect(logOutcomeTone('CHANGED')).toBe('neutral');
    // A newer server outcome this build does not know yet still draws, uncoloured.
    expect(logOutcomeTone('SOMETHING_NEW')).toBe('neutral');
    expect(logOutcomeTone('toString')).toBe('neutral');
  });

  it('lists the outcomes in the order the server’s VerificationLog model allows them', () => {
    expect(VERIFICATION_LOG_OUTCOMES).toEqual([
      'SENT', 'MATCHED', 'MISMATCH', 'INVALID', 'WRONG_OTP', 'ERROR', 'IN_PROGRESS', 'FAILED', 'APPROVED', 'REJECTED', 'CHANGED',
    ]);
  });

  it('offers the four vendor modes and the caps the server holds to', () => {
    expect(KYC_VENDOR_MODES).toEqual(['NONE', 'SANDBOX', 'CASHFREE', 'SUREPASS']);
    expect(DAILY_CHECKS_RANGE).toEqual({ min: 1, max: 10 });
  });
});

describe('verificationLogColumns', () => {
  it('reads each cell from the row in the reader’s words', () => {
    const r = row();
    expect(column('created_at').valueGetter?.(r)).toBe('at 2026-12-06T10:00:00.000Z');
    expect(column('user_name').valueGetter?.(r)).toBe('Asha Rao');
    expect(column('action').valueGetter?.(r)).toBe('PAN check');
    expect(column('type').valueGetter?.(r)).toBe('PAN');
    expect(column('vendor').valueGetter?.(r)).toBe('Sandbox');
    expect(column('outcome').valueGetter?.(r)).toBe('Name differs');
    expect(column('test_mode').valueGetter?.(r)).toBe('Test');
    expect(column('message').valueGetter?.(r)).toBe('Name on record: A RAO');
  });

  it('names the system when nobody is attached, and live mode and no document plainly', () => {
    const r = row({ user_name: '', actor_name: '', type: null, test_mode: false });
    expect(column('user_name').valueGetter?.(r)).toBe('System');
    expect(column('actor_name').valueGetter?.(r)).toBe('System');
    expect(column('actor_name').valueGetter?.(row({ actor_name: 'Ravi Admin' }))).toBe('Ravi Admin');
    expect(column('type').valueGetter?.(r)).toBe('');
    expect(column('test_mode').valueGetter?.(r)).toBe('Live');
  });

  it('draws the outcome chip and the masked last four beside the message', () => {
    render(<>{column('outcome').cellRenderer?.(row())}</>);
    expect(screen.getByText('Name differs')).toBeInTheDocument();
    render(<>{column('message').cellRenderer?.(row())}</>);
    expect(screen.getByText('Name on record: A RAO · Last 4 234F')).toBeInTheDocument();
    render(<>{column('message').cellRenderer?.(row({ message: 'Settings', detail_last4: '' }))}</>);
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('filters only on what the server allows, with every option named', () => {
    const vendor = column('vendor') as { options?: { value: string; label: string }[] };
    expect(vendor.options?.map((o) => o.label)).toEqual(['Sandbox', 'Cashfree', 'Surepass', 'Razorpay', 'Manual', 'MSG91 (SMS)', 'AiSensy (WhatsApp)']);
    expect(column('message').filterable).toBe(false);
    expect(column('user_name').sortable).toBe(false);
  });

  it('drops the Person column when the table is one person’s', () => {
    expect(columns(false).map((c) => c.field)).toContain('user_name');
    expect(columns(true).map((c) => c.field)).not.toContain('user_name');
  });
});

describe('VerificationLogsTable', () => {
  it('asks for everyone’s trail by default, with the bundle’s empty and search copy', () => {
    fetchCalls.length = 0;
    render(
      <MockedProvider mocks={[]}>
        <VerificationLogsTable tableId="onboarding-verification-logs" />
      </MockedProvider>,
    );
    expect(screen.getByTestId('table-id')).toHaveTextContent('onboarding-verification-logs');
    expect(screen.getByTestId('columns')).toHaveTextContent('user_name');
    expect(screen.getByTestId('empty')).toHaveTextContent('No verification activity yet.');
    expect(screen.getByTestId('search')).toHaveTextContent('Search message or last 4 digits');
    expect(screen.getByTestId('row-id')).toHaveTextContent('log-1');
    expect(fetchCalls[0]?.slice(1, 4)).toEqual([VERIFICATION_LOGS_TABLE, 'verificationLogsTable', { extraVariables: { user_id: null } }]);
  });

  it('narrows to one person and drops their name column', () => {
    fetchCalls.length = 0;
    render(
      <MockedProvider mocks={[]}>
        <VerificationLogsTable tableId="admin-user-verification-logs" userId="u1" />
      </MockedProvider>,
    );
    expect(screen.getByTestId('columns')).not.toHaveTextContent('user_name');
    expect(fetchCalls[0]?.[3]).toEqual({ extraVariables: { user_id: 'u1' } });
  });

  it('exposes the bundle translator for portal pages', () => {
    expect(typeof useVerificationTranslation).toBe('function');
  });
});
