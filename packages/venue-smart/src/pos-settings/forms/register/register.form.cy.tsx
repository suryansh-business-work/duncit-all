/** The register form on its own: name and place bounds, the printer fields only with a printer, and the settings the server stores. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RegisterForm from './register.form';
import { CARD_LABEL_MAX, PRINTER_NAME_MAX, REGISTER_LOCATION_MAX, REGISTER_NAME_MAX, registerDefaults, toRegisterSettings, type RegisterValues } from './register.types';

const mount = () => {
  const onSubmit = vi.fn<(values: RegisterValues) => Promise<void>>(async () => undefined);
  const onCancel = vi.fn();
  render(<RegisterForm register={null} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

describe('RegisterForm', () => {
  it('needs a name and refuses text longer than the server keeps', async () => {
    const { onSubmit, onCancel } = mount();
    fireEvent.click(screen.getByTestId('register-submit'));
    expect(await screen.findByText('Write a name, like Front counter')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'x'.repeat(REGISTER_NAME_MAX + 1) } });
    fireEvent.change(screen.getByLabelText(/^Place/), { target: { value: 'x'.repeat(REGISTER_LOCATION_MAX + 1) } });
    fireEvent.change(screen.getByLabelText(/^Card machine/), { target: { value: 'x'.repeat(CARD_LABEL_MAX + 1) } });
    fireEvent.click(screen.getByTestId('register-submit'));
    expect(await screen.findAllByText(`Keep it under ${REGISTER_NAME_MAX} characters`)).toHaveLength(2);
    expect(screen.getByText(`Keep it under ${REGISTER_LOCATION_MAX} characters`)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('register-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('bounds the printer name once a printer is chosen', async () => {
    const { onSubmit } = mount();
    expect(screen.queryByLabelText(/^Printer name/)).toBeNull();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Receipt printer' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Bluetooth printer' }));
    expect(screen.getByRole('combobox', { name: 'Paper width' }).textContent).toBe('80 mm');
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Till 1' } });
    fireEvent.change(screen.getByLabelText(/^Printer name/), { target: { value: 'x'.repeat(PRINTER_NAME_MAX + 1) } });
    fireEvent.click(screen.getByTestId('register-submit'));
    expect(await screen.findByText(`Keep it under ${PRINTER_NAME_MAX} characters`)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends a connected card machine with no name, and no printer as none', async () => {
    const { onSubmit } = mount();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Till 1' } });
    fireEvent.click(screen.getByLabelText('The card machine is connected to this register'));
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const values = onSubmit.mock.calls[0][0];
    expect(toRegisterSettings(values)).toEqual({
      manager_approval: true,
      print_receipt_after_payment: false,
      receipt_printer: null,
      card_terminal: { label: '', paired: true },
    });
  });

  it('reads an 80 mm network printer back as it was saved', () => {
    const values = registerDefaults({
      id: 'reg-1',
      name: 'Front',
      location: '',
      active: true,
      open_shift_id: null,
      settings: { manager_approval: false, print_receipt_after_payment: true, receipt_printer: { type: 'NETWORK', width: 80, name: 'Epson' }, card_terminal: null },
    });
    expect(values).toMatchObject({ printer_type: 'NETWORK', printer_width: '80', printer_name: 'Epson', card_label: '', card_paired: false });
    expect(toRegisterSettings(values).receipt_printer).toEqual({ type: 'NETWORK', width: 80, name: 'Epson' });
  });
});
