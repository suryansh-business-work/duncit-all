import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import type { LeaveSettingsRecord } from '../../queries';
import { monthNames, weekdayNames } from './calendar-names';
import { LeaveSettingsForm } from '.';

const SETTINGS: LeaveSettingsRecord = { weekly_off_days: [0], leave_year_start_month: 1, backdate_days: 7, current_leave_year: 2026 };
const save = () => fireEvent.click(screen.getByTestId('hr-leave-settings-form-save'));

describe('calendar names', () => {
  it('numbers weekdays from Sunday and months from January, in the given language', () => {
    expect(weekdayNames('en-GB')[0]).toBe('Sunday');
    expect(weekdayNames('en-GB')[6]).toBe('Saturday');
    expect(monthNames('en-GB')[3]).toBe('April');
    expect(monthNames('en-GB')).toHaveLength(12);
  });
});

describe('LeaveSettingsForm', () => {
  it('adds Saturday as an off day and saves the days in order, with the year start and backdate as numbers', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    expect(screen.getByRole('checkbox', { name: 'Sunday' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Saturday' }));
    fireEvent.change(screen.getByTestId('hr-leave-settings-backdate'), { target: { value: '30' } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ weekly_off_days: [0, 6], leave_year_start_month: 1, backdate_days: 30 });
  });

  it('takes Sunday off the weekly off days when it is unticked', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sunday' }));
    expect(screen.getByRole('checkbox', { name: 'Sunday' })).not.toBeChecked();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ weekly_off_days: [] });
  });

  it('starts the leave year in the month picked', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LeaveSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Leave year starts in' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'April' }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ leave_year_start_month: 4 });
  });

  it('keeps at least one working day in the week', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveSettingsForm settings={{ ...SETTINGS, weekly_off_days: [0, 1, 2, 3, 4, 5] }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Saturday' }));
    save();
    expect(await screen.findByText('Keep at least one working day in the week')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a backdate beyond the limit', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LeaveSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hr-leave-settings-backdate'), { target: { value: '91' } });
    save();
    expect(await screen.findByText('Choose 0 to 90 days')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
