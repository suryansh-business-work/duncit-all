import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { WA_SAFETY_CAPS } from '@duncit/forms/schemas';
import { WaSafetyForm, waSafetySchema, type WaSafetyFormValues } from '.';

const values: WaSafetyFormValues = {
  daily_limit: 60,
  hourly_limit: 15,
  new_contacts_daily_limit: 30,
  min_gap_seconds: 45,
  max_gap_seconds: 120,
  send_from: '09:00',
  send_until: '21:00',
  cooldown_days: 7,
  max_consecutive_failures: 3,
  check_numbers: true,
  opt_out_keywords: ['stop'],
  opt_out_footer: 'Reply STOP to not get these messages.',
  auto_pause: true,
  sync_messages: true,
};
const schema = waSafetySchema(((key: string) => key) as Parameters<typeof waSafetySchema>[0]);
const issues = (over: Partial<WaSafetyFormValues>) => {
  const result = schema.safeParse({ ...values, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

const setup = (props: Partial<Parameters<typeof WaSafetyForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <WaSafetyForm initial={values} saving={false} onSubmit={onSubmit} onCancel={onCancel} {...props} />
    </LocalizationProvider>,
  );
  return { onSubmit, onCancel, save: () => fireEvent.click(screen.getByTestId('wa-safety-save')) };
};
const type = (field: string, value: string) => fireEvent.change(screen.getByTestId(`wa-safety-${field}`), { target: { value } });

describe('waSafetySchema', () => {
  it('holds every limit at its ceiling', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ daily_limit: WA_SAFETY_CAPS.daily })).toEqual([]);
    expect(issues({ daily_limit: WA_SAFETY_CAPS.daily + 1 })).toEqual(['daily_limit: crmWa.form.between']);
    expect(issues({ hourly_limit: WA_SAFETY_CAPS.hourly + 1 })).toEqual(['hourly_limit: crmWa.form.between']);
    expect(issues({ min_gap_seconds: WA_SAFETY_CAPS.minGap - 1 })).toEqual(['min_gap_seconds: crmWa.form.between']);
    expect(issues({ cooldown_days: 1.5 })).toEqual(['cooldown_days: crmWa.form.numberRequired']);
  });

  it('refuses limits that contradict each other', () => {
    expect(issues({ min_gap_seconds: 200 })).toEqual(['max_gap_seconds: crmWa.form.gapOrder']);
    expect(issues({ send_from: '21:00', send_until: '21:00' })).toEqual(['send_until: crmWa.form.hoursOrder']);
    expect(issues({ new_contacts_daily_limit: 61 })).toEqual(['new_contacts_daily_limit: crmWa.form.newOverDaily']);
    expect(issues({ opt_out_keywords: [] })).toEqual(['opt_out_keywords: crmWa.form.keywordRequired']);
  });
});

describe('WaSafetyForm', () => {
  it('saves the changed limits with everything else as it was', async () => {
    const { onSubmit, save } = setup();
    type('daily_limit', '80');
    type('footer', ' Reply STOP ');
    fireEvent.click(screen.getByRole('switch', { name: 'Check that a number is on WhatsApp before sending' }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...values, daily_limit: 80, opt_out_footer: 'Reply STOP', check_numbers: false });
  });

  it('adds an opt-out word and refuses to lose the last one', async () => {
    const { onSubmit, save } = setup();
    const words = screen.getByRole('combobox', { name: 'Words that mean stop' });
    fireEvent.change(words, { target: { value: 'band karo' } });
    fireEvent.keyDown(words, { key: 'Enter' });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].opt_out_keywords).toEqual(['stop', 'band karo']);

    fireEvent.keyDown(words, { key: 'Backspace' });
    fireEvent.keyDown(words, { key: 'Backspace' });
    save();
    expect(await screen.findByText('Keep at least one opt-out word.')).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('asks for a whole number when a box is emptied, and for one in range', async () => {
    const { onSubmit, save } = setup();
    type('hourly_limit', '');
    type('cooldown_days', '91');
    save();
    expect(await screen.findByText('Enter a whole number.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 0 to 90.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says when the new people limit is over the daily one', async () => {
    const { onSubmit, save } = setup();
    type('new_contacts_daily_limit', '61');
    save();
    expect(await screen.findByText('This cannot be more than the daily limit.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the hours on time pickers', () => {
    setup();
    expect(screen.getByRole('group', { name: 'Send from' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Send until' })).toBeInTheDocument();
  });

  it('shows the server error, goes back on Cancel and locks while saving', () => {
    const { onCancel } = setup({ error: 'daily_limit: Too big' });
    expect(screen.getByRole('alert')).toHaveTextContent('daily_limit: Too big');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('locks while saving', () => {
    setup({ saving: true });
    expect(screen.getByTestId('wa-safety-save')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
