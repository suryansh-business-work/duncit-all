import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { asPhone } from '../common/phoneWidth';
import { q, register, staff } from '../pos/posFixtures';
import { mountSettings } from './mountSettings';

beforeEach(asPhone);
afterEach(() => vi.unstubAllGlobals());

const tab = (value: string) => ({ value, onChange: vi.fn() });

describe('POS settings on a phone', () => {
  it('opens on the tills, with the GST on a tab of its own', async () => {
    mountSettings();
    await screen.findByText('Front counter');
    expect(screen.getAllByRole('tab').map((item) => item.textContent)).toEqual(['Tills', 'Staff', 'Tax on bills', 'Shifts', 'Today', 'Activity']);
    expect(screen.queryByTestId('pos-settings-tax')).toBeNull();
    fireEvent.click(screen.getByTestId('pos-settings-tab-tax'));
    expect(await screen.findByTestId('pos-settings-tax')).toBeTruthy();
    expect(screen.queryByText('Front counter')).toBeNull();
  });

  it('lists each till with its state, and a tap on the row opens it', async () => {
    const ready = register({ id: 'reg-2', name: 'Bar counter', location: '', open_shift_id: null });
    const off = register({ id: 'reg-3', name: 'Old counter', location: '', open_shift_id: null, active: false });
    mountSettings({ settingsTab: tab('registers'), answers: { WebPosRegisters: q({ venueRegisters: [register(), ready, off] }) } });
    const front = (await screen.findByText('Front counter')).closest('[role="row"]') as HTMLElement;
    expect(within(front).getByText('Shift open')).toBeTruthy();
    expect(within(front).getAllByText('By the door').length).toBeGreaterThan(0);
    expect(within(screen.getByText('Bar counter').closest('[role="row"]') as HTMLElement).getByText('Ready')).toBeTruthy();
    expect(within(screen.getByText('Old counter').closest('[role="row"]') as HTMLElement).getAllByText('Off').length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Bar counter'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('shows the one thing to know about each PIN', async () => {
    const team = [
      staff(),
      staff({ id: 's-2', name: 'Meena Iyer', pin_locked_until: '2999-01-01T00:00:00.000Z' }),
      staff({ id: 's-3', name: 'Arun Das', pin_set: false }),
      staff({ id: 's-4', name: 'Old Hand', active: false }),
    ];
    mountSettings({ settingsTab: tab('staff'), answers: { WebPosStaff: q({ venueStaffMembers: team }) } });
    await screen.findByText('Ravi Kumar');
    expect(screen.getByText('People who open the till or approve changes with a PIN.')).toBeTruthy();
    expect(screen.getByText('PIN set')).toBeTruthy();
    expect(screen.getByText('No PIN yet')).toBeTruthy();
    expect(screen.getAllByText('Locked').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Switched off').length).toBeGreaterThan(0);
  });

  it('reaches the PIN and switching off from the person the row opens', async () => {
    mountSettings({ settingsTab: tab('staff') });
    fireEvent.click(await screen.findByText('Ravi Kumar'));
    fireEvent.click(await screen.findByTestId('staff-sheet-pin'));
    const pin = await screen.findByRole('dialog', { name: 'Set a PIN for Ravi Kumar' });
    fireEvent.click(within(pin).getByTestId('staff-pin-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByText('Ravi Kumar'));
    fireEvent.click(await screen.findByTestId('staff-sheet-remove'));
    expect(await screen.findByRole('dialog', { name: 'Switch off Ravi Kumar?' })).toBeTruthy();
  });

  it('puts who, the state and the paid bills under each shift’s register', async () => {
    mountSettings({ settingsTab: tab('shifts') });
    expect(await screen.findByText(/^Open · Asha Rao · .* · 1 paid bills$/)).toBeTruthy();
    expect(screen.getByTestId('shift-print-shift-1')).toBeTruthy();
  });

  it('puts who and when under each event', async () => {
    const event = { id: 'e-2', type: 'SHIFT_OPENED', actor: 'Owner', approved_by: null, order_no: null, amount_paise: null, created_at: '2026-12-17T08:00:00.000Z' };
    mountSettings({ settingsTab: tab('activity'), answers: { WebPosEvents: q({ venuePosEvents: [event] }) } });
    expect(await screen.findByText('Till opened')).toBeTruthy();
    expect(screen.getByText(/^Owner · /)).toBeTruthy();
  });
});

const today = (over: Record<string, unknown> = {}) =>
  q({
    venueTodaySummary: {
      total_paise: 125050,
      paid_orders: 14,
      average_order_paise: 8932,
      vs_previous_pct: 12.6,
      by_method: [
        { method: 'UPI', paise: 80000, count: 9 },
        { method: 'QR', paise: 45050, count: 5 },
      ],
      open_bills: 3,
      held_bills: 1,
      refunds_waiting: 2,
      ...over,
    },
  });

describe('POS settings’ Today on a phone', () => {
  it('draws the sales large, then the bills, what waits and how guests paid, each on its card', async () => {
    mountSettings({ settingsTab: tab('today'), answers: { WebPosTodaySummary: today() } });
    const sales = await screen.findByTestId('today-sales');
    expect(sales.textContent).toBe('Sales today₹1,250.5013% against yesterday');
    expect(within(screen.getByTestId('today-bills')).getByTestId('today-paid').textContent).toContain('14');
    expect(screen.getByTestId('today-average').textContent).toContain('₹89.32');
    expect(screen.getByTestId('today-waiting').textContent).toContain('Refunds waiting2');
    expect(screen.getByTestId('today-method-UPI').textContent).toBe('UPI (9)₹800');
    expect(screen.getByTestId('today-method-QR').textContent).toContain('(5)₹450.50');
    expect(screen.queryByTestId('today-no-sales')).toBeNull();
  });

  it('says when there is nothing to compare or sell, with no average', async () => {
    mountSettings({ settingsTab: tab('today'), answers: { WebPosTodaySummary: today({ average_order_paise: null, vs_previous_pct: null, by_method: [] }) } });
    expect((await screen.findByTestId('today-compare')).textContent).toBe('Nothing to compare yet');
    expect(screen.queryByTestId('today-average')).toBeNull();
    expect(screen.getByTestId('today-no-sales').textContent).toBe('No sales yet today.');
  });
});
