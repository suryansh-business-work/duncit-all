/** The PIN form on its own: digits only, 4 to 6 long, typed twice, hidden and never filled in by the browser. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import StaffPinForm from './staff-pin.form';

const mount = () => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<StaffPinForm onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

const type = (pin: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText(/^New PIN/), { target: { value: pin } });
  fireEvent.change(screen.getByLabelText(/^Type it again/), { target: { value: confirm } });
  fireEvent.click(screen.getByTestId('staff-pin-submit'));
};

describe('StaffPinForm', () => {
  it('keeps both boxes hidden and out of the browser password store', () => {
    mount();
    for (const label of [/^New PIN/, /^Type it again/]) {
      const box = screen.getByLabelText(label);
      expect(box).toHaveAttribute('type', 'password');
      expect(box).toHaveAttribute('autocomplete', 'new-password');
      expect(box).toHaveAttribute('inputmode', 'numeric');
      expect(box).toHaveAttribute('maxlength', '6');
    }
  });

  it('needs a PIN of 4 to 6 numbers', async () => {
    const { onSubmit } = mount();
    fireEvent.click(screen.getByTestId('staff-pin-submit'));
    expect(await screen.findByText('Type the PIN')).toBeTruthy();
    type('12a4', '12a4');
    expect(await screen.findByText('Use numbers only')).toBeTruthy();
    type('123', '123');
    expect(await screen.findByText('Use 4 to 6 numbers')).toBeTruthy();
    type('1234567', '1234567');
    expect(await screen.findByText('Use 4 to 6 numbers')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('catches two different PINs, then hands on the matching pair; Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount();
    type('4821', '4812');
    expect(await screen.findByText('The two PINs do not match')).toBeTruthy();
    type('482190', '482190');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ pin: '482190', confirm: '482190' }, expect.anything());
    fireEvent.click(screen.getByTestId('staff-pin-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
