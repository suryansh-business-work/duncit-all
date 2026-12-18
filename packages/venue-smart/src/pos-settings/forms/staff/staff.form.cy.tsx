/** The staff form on its own: a name is required and bounded, the role comes from the list, and Active shows only when editing. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import StaffForm from './staff.form';
import { STAFF_NAME_MAX, staffDefaults } from './staff.types';

const ravi = { id: 's-1', name: 'Ravi Kumar', role: 'MANAGER' as const, active: true, pin_set: true, pin_locked_until: null };

const mount = (staff: typeof ravi | null) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<StaffForm staff={staff} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

describe('StaffForm', () => {
  it('starts a new person as an active cashier, needs a name and hands it on trimmed', async () => {
    expect(staffDefaults(null)).toEqual({ name: '', role: 'CASHIER', active: true });
    const { onSubmit } = mount(null);
    expect(screen.queryByLabelText('Active')).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('staff-submit'));
    expect(await screen.findByText('Write their name')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: ' Neha ' } });
    fireEvent.click(screen.getByTestId('staff-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Neha', role: 'CASHIER', active: true }, expect.anything());
  });

  it('refuses a name longer than the server keeps, and Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount(null);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'x'.repeat(STAFF_NAME_MAX + 1) } });
    fireEvent.click(screen.getByTestId('staff-submit'));
    expect(await screen.findByText(`Keep it under ${STAFF_NAME_MAX} characters`)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('staff-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('starts from the person being edited and can switch them off', async () => {
    const { onSubmit } = mount(ravi);
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Ravi Kumar');
    expect(screen.getByRole('combobox', { name: 'Role' }).textContent).toBe('Manager');
    fireEvent.click(screen.getByLabelText('Active'));
    fireEvent.click(screen.getByTestId('staff-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ravi Kumar', role: 'MANAGER', active: false }, expect.anything());
  });
});
