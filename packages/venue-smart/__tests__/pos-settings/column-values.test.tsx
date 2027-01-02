/**
 * What the POS tables sort and filter on. The real columns and rows each tab
 * hands to `clientTableFetch` are caught and asked the same questions a header
 * asks, so a column that computes its cell has to answer for what it shows.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { clientTableFetch, type TableQueryState } from '@duncit/table';
import { SmartHost } from '../../src/common/host';
import BillsList from '../../src/pos/bills/BillsList';
import { asShown, moneyValues } from '../../src/pos/shared/columns';
import { asPhone } from '../common/phoneWidth';
import { mountSmart, order, orderList, q, register, shift, staff, VENUE_ID } from '../pos/posFixtures';
import { testLogger } from '../pos/render';
import { mountSettings } from './mountSettings';

vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  return { ...actual, clientTableFetch: vi.fn(actual.clientTableFetch) };
});

afterEach(() => {
  vi.mocked(clientTableFetch).mockClear();
  vi.unstubAllGlobals();
});

const tab = (value: string) => ({ value, onChange: vi.fn() });

/** The ids the table on screen answers a header's sort or filter with. */
async function ask(over: Partial<TableQueryState>): Promise<string[]> {
  const args = vi.mocked(clientTableFetch).mock.lastCall;
  if (!args) throw new Error('no table has been built yet');
  const page = await clientTableFetch(...args)({ search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [], ...over });
  return page.rows.map((row) => (row as { id: string }).id);
}

const holding = (field: string, value: string) => ask({ filters: [{ field, op: 'contains', value }] });

describe('POS column values', () => {
  it('shows and compares the same word, and money in rupees with a missing figure as none', () => {
    const word = (row: { on: boolean }) => (row.on ? 'On' : 'Off');
    expect(asShown(word)).toEqual({ valueGetter: word, sortValue: word });
    const money = moneyValues<{ paise: number | null }>((row) => row.paise, '₹', '—');
    expect([money.valueGetter({ paise: 25050 }), money.sortValue({ paise: 25050 })]).toEqual(['₹250.50', 250.5]);
    expect([money.valueGetter({ paise: null }), money.sortValue({ paise: null })]).toEqual(['—', null]);
    expect(moneyValues<{ paise: number | null }>((row) => row.paise, '₹').valueGetter({ paise: null })).toBe('');
  });

  it('filters tills on the approval and open words', async () => {
    const closed = register({ id: 'reg-2', name: 'Back bar', open_shift_id: null, settings: { ...register().settings, manager_approval: false } });
    mountSettings({ settingsTab: tab('registers'), answers: { WebPosRegisters: q({ venueRegisters: [register(), closed] }) } });
    await screen.findByText('Back bar');
    expect(await holding('till', 'closed')).toEqual(['reg-2']);
    expect(await holding('manager_approval', 'off')).toEqual(['reg-2']);
    expect(await ask({ sortBy: 'till' })).toEqual(['reg-2', 'reg-1']);
  });

  it('filters staff on their role, PIN state and status words', async () => {
    const other = staff({ id: 's-2', name: 'Arun Das', role: 'CHEF', pin_set: false, active: false });
    mountSettings({ answers: { WebPosStaff: q({ venueStaffMembers: [staff(), other] }) } });
    await screen.findByText('Arun Das');
    expect(await holding('role', 'chef')).toEqual(['s-2']);
    expect(await holding('pin', 'not set')).toEqual(['s-2']);
    expect(await holding('active', 'switched off')).toEqual(['s-2']);
    expect(await ask({ sortBy: 'role' })).toEqual(['s-2', 's-1']);
  });

  it('filters and sorts shifts on the status word and on rupee amounts', async () => {
    const closed = shift({
      id: 'shift-2',
      cashier_name: 'Meena Iyer',
      status: 'CLOSED',
      totals: { upi_paise: 0, cash_paise: 100000, card_paise: 0, total_paise: 100000, cash_refunds_paise: 0 },
      expected_cash_paise: 60000,
      counted_cash_paise: 59500,
      difference_paise: -500,
    });
    mountSettings({ settingsTab: tab('shifts'), answers: { WebPosShifts: q({ venueShifts: [closed, shift()] }) } });
    await screen.findByText('Meena Iyer');
    expect(await holding('status', 'closed')).toEqual(['shift-2']);
    expect(await ask({ filters: [{ field: 'total', op: 'gte', value: '500' }] })).toEqual(['shift-2']);
    expect(await ask({ sortBy: 'total' })).toEqual(['shift-1', 'shift-2']);
    expect(await ask({ filters: [{ field: 'expected', op: 'eq', value: '540' }] })).toEqual(['shift-1']);
    expect(await ask({ filters: [{ field: 'counted', op: 'eq', value: '595' }] })).toEqual(['shift-2']);
    expect(await ask({ filters: [{ field: 'difference', op: 'lte', value: '-5' }] })).toEqual(['shift-2']);
  });

  it('filters activity on what happened and who did it', async () => {
    const event = { id: 'e-1', type: 'DISCOUNT_APPLIED', actor: 'Front tablet', approved_by: 'Ravi', order_no: '#033', amount_paise: 5000, created_at: '2026-12-17T10:00:00.000Z' };
    const opened = { id: 'e-2', type: 'SHIFT_OPENED', actor: 'Owner', approved_by: null, order_no: null, amount_paise: null, created_at: '2026-12-17T08:00:00.000Z' };
    mountSettings({ settingsTab: tab('activity'), answers: { WebPosEvents: q({ venuePosEvents: [event, opened] }) } });
    await screen.findByText('Till opened');
    expect(await holding('what', 'till opened')).toEqual(['e-2']);
    expect(await holding('who', 'approved by ravi')).toEqual(['e-1']);
  });

  it('filters on the words a phone shows for a till', async () => {
    asPhone();
    const ready = register({ id: 'reg-2', name: 'Bar counter', open_shift_id: null });
    mountSettings({ settingsTab: tab('registers'), answers: { WebPosRegisters: q({ venueRegisters: [register(), ready] }) } });
    await screen.findByText('Bar counter');
    expect(await holding('till', 'ready')).toEqual(['reg-2']);
    expect(await holding('till', 'shift open')).toEqual(['reg-1']);
  });

  it('filters on the words a phone shows for a person', async () => {
    asPhone();
    const noPin = staff({ id: 's-2', name: 'Arun Das', pin_set: false });
    // A phone opens on the tills, so the staff tab is asked for.
    mountSettings({ settingsTab: tab('staff'), answers: { WebPosStaff: q({ venueStaffMembers: [staff(), noPin] }) } });
    await screen.findByText('Arun Das');
    expect(await holding('active', 'no pin yet')).toEqual(['s-2']);
  });

  it('filters bills on the order type word and on rupee totals', async () => {
    const small = order();
    const large = order({ id: 'o-2', order_no: 'B-102', type: 'TAKEAWAY', total_paise: 100000, due_paise: 60000 });
    mountSmart(
      <SmartHost logger={testLogger()}>
        <BillsList venueId={VENUE_ID} symbol="₹" onOpen={vi.fn()} />
      </SmartHost>,
      { answers: { WebPosOrders: q({ venuePosOrders: orderList([small, large]) }) } },
    );
    await screen.findByText('B-102');
    expect(await holding('type', 'takeaway')).toEqual(['o-2']);
    expect(await ask({ filters: [{ field: 'total_paise', op: 'gte', value: '500' }] })).toEqual(['o-2']);
    expect(await ask({ filters: [{ field: 'due_paise', op: 'eq', value: '40' }] })).toEqual(['o-1']);
  });
});
