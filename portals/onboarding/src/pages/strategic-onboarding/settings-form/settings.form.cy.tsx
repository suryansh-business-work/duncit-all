import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { strategicFallbackT as t } from '@duncit/strategic-network';
import { NearbySettingsForm, toNearbySettingsForm, type NearbySettingsValues } from '.';

// The picker's own clock is MUI's; here it is a box that hands back a date, as the picker does.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: ({ label, value, onChange, slotProps }: { label: string; value: Date; onChange: (next: Date | null) => void; slotProps: { textField: { helperText: string } } }) => (
    <label>
      <span>{label}</span>
      <input data-testid="time" data-hours={value.getHours()} onChange={(event) => onChange(event.target.value ? new Date(`2026-12-19T${event.target.value}`) : null)} />
      <span>{slotProps.textField.helperText}</span>
    </label>
  ),
}));

const DAILY = { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5, target_hosts: 3, target_venues: 4, target_users: 100 };
const open = () => {
  const onSubmit = vi.fn<(values: NearbySettingsValues) => Promise<void>>(async () => undefined);
  render(<NearbySettingsForm initialValues={toNearbySettingsForm({ ...DAILY, running: false } as NearbySettingsValues)} onSubmit={onSubmit} />);
  return onSubmit;
};
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const save = () => fireEvent.click(screen.getByTestId('nearby-settings-save'));

describe('NearbySettingsForm', () => {
  it('shows the settings in use and sends only what it edits', async () => {
    const onSubmit = open();
    expect(screen.getByRole('switch', { name: t('strategic.nearby.settings.on') })).toBeChecked();
    expect(screen.getByTestId('nearby-every-days')).toHaveValue(2);
    expect(screen.getByTestId('time')).toHaveAttribute('data-hours', '6');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(DAILY));
  });

  it('sends every change', async () => {
    const onSubmit = open();
    fireEvent.click(screen.getByRole('switch', { name: t('strategic.nearby.settings.on') }));
    type('nearby-every-days', '7');
    type('time', '21:30');
    fireEvent.click(screen.getByTestId('nearby-radius-10'));
    type('nearby-target-hosts', '2');
    type('nearby-target-venues', '6');
    type('nearby-target-users', '250');
    save();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ auto_refresh: false, every_days: 7, run_time: '21:30', default_radius_km: 10, target_hosts: 2, target_venues: 6, target_users: 250 })
    );
  });

  it.each(['nearby-target-hosts', 'nearby-target-venues', 'nearby-target-users'])('needs a whole number for %s', async (testId) => {
    const onSubmit = open();
    type(testId, '');
    save();
    expect(await screen.findByText(t('strategic.nearby.settings.targetRange', { vars: { min: 1, max: 100_000 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(['', '0', '91', '1.5'])('refuses "%s" days', async (days) => {
    const onSubmit = open();
    type('nearby-every-days', days);
    save();
    expect(await screen.findByText(t('strategic.nearby.settings.everyRange', { vars: { min: 1, max: 90 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('needs a time', async () => {
    const onSubmit = open();
    type('time', '09:00');
    type('time', '');
    save();
    expect(await screen.findByText(t('strategic.nearby.settings.timeRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
