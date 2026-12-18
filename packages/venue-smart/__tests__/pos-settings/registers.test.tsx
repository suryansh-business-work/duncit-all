import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, q, register, sentAs, serverError } from '../pos/posFixtures';
import { mountSettings } from './mountSettings';

afterEach(() => vi.restoreAllMocks());

const settingsTab = { value: 'registers', onChange: vi.fn() };
const bar = register({
  id: 'reg-2',
  name: 'Back bar',
  location: '',
  open_shift_id: null,
  settings: {
    manager_approval: false,
    print_receipt_after_payment: false,
    barcode_scanner: true,
    receipt_printer: { type: 'BLUETOOTH', width: 58, name: 'TVS' },
    card_terminal: { label: 'Pine', paired: true },
  },
});
const tills = () => q({ venueRegisters: [register(), bar] });
const savedAs = (over: Record<string, unknown> = {}) => m({ saveVenueRegister: { ...register(over), open_shift_id: undefined } });

const pick = async (dialog: HTMLElement, select: string, option: string) => {
  fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: select }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('POS settings · registers', () => {
  it('lists each till with its place, manager approval and whether it is open now', async () => {
    mountSettings({ settingsTab, answers: { WebPosRegisters: tills() } });
    const front = (await screen.findByText('Front counter')).closest('[role="row"]') as HTMLElement;
    expect(within(front).getByText('By the door')).toBeTruthy();
    expect(within(front).getByText('On')).toBeTruthy();
    expect(within(front).getByText('Open')).toBeTruthy();
    const back = screen.getByText('Back bar').closest('[role="row"]') as HTMLElement;
    expect(within(back).getByText('Off')).toBeTruthy();
    expect(within(back).getByText('Closed')).toBeTruthy();
  });

  it('says so when there is no register, and offers Try again after a failed read', async () => {
    let calls = 0;
    mountSettings({ settingsTab, answers: { WebPosRegisters: () => (++calls === 1 ? serverError('BOOM', 'Registers are down') : q({ venueRegisters: [] })) } });
    const failed = await screen.findByTestId('settings-registers-error');
    expect(failed.textContent).toContain('Registers are down');
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No registers yet. A register is one till at your counter.')).toBeTruthy();
  });

  it('adds a register with a network printer and a named card machine', async () => {
    const { sent } = mountSettings({ settingsTab, answers: { WebPosSaveRegister: savedAs({ id: 'reg-3' }) } });
    await screen.findByText('Front counter');
    fireEvent.click(screen.getByTestId('register-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a register' });
    expect(within(dialog).queryByLabelText('In use')).toBeNull();
    expect(within(dialog).getByLabelText('Discounts, voids and refunds need a manager’s PIN')).toBeChecked();
    expect(within(dialog).getByLabelText('Print a receipt after each payment')).not.toBeChecked();
    expect(within(dialog).queryByRole('combobox', { name: 'Paper width' })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: ' Patio till ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Place/), { target: { value: 'Garden' } });
    await pick(dialog, 'Receipt printer', 'Network printer');
    await pick(dialog, 'Paper width', '58 mm');
    fireEvent.change(within(dialog).getByLabelText(/^Printer name/), { target: { value: ' Epson ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Card machine/), { target: { value: 'HDFC terminal' } });
    expect(within(dialog).getByText('The name on your own card machine, like HDFC terminal.')).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Barcode scanner'));
    fireEvent.click(within(dialog).getByTestId('register-submit'));
    expect(await screen.findByText('Register saved')).toBeTruthy();
    expect(sentAs(sent, 'WebPosSaveRegister')).toEqual([
      {
        venue_id: 'venue-1',
        input: {
          name: 'Patio till',
          location: 'Garden',
          settings: {
            manager_approval: true,
            print_receipt_after_payment: false,
            barcode_scanner: true,
            receipt_printer: { type: 'NETWORK', width: 58, name: 'Epson' },
            card_terminal: { label: 'HDFC terminal', paired: false },
          },
        },
      },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(sentAs(sent, 'WebPosRegisters').length).toBeGreaterThanOrEqual(2));
  });

  it('edits a register, clearing its printer and card machine, and keeps the dialog after a refusal', async () => {
    let calls = 0;
    const { sent } = mountSettings({
      settingsTab,
      answers: { WebPosRegisters: tills(), WebPosSaveRegister: () => (++calls === 1 ? serverError('BOOM', 'Try a new name') : savedAs({ id: 'reg-2' })) },
    });
    fireEvent.click(await screen.findByLabelText('Edit Back bar'));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Back bar' });
    expect(within(dialog).getByRole('combobox', { name: 'Receipt printer' }).textContent).toBe('Bluetooth printer');
    expect(within(dialog).getByRole('combobox', { name: 'Paper width' }).textContent).toBe('58 mm');
    expect(within(dialog).getByLabelText(/^Printer name/)).toHaveValue('TVS');
    expect(within(dialog).getByLabelText(/^Card machine/)).toHaveValue('Pine');
    await pick(dialog, 'Receipt printer', 'No printer');
    expect(within(dialog).queryByLabelText(/^Printer name/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Card machine/), { target: { value: '  ' } });
    fireEvent.click(within(dialog).getByLabelText('The card machine is connected to this register'));
    fireEvent.click(within(dialog).getByLabelText('Print a receipt after each payment'));
    expect(within(dialog).getByLabelText('Barcode scanner')).toBeChecked();
    fireEvent.click(within(dialog).getByLabelText('Barcode scanner'));
    fireEvent.click(within(dialog).getByLabelText('In use'));
    fireEvent.click(within(dialog).getByTestId('register-submit'));
    expect(await screen.findByText('Try a new name')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Edit Back bar' })).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('register-submit'));
    expect(await screen.findByText('Register saved')).toBeTruthy();
    const input = {
      register_id: 'reg-2',
      active: false,
      name: 'Back bar',
      location: '',
      settings: { manager_approval: false, print_receipt_after_payment: true, barcode_scanner: false, receipt_printer: null, card_terminal: null },
    };
    expect(sentAs(sent, 'WebPosSaveRegister')).toEqual([
      { venue_id: 'venue-1', input },
      { venue_id: 'venue-1', input },
    ]);
  });

  it('closes the dialog with Cancel, saving nothing', async () => {
    const { sent } = mountSettings({ settingsTab });
    await screen.findByText('Front counter');
    fireEvent.click(screen.getByTestId('register-add'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a register' });
    fireEvent.click(within(dialog).getByTestId('register-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'WebPosSaveRegister')).toHaveLength(0);
  });
});
