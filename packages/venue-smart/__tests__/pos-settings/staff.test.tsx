import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, q, sentAs, serverError, staff } from '../pos/posFixtures';
import { mountSettings } from './mountSettings';

afterEach(() => vi.restoreAllMocks());

const locked = staff({ id: 's-2', name: 'Meena Iyer', role: 'CASHIER', pin_locked_until: '2999-01-01T00:00:00.000Z' });
const noPin = staff({ id: 's-3', name: 'Arun Das', role: 'CHEF', pin_set: false, pin_locked_until: '2000-01-01T00:00:00.000Z' });
const away = staff({ id: 's-4', name: 'Old Hand', role: 'WAITER', active: false });
const team = () => q({ venueStaffMembers: [staff(), locked, noPin, away] });

const saved = (over: Record<string, unknown> = {}) => m({ saveVenueStaffMember: staff(over) });

describe('POS settings · staff', () => {
  it('lists each person with their role, PIN state and status, and cannot switch off someone already off', async () => {
    mountSettings({ answers: { WebPosStaff: team() } });
    const ravi = (await screen.findByText('Ravi Kumar')).closest('[role="row"]') as HTMLElement;
    expect(within(ravi).getByText('Manager')).toBeTruthy();
    expect(within(ravi).getByText('Set')).toBeTruthy();
    expect(within(ravi).getByText('Active')).toBeTruthy();
    const meena = screen.getByText('Meena Iyer').closest('[role="row"]') as HTMLElement;
    expect(within(meena).getByText('Locked')).toBeTruthy();
    const arun = screen.getByText('Arun Das').closest('[role="row"]') as HTMLElement;
    expect(within(arun).getByText('Not set')).toBeTruthy();
    expect(within(arun).getByText('Chef')).toBeTruthy();
    const old = screen.getByText('Old Hand').closest('[role="row"]') as HTMLElement;
    expect(within(old).getByText('Switched off')).toBeTruthy();
    expect(within(old).getByText('Waiter')).toBeTruthy();
    expect(screen.getByLabelText('Switch off Old Hand?')).toBeDisabled();
    expect(screen.getByLabelText('Switch off Ravi Kumar?')).not.toBeDisabled();
  });

  it('says so when nobody is set up yet', async () => {
    mountSettings({ answers: { WebPosStaff: q({ venueStaffMembers: [] }) } });
    expect(await screen.findByText('No staff yet. Add the people who work the counter and the kitchen.')).toBeTruthy();
  });

  it('shows a failed read with Try again, which asks once more', async () => {
    let calls = 0;
    const { sent } = mountSettings({
      answers: { WebPosStaff: () => (++calls === 1 ? serverError('BOOM', 'Staff list is down') : team()) },
    });
    const failed = await screen.findByTestId('settings-staff-error');
    expect(failed.textContent).toContain('Staff list is down');
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
    expect(sentAs(sent, 'WebPosStaff').length).toBeGreaterThanOrEqual(2);
  });

  it('adds a person with a role, says it saved and reads the list again', async () => {
    const { sent } = mountSettings({ answers: { WebPosSaveStaff: saved({ id: 's-9', name: 'Neha', role: 'CHEF' }) } });
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByTestId('staff-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a person' });
    expect(within(dialog).queryByLabelText('Active')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: '  Neha  ' } });
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Role' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Chef' }));
    fireEvent.click(within(dialog).getByTestId('staff-submit'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(sentAs(sent, 'WebPosSaveStaff')).toEqual([{ venue_id: 'venue-1', input: { name: 'Neha', role: 'CHEF' } }]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add a person' })).toBeNull());
    await waitFor(() => expect(sentAs(sent, 'WebPosStaff').length).toBeGreaterThanOrEqual(2));
  });

  it('edits a person, switching them off, and keeps the dialog open when the server refuses', async () => {
    let calls = 0;
    const { sent } = mountSettings({
      answers: { WebPosSaveStaff: () => (++calls === 1 ? serverError('BOOM', 'Name taken') : saved({ active: false })) },
    });
    fireEvent.click(await screen.findByLabelText('Edit Ravi Kumar'));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Ravi Kumar' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Ravi Kumar');
    fireEvent.click(within(dialog).getByLabelText('Active'));
    fireEvent.click(within(dialog).getByTestId('staff-submit'));
    expect(await screen.findByText('Name taken')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Edit Ravi Kumar' })).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('staff-submit'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    const input = { staff_id: 's-1', active: false, name: 'Ravi Kumar', role: 'MANAGER' };
    expect(sentAs(sent, 'WebPosSaveStaff')).toEqual([
      { venue_id: 'venue-1', input },
      { venue_id: 'venue-1', input },
    ]);
  });

  it('needs a name, and Cancel closes without saving', async () => {
    const { sent } = mountSettings();
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByTestId('staff-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a person' });
    fireEvent.click(within(dialog).getByTestId('staff-submit'));
    expect(await within(dialog).findByText('Write their name')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('staff-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'WebPosSaveStaff')).toHaveLength(0);
  });

  it('sets a PIN typed twice, never logging it', async () => {
    const { sent, logger } = mountSettings({ answers: { WebPosSetStaffPin: m({ setVenueStaffPin: staff() }) } });
    fireEvent.click(await screen.findByTestId('staff-pin-s-1'));
    const dialog = await screen.findByRole('dialog', { name: 'Set a PIN for Ravi Kumar' });
    expect(within(dialog).getByText('They type this PIN to approve or open a till. It is never shown again.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/^New PIN/), { target: { value: '4821' } });
    fireEvent.change(within(dialog).getByLabelText(/^Type it again/), { target: { value: '4812' } });
    fireEvent.click(within(dialog).getByTestId('staff-pin-submit'));
    expect(await within(dialog).findByText('The two PINs do not match')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/^Type it again/), { target: { value: '4821' } });
    fireEvent.click(within(dialog).getByTestId('staff-pin-submit'));
    expect(await screen.findByText('PIN saved')).toBeTruthy();
    expect(sentAs(sent, 'WebPosSetStaffPin')).toEqual([{ venue_id: 'venue-1', input: { staff_id: 's-1', pin: '4821' } }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const logged = JSON.stringify(Object.values(logger).map((fn) => fn.mock.calls));
    expect(logged).not.toContain('4821');
  });

  it('switches a person off only after the owner confirms', async () => {
    const { sent } = mountSettings({ answers: { WebPosRemoveStaff: m({ removeVenueStaffMember: staff({ active: false }) }) } });
    fireEvent.click(await screen.findByLabelText('Switch off Ravi Kumar?'));
    let ask = await screen.findByRole('dialog', { name: 'Switch off Ravi Kumar?' });
    expect(within(ask).getByText('They can no longer approve or open a till. You can switch them back on later.')).toBeTruthy();
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'WebPosRemoveStaff')).toHaveLength(0);
    fireEvent.click(screen.getByLabelText('Switch off Ravi Kumar?'));
    ask = await screen.findByRole('dialog', { name: 'Switch off Ravi Kumar?' });
    expect(within(ask).getByRole('button', { name: 'Switch off' })).toHaveClass('MuiButton-outlined', 'MuiButton-colorError');
    fireEvent.click(within(ask).getByRole('button', { name: 'Switch off' }));
    expect(await screen.findByText('Ravi Kumar switched off')).toBeTruthy();
    expect(sentAs(sent, 'WebPosRemoveStaff')).toEqual([{ venue_id: 'venue-1', staff_id: 's-1' }]);
  });

  it('tells the owner when switching off fails', async () => {
    mountSettings({ answers: { WebPosRemoveStaff: serverError('BOOM', 'Could not switch off') } });
    fireEvent.click(await screen.findByLabelText('Switch off Ravi Kumar?'));
    const ask = await screen.findByRole('dialog', { name: 'Switch off Ravi Kumar?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Switch off' }));
    expect(await screen.findByText('Could not switch off')).toBeTruthy();
    expect(screen.queryByText('Ravi Kumar switched off')).toBeNull();
  });
});
