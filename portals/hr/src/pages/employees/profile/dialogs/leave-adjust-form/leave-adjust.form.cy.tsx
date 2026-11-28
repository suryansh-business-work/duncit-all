import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../../__tests__/testkit';
import { LeaveAdjustForm } from '.';

const ONE_TYPE = [{ value: 'lt1', label: 'Casual leave' }];
const TWO_TYPES = [...ONE_TYPE, { value: 'lt2', label: 'Sick leave' }];
const submit = () => fireEvent.click(screen.getByTestId('hr-leave-adjust-form-submit'));

describe('LeaveAdjustForm', () => {
  it('takes half a day away with a reason, picking the only type on its own', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveAdjustForm types={ONE_TYPE} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-adjust-days'), { target: { value: '-0.5' } });
    fireEvent.change(screen.getByTestId('hr-leave-adjust-note'), { target: { value: ' Counted twice in March ' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ leave_type_id: 'lt1', days: -0.5, note: 'Counted twice in March' });
  });

  it('asks for a type when there is a choice, and for a reason', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveAdjustForm types={TWO_TYPES} onSubmit={onSubmit} onCancel={vi.fn()} />);
    submit();
    expect(await screen.findByText('Choose a leave type')).toBeInTheDocument();
    expect(screen.getByText('Write at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses zero days and days that are not in halves', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveAdjustForm types={ONE_TYPE} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-adjust-note'), { target: { value: 'Correction' } });
    fireEvent.change(screen.getByTestId('hr-leave-adjust-days'), { target: { value: '0' } });
    submit();
    expect(await screen.findByText('Adjust by more than zero days')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-leave-adjust-days'), { target: { value: '1.25' } });
    submit();
    expect(await screen.findByText('Use steps of half a day')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses more than a year of days either way', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveAdjustForm types={ONE_TYPE} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-leave-adjust-note'), { target: { value: 'Correction' } });
    fireEvent.change(screen.getByTestId('hr-leave-adjust-days'), { target: { value: '-366' } });
    submit();
    expect(await screen.findByText('Adjust by at most 365 days')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
