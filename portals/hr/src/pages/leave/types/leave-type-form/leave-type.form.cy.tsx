import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import type { LeaveTypeRecord } from '../../queries';
import { LeaveTypeForm } from '.';

const CASUAL: LeaveTypeRecord = {
  id: 'lt1',
  name: 'Casual leave',
  code: 'CL',
  paid: true,
  annual_quota: 12,
  accrual: 'MONTHLY',
  carry_forward_max: 0,
  allow_half_day: true,
  active: true,
};

const submit = () => fireEvent.click(screen.getByTestId('hr-leave-type-form-submit'));

describe('LeaveTypeForm', () => {
  it('adds a type with the code upper-cased and the name trimmed', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveTypeForm leaveType={null} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-type-name'), { target: { value: '  Sick leave ' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-code'), { target: { value: 'sl' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-quota'), { target: { value: '7.5' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: 'Sick leave',
      code: 'SL',
      paid: true,
      annual_quota: 7.5,
      accrual: 'YEARLY',
      carry_forward_max: 0,
      allow_half_day: true,
      active: true,
    });
  });

  it('starts from the type being changed', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveTypeForm leaveType={CASUAL} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByTestId('hr-leave-type-name')).toHaveValue('Casual leave');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ code: 'CL', accrual: 'MONTHLY', annual_quota: 12 });
  });

  it('refuses a quota that is not in half days, a code that does not start with a letter, and a blank name', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveTypeForm leaveType={CASUAL} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-type-quota'), { target: { value: '1.3' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-code'), { target: { value: '9X' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-name'), { target: { value: ' ' } });
    submit();
    expect(await screen.findByText('Use steps of half a day')).toBeInTheDocument();
    expect(screen.getByText('Use 1-12 capital letters, digits or _, starting with a letter')).toBeInTheDocument();
    expect(screen.getByText('This is required')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a carry-forward above a year of days', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveTypeForm leaveType={CASUAL} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-type-carry'), { target: { value: '366' } });
    submit();
    expect(await screen.findByText('The carry-forward limit must be between 0 and 365 days')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
