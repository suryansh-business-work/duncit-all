import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { ALL_POS_FLAGS, q, sentAs, serverError, shift } from '../pos/posFixtures';
import { STAY_PENDING } from '../pos/scriptedLink';
import { mountSettings } from './mountSettings';

afterEach(() => vi.restoreAllMocks());

const withoutReports = ALL_POS_FLAGS.filter((flag) => flag !== VENUE_SMART_FLAGS.REPORTS);
const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

const summary = (over: Record<string, unknown> = {}) =>
  q({
    venueTodaySummary: {
      total_paise: 125050,
      paid_orders: 14,
      average_order_paise: 8932,
      vs_previous_pct: 12.6,
      by_method: [
        { method: 'UPI', paise: 80000, count: 9 },
        { method: 'CASH', paise: 45050, count: 5 },
      ],
      open_bills: 3,
      held_bills: 1,
      refunds_waiting: 2,
      ...over,
    },
  });

describe('POS settings', () => {
  it('stays switched off, asking the server nothing, while the POS is off', async () => {
    const { sent } = mountSettings({ flags: [VENUE_SMART_FLAGS.KITCHEN_ORDERS] });
    expect(await screen.findByTestId('venue-smart-pos-settings-off')).toBeTruthy();
    expect(sentAs(sent, 'WebPosStaff')).toHaveLength(0);
  });

  it('opens on staff and moves between its own tabs, with Today only while reports are on', async () => {
    mountSettings();
    expect(await screen.findByTestId('settings-staff')).toBeTruthy();
    expect(tabNames()).toEqual(['Staff', 'Registers', 'Shifts', 'Today']);
    fireEvent.click(screen.getByTestId('pos-settings-tab-registers'));
    expect(await screen.findByTestId('settings-registers')).toBeTruthy();
    expect(screen.queryByTestId('settings-staff')).toBeNull();
  });

  it('hides Today without reports, even when the host asks for it', async () => {
    const onChange = vi.fn();
    const { sent } = mountSettings({ flags: withoutReports, settingsTab: { value: 'today', onChange } });
    expect(await screen.findByTestId('settings-staff')).toBeTruthy();
    expect(tabNames()).toEqual(['Staff', 'Registers', 'Shifts']);
    expect(sentAs(sent, 'WebPosTodaySummary')).toHaveLength(0);
  });

  it('leaves the chosen tab to the host when it holds one', async () => {
    const onChange = vi.fn();
    mountSettings({ settingsTab: { value: 'staff', onChange } });
    await screen.findByTestId('settings-staff');
    fireEvent.click(screen.getByTestId('pos-settings-tab-shifts'));
    expect(onChange).toHaveBeenCalledWith('shifts');
    expect(screen.getByTestId('settings-staff')).toBeTruthy();
  });

  it('lists the shifts with what each took and, once closed, the cash counted against expected', async () => {
    const closed = shift({
      id: 'shift-0',
      cashier_name: 'Ravi Kumar',
      status: 'CLOSED',
      closed_at: '2026-12-16T22:00:00.000Z',
      totals: null,
      expected_cash_paise: 60000,
      counted_cash_paise: 59500,
      difference_paise: -500,
    });
    mountSettings({ settingsTab: { value: 'shifts', onChange: vi.fn() }, answers: { WebPosShifts: q({ venueShifts: [shift(), closed] }) } });
    const open = (await screen.findByText('Asha Rao')).closest('[role="row"]') as HTMLElement;
    expect(within(open).getByText('Open')).toBeTruthy();
    expect(within(open).getByText('₹40')).toBeTruthy();
    expect(within(open).getByText('₹540')).toBeTruthy();
    expect(within(open).getAllByText('—')).toHaveLength(3);
    const done = screen.getByText('Ravi Kumar').closest('[role="row"]') as HTMLElement;
    expect(within(done).getByText('Closed')).toBeTruthy();
    expect(within(done).getByText('₹600')).toBeTruthy();
    expect(within(done).getByText('₹595')).toBeTruthy();
    expect(within(done).getByText('₹-5')).toBeTruthy();
    expect(within(done).getAllByText('—')).toHaveLength(1);
  });

  it('waits for the venue currency before money tabs, and offers Try again when it fails', async () => {
    let calls = 0;
    mountSettings({
      settingsTab: { value: 'shifts', onChange: vi.fn() },
      answers: { WebPosCurrency: () => (++calls === 1 ? serverError('BOOM', 'Menu is down') : STAY_PENDING) },
    });
    const failed = await screen.findByTestId('pos-settings-currency-error');
    expect(failed.textContent).toContain('Menu is down');
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('pos-settings-currency-loading')).toBeTruthy();
    expect(screen.queryByTestId('settings-shifts')).toBeNull();
  });

  it('shows the switched-off notice when the server says shifts are off', async () => {
    mountSettings({ settingsTab: { value: 'shifts', onChange: vi.fn() }, answers: { WebPosShifts: serverError('FEATURE_DISABLED') } });
    expect(await screen.findByTestId('settings-shifts-off')).toBeTruthy();
  });

  it('sums up today: sales against yesterday, bills, average, by payment and what is still waiting', async () => {
    mountSettings({ settingsTab: { value: 'today', onChange: vi.fn() }, answers: { WebPosTodaySummary: summary() } });
    const total = await screen.findByTestId('today-total');
    expect(total.textContent).toContain('Sales today');
    expect(total.textContent).toContain('₹1,250.50');
    expect(total.textContent).toContain('13% against yesterday');
    expect(screen.getByTestId('today-paid').textContent).toContain('14');
    expect(screen.getByTestId('today-average').textContent).toContain('₹89.32');
    expect(screen.getByTestId('today-open').textContent).toContain('3');
    expect(screen.getByTestId('today-held').textContent).toContain('1');
    expect(screen.getByTestId('today-refunds').textContent).toContain('2');
    const methods = within(screen.getByRole('list', { name: 'By payment' })).getAllByRole('listitem');
    expect(methods.map((item) => item.textContent)).toEqual(['UPI: ₹800 · 9', 'Cash: ₹450.50 · 5']);
  });

  it('says when there is nothing to compare or sell yet', async () => {
    mountSettings({
      settingsTab: { value: 'today', onChange: vi.fn() },
      answers: { WebPosTodaySummary: summary({ total_paise: 0, paid_orders: 0, average_order_paise: null, vs_previous_pct: null, by_method: [] }) },
    });
    expect((await screen.findByTestId('today-total')).textContent).toContain('Nothing to compare yet');
    expect(screen.getByTestId('today-average').textContent).toContain('—');
    expect(screen.getByTestId('today-no-sales').textContent).toBe('No sales yet today.');
  });

  it('offers Try again when today does not load', async () => {
    let calls = 0;
    const { sent } = mountSettings({
      settingsTab: { value: 'today', onChange: vi.fn() },
      answers: { WebPosTodaySummary: () => (++calls === 1 ? serverError('BOOM', 'Summary is down') : summary()) },
    });
    const failed = await screen.findByTestId('settings-today-error');
    expect(failed.textContent).toContain('Summary is down');
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('today-total')).toBeTruthy();
    expect(sentAs(sent, 'WebPosTodaySummary').length).toBeGreaterThanOrEqual(2);
  });
});
