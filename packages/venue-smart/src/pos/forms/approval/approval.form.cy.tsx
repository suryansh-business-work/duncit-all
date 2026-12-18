/** The manager approval step on its own: who approves, the PIN rules, the error it was sent back with, and the PIN cleared after each try. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ApprovalForm from './approval.form';

const manager = (id: string, name: string) => ({ id, name, role: 'MANAGER' as const, active: true, pin_set: true, pin_locked_until: null });

const mount = (managers = [manager('s-1', 'Ravi Kumar')], error: string | null = null) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<ApprovalForm managers={managers} error={error} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

const pin = () => screen.getByTestId('approval-pin') as HTMLInputElement;

describe('ApprovalForm', () => {
  it('picks the only manager, sends their PIN and clears it after the try', async () => {
    const { onSubmit } = mount();
    fireEvent.change(pin(), { target: { value: '2468' } });
    fireEvent.click(screen.getByTestId('approval-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ staff_id: 's-1', pin: '2468' });
    await waitFor(() => expect(pin().value).toBe(''));
    expect(pin().getAttribute('autocomplete')).toBe('off');
    expect(pin().type).toBe('password');
  });

  it('asks which manager when there are several, and refuses a PIN that is not 4 to 6 numbers', async () => {
    const { onSubmit } = mount([manager('s-1', 'Ravi Kumar'), manager('s-2', 'Zara Khan')]);
    fireEvent.change(pin(), { target: { value: '12a' } });
    fireEvent.click(screen.getByTestId('approval-submit'));
    expect(await screen.findByText('Choose the manager')).toBeTruthy();
    expect(screen.getByText('Use numbers only')).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText('Manager'));
    fireEvent.click(within(await screen.findByRole('listbox')).getByText('Zara Khan'));
    fireEvent.change(pin(), { target: { value: '1234567' } });
    fireEvent.click(screen.getByTestId('approval-submit'));
    expect(await screen.findByText('Use 4 to 6 numbers')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows what the last try failed with, and Cancel leaves', () => {
    const { onCancel } = mount(undefined, 'That PIN is not right.');
    expect(screen.getByRole('alert').textContent).toBe('That PIN is not right.');
    fireEvent.click(screen.getByTestId('approval-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
