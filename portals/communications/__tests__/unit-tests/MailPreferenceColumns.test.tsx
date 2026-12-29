import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { DuncitColumn } from '@duncit/table';
import { renderWithProviders } from '../testkit';
import { StubTable } from '../mocks/table-stub';
import { makeMailPreferenceLogRow, makeWaPreferenceLogRow } from '../mocks/mail-preference.mock';
import { getMailPreferenceLogColumns } from '../../src/pages/mail-preferences-page/email/columns';
import { getWaPreferenceLogColumns } from '../../src/pages/mail-preferences-page/whatsapp/columns';
import CategoryBreakdown from '../../src/pages/mail-preferences-page/email/CategoryBreakdown';

/** The provider-free translator the page's hook falls back to, so the copy
 * asserted here is the copy that ships. */
const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const valueOf = <R,>(columns: DuncitColumn<R>[], field: string, row: R) =>
  columns.find((column) => column.field === field)?.valueGetter?.(row);

const optionsOf = <R,>(columns: DuncitColumn<R>[], field: string) => {
  const column = columns.find((item) => item.field === field);
  return column?.type === 'enum' ? column.options.map((option) => option.label) : [];
};

const rowsOf = <R,>(rows: R[]) => async () => ({ rows, total: rows.length });

// ===========================================================================
describe('email change-log columns', () => {
  const columns = getMailPreferenceLogColumns(t, ['marketing', 'notification']);

  it('reads who, what, where, how and why off a change', () => {
    const row = makeMailPreferenceLogRow({ reason: 'TOO_MANY', trigger: 'UNSUBSCRIBE_LINK' });
    expect(columns.map((column) => column.field)).toEqual([
      'email', 'category', 'enabled', 'source', 'trigger', 'reason', 'created_at',
    ]);
    expect(valueOf(columns, 'email', row)).toBe('Asha Rao');
    expect(valueOf(columns, 'category', row)).toBe('Marketing');
    expect(valueOf(columns, 'enabled', row)).toBe('Opted out');
    expect(valueOf(columns, 'source', row)).toBe('Mobile web · mweb.duncit.com');
    expect(valueOf(columns, 'trigger', row)).toBe('The unsubscribe link in an email');
    expect(valueOf(columns, 'reason', row)).toBe('Too many messages');
  });

  // A newsletter contact has no account, so the address is all there is.
  it('falls back to the address, reads a comeback, and says what was never recorded', () => {
    const row = makeMailPreferenceLogRow({
      user_id: null, user_name: '', enabled: true, source: '', source_detail: '', trigger: '',
    });
    expect(valueOf(columns, 'email', row)).toBe('asha@example.com');
    expect(valueOf(columns, 'enabled', row)).toBe('Opted back in');
    expect(valueOf(columns, 'source', row)).toBe('Not recorded');
    expect(valueOf(columns, 'trigger', row)).toBe('Not recorded');
    expect(valueOf(columns, 'reason', row)).toBe('—');
  });

  it('filters by the categories in the report and by the ways an email answer can change', () => {
    expect(optionsOf(columns, 'category')).toEqual(['Marketing', 'Activity']);
    expect(optionsOf(columns, 'trigger')).toEqual([
      'The box on the sign-up form',
      'One switch in settings',
      'The switch for everything in settings',
      'The unsubscribe link in an email',
      'Unsubscribe from everything, from an email',
      'Recorded by the Duncit team',
    ]);
    expect(optionsOf(columns, 'reason')).toEqual([
      'Too many messages', 'Not useful to me', 'I never asked for these', 'Privacy', 'Something else',
    ]);
  });

  it('renders the person over the address, the address alone, and the action either way', async () => {
    renderWithProviders(
      <StubTable
        columns={columns}
        fetchRows={rowsOf([
          makeMailPreferenceLogRow(),
          makeMailPreferenceLogRow({ id: 'mpl2', user_name: '', enabled: true }),
        ])}
        getRowId={(row) => row.id}
      />,
    );
    const first = within(await screen.findByTestId('row-mpl1'));
    expect(first.getByText('Asha Rao')).toBeInTheDocument();
    expect(first.getByText('asha@example.com')).toBeInTheDocument();
    expect(first.getByText('Opted out')).toBeInTheDocument();
    const second = within(screen.getByTestId('row-mpl2'));
    expect(second.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(second.getByText('asha@example.com')).toBeInTheDocument();
    expect(second.getByText('Opted back in')).toBeInTheDocument();
  });
});

// ===========================================================================
describe('WhatsApp change-log columns', () => {
  const columns = getWaPreferenceLogColumns(t);

  it('reads the number, the phone it was made on, how and why', () => {
    const row = makeWaPreferenceLogRow({ trigger: 'SETTINGS_ALL' });
    expect(valueOf(columns, 'destination', row)).toBe('Asha Rao');
    expect(valueOf(columns, 'destination', makeWaPreferenceLogRow({ user_name: '' }))).toBe('919876543210');
    expect(valueOf(columns, 'category', row)).toBe('Offers');
    expect(valueOf(columns, 'source', row)).toBe('Android app');
    expect(valueOf(columns, 'trigger', row)).toBe('The switch for everything in settings');
    expect(valueOf(columns, 'reason', row)).toBe('Not given');
  });

  it('offers a STOP reply as a way, and no email link', () => {
    expect(optionsOf(columns, 'trigger')).toEqual([
      'The box on the sign-up form',
      'One switch in settings',
      'The switch for everything in settings',
      'A STOP or START reply on WhatsApp',
      'Recorded by the Duncit team',
    ]);
  });

  it('renders the number under the name', async () => {
    renderWithProviders(
      <StubTable columns={columns} fetchRows={rowsOf([makeWaPreferenceLogRow()])} getRowId={(row) => row.id} />,
    );
    const row = within(await screen.findByTestId('row-wpl1'));
    expect(row.getByText('Asha Rao')).toBeInTheDocument();
    expect(row.getByText('919876543210')).toBeInTheDocument();
  });
});

// ===========================================================================
describe('CategoryBreakdown', () => {
  // Everybody who opted out came back: no bar has anything to be a share of.
  it('draws empty bars when no category is refused by anyone right now', () => {
    renderWithProviders(<CategoryBreakdown rows={[{ category: 'marketing', opted_out_now: 0, opt_outs: 2, opt_ins: 2 }]} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText('−2 · +2')).toBeInTheDocument();
  });

  it('scales each bar against the worst category', () => {
    renderWithProviders(
      <CategoryBreakdown
        rows={[
          { category: 'marketing', opted_out_now: 10, opt_outs: 12, opt_ins: 2 },
          { category: 'notification', opted_out_now: 5, opt_outs: 5, opt_ins: 0 },
        ]}
      />,
    );
    const bars = screen.getAllByRole('progressbar');
    expect(bars[0]).toHaveAttribute('aria-valuenow', '100');
    expect(bars[1]).toHaveAttribute('aria-valuenow', '50');
  });
});
