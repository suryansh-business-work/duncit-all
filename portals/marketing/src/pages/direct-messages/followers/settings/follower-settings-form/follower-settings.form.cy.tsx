import { describe, expect, it, vi } from 'vitest';
import type { SocialFollowerSettingsInput } from '@duncit/gql-types';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../../../__tests__/testkit';
import { makeFollowerSettings } from '../../../../../../__tests__/mocks';
import { FOLLOWER_LIMITS, FollowerSettingsForm, followerSettingsSchema, settingsInput, settingsValues, type FollowerNumber } from '.';

// The picker's own sections are MUI's to test; here it is a box that holds a time of day.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: ({ label, value, disabled, onChange, slotProps }: {
    label: string;
    value: Date;
    disabled: boolean;
    onChange: (time: Date | null) => void;
    slotProps: { textField: { helperText: string } };
  }) => (
    <label>
      <input
        aria-label={label}
        disabled={disabled}
        value={`${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`}
        onChange={(event) => onChange(event.target.value ? new Date(`2026-01-01T${event.target.value}:00`) : null)}
      />
      <span>{slotProps.textField.helperText}</span>
    </label>
  ),
}));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

/** Every field the server takes: one added there and not here does not compile. */
const SERVER_TAKES: Record<keyof SocialFollowerSettingsInput, true> = {
  auto_read: true,
  read_every_hours: true,
  check_chats: true,
  x_followers: true,
  x_read_limit: true,
  bulk_enabled: true,
  bulk_max: true,
  bulk_gap_seconds: true,
  bulk_person_gap_days: true,
  bulk_schedule: true,
  bulk_from: true,
  bulk_to: true,
  account_daily_limit: true,
};

describe('the settings’ values', () => {
  it('are exactly what the server takes, whatever else its answer carries', () => {
    const stored = { __typename: 'SocialFollowerSettings', ...makeFollowerSettings() };
    expect(Object.keys(settingsValues(stored)).sort()).toEqual(Object.keys(SERVER_TAKES).sort());
  });

  it('hold a time even where nobody reads it', () => {
    expect(settingsInput(makeFollowerSettings({ bulk_schedule: 'ALWAYS', bulk_from: '', bulk_to: '09:30' }))).toMatchObject({ bulk_from: '00:00', bulk_to: '09:30' });
  });
});

describe('followerSettingsSchema', () => {
  const schema = followerSettingsSchema(t);
  const problems = (over: Record<string, unknown>) => {
    const result = schema.safeParse({ ...makeFollowerSettings(), ...over });
    return result.success ? [] : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
  };

  it.each(Object.entries(FOLLOWER_LIMITS) as [FollowerNumber, { min: number; max: number }][])('keeps %s inside its bounds, whole, and never empty', (field, { min, max }) => {
    const range = `marketing.socialSettings.numberRange:${JSON.stringify({ min, max })}`;
    expect(problems({ [field]: min })).toEqual([]);
    expect(problems({ [field]: String(max) })).toEqual([]);
    expect(problems({ [field]: min - 1 })).toEqual([[field, range]]);
    expect(problems({ [field]: max + 1 })).toEqual([[field, range]]);
    expect(problems({ [field]: min + 0.5 })).toEqual([[field, 'marketing.socialSettings.wholeNumber']]);
    expect(problems({ [field]: '' })).toEqual([[field, 'marketing.socialSettings.wholeNumber']]);
  });

  it('asks for two different times only where the hours are kept', () => {
    expect(problems({ bulk_schedule: 'ALWAYS', bulk_from: '', bulk_to: '' })).toEqual([]);
    expect(problems({ bulk_from: '', bulk_to: '' })).toEqual([
      ['bulk_from', 'marketing.followers.timeInvalid'],
      ['bulk_to', 'marketing.followers.timeInvalid'],
    ]);
    expect(problems({ bulk_from: '', bulk_to: '10:00' })).toEqual([['bulk_from', 'marketing.followers.timeInvalid']]);
    expect(problems({ bulk_from: '10:00', bulk_to: '10:00' })).toEqual([['bulk_to', 'marketing.followers.timesDiffer']]);
  });
});

describe('FollowerSettingsForm', () => {
  const renderForm = (settings = makeFollowerSettings(), canEdit = true) => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithProviders(<FollowerSettingsForm settings={settings} canEdit={canEdit} onSubmit={onSubmit} />);
    return onSubmit;
  };
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const save = async () => {
    await waitFor(() => expect(screen.getByTestId('follower-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('follower-settings-save'));
  };

  it('is laid out in named parts, with nothing to save until something changes', () => {
    renderForm();
    const form = within(screen.getByTestId('follower-settings-form'));
    for (const part of ['Keeping the lists', 'Sending to several', 'Limits']) expect(form.getByText(part)).toBeInTheDocument();
    expect(screen.getByTestId('follower-settings-save')).toBeDisabled();
  });

  it('asks what X may cost only while X is read', async () => {
    renderForm();
    expect(screen.queryByRole('spinbutton', { name: /Most X followers/ })).not.toBeInTheDocument();
    fireEvent.click(toggle('Read X followers'));
    expect(await screen.findByRole('spinbutton', { name: /Most X followers/ })).toHaveValue(1000);
  });

  it('saves the changes, the numbers as numbers', async () => {
    const onSubmit = renderForm();
    fireEvent.click(toggle('Update lists by themselves'));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Days before the same person again/ }), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '09:15' } });
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(makeFollowerSettings({ auto_read: false, bulk_person_gap_days: 0, bulk_from: '09:15' })));
  });

  it('says what is wrong instead of saving', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '10:00' } });
    await save();
    expect(await screen.findByText('The two times must differ.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('has no hours to set when a message may go at any of them', async () => {
    renderForm();
    expect(screen.getByLabelText('From')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Hours' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Any hour' }));
    await waitFor(() => expect(screen.queryByLabelText('From')).not.toBeInTheDocument());
  });

  it('is only read by somebody who may not change it', () => {
    renderForm(makeFollowerSettings(), false);
    expect(screen.getByTestId('follower-settings-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('follower-settings-save')).not.toBeInTheDocument();
    expect(toggle('Update lists by themselves')).toBeDisabled();
    expect(screen.getByLabelText('From')).toBeDisabled();
  });
});
