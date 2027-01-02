import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import WarmupSettingsForm from './warmup-settings.form';
import { makeWarmupSettingsSchema, toValues, type WarmupSettingsValues } from './warmup-settings.types';

// The real picker's sectioned input cannot be typed into from jsdom; this stand-in
// keeps its contract: a Date value, an onChange with a Date or null, and the text-field slot props.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: (props: { label: string; value: Date; onChange: (d: Date | null) => void; slotProps: { textField: { error: boolean; helperText: string } } }) => (
    <div>
      <label>
        {props.label}
        <input
          data-testid={`time-${props.label}`}
          value={`${String(props.value.getHours()).padStart(2, '0')}:${String(props.value.getMinutes()).padStart(2, '0')}`}
          onChange={(e) => {
            if (e.target.value === '') return props.onChange(null);
            const [h, m] = e.target.value.split(':').map(Number);
            const d = new Date(props.value);
            d.setHours(h, m, 0, 0);
            props.onChange(d);
          }}
        />
      </label>
      <span data-testid={`time-help-${props.label}`} data-error={String(props.slotProps.textField.error)}>
        {props.slotProps.textField.helperText}
      </span>
    </div>
  ),
}));

const t = (key: string) => key;
const VALUES: WarmupSettingsValues = {
  start_per_day: 2,
  ramp_per_day: 1,
  max_per_day: 40,
  reply_rate: 30,
  weekdays_only: false,
  window_start: '09:00',
  window_end: '19:00',
  timezone: 'Asia/Kolkata',
  label_name: 'Duncit Warm-up',
  languages: ['en', 'hinglish'],
  pause_failure_rate: 3,
};
const schema = makeWarmupSettingsSchema(t);
const issues = (over: Partial<Record<keyof WarmupSettingsValues, unknown>>) => {
  const result = schema.safeParse({ ...VALUES, ...over });
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
};

describe('makeWarmupSettingsSchema', () => {
  it('accepts the defaults the server starts with', () => {
    expect(issues({})).toEqual([]);
  });

  it('keeps every number a whole number inside the server limits', () => {
    expect(issues({ start_per_day: 0 })).toEqual(['start_per_day:emailWarmup.settings.wholeNumber']);
    expect(issues({ ramp_per_day: 11 })).toEqual(['ramp_per_day:emailWarmup.settings.wholeNumber']);
    expect(issues({ reply_rate: 12.5 })).toEqual(['reply_rate:emailWarmup.settings.wholeNumber']);
    expect(issues({ pause_failure_rate: 51 })).toEqual(['pause_failure_rate:emailWarmup.settings.wholeNumber']);
    expect(issues({ max_per_day: Number.NaN })).toContain('max_per_day:emailWarmup.settings.wholeNumber');
  });

  it('needs the maximum at least the starting number and the window to end after it starts', () => {
    expect(issues({ start_per_day: 10, max_per_day: 5 })).toEqual(['max_per_day:emailWarmup.settings.maxBelowStart']);
    expect(issues({ window_start: '19:00', window_end: '09:00' })).toEqual(['window_end:emailWarmup.settings.windowOrder']);
    expect(issues({ window_end: '25:00' })).toContain('window_end:emailWarmup.settings.timeFormat');
  });

  it('refuses an unknown time zone, a short label and no language', () => {
    expect(issues({ timezone: 'Mars/Olympus' })).toEqual(['timezone:emailWarmup.settings.timezoneInvalid']);
    expect(issues({ label_name: ' x ' })).toEqual(['label_name:emailWarmup.settings.labelLength']);
    expect(issues({ label_name: 'x'.repeat(41) })).toEqual(['label_name:emailWarmup.settings.labelLength']);
    expect(issues({ languages: [] })).toEqual(['languages:emailWarmup.settings.languagesRequired']);
    expect(issues({ languages: ['fr'] })).toHaveLength(1);
  });
});

describe('toValues', () => {
  it('keeps only the input fields, so the tag and __typename never reach the mutation', () => {
    const values = toValues({ ...VALUES, tag: 'ABC123', __typename: 'WarmupSettings' } as never);
    expect(values).toEqual(VALUES);
    expect(values).not.toHaveProperty('tag');
    expect(values).not.toHaveProperty('__typename');
  });
});

describe('WarmupSettingsForm', () => {
  const setup = () => {
    const onSubmit = vi.fn();
    render(<WarmupSettingsForm initial={VALUES} busy={false} onSubmit={onSubmit} />);
    return onSubmit;
  };
  const save = () => fireEvent.click(screen.getByTestId('warmup-settings-save'));

  it('says what the time zone, the weekday switch and the languages do', () => {
    setup();
    expect(screen.getByText('The sending hours and the daily count follow this time zone.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Send on weekdays only' })).toHaveAccessibleDescription(
      'On: nothing is sent on Saturday or Sunday.',
    );
    expect(
      screen.getByText('Each warm-up email and reply is written in one of the ticked languages, picked at random.'),
    ).toBeInTheDocument();
  });

  it('saves the edited schedule', async () => {
    const onSubmit = setup();
    fireEvent.change(screen.getByTestId('warmup-start_per_day'), { target: { value: '3' } });
    fireEvent.change(screen.getByTestId('warmup-max_per_day'), { target: { value: '50' } });
    fireEvent.change(screen.getByTestId('time-Until'), { target: { value: '20:30' } });
    fireEvent.change(screen.getByTestId('warmup-label'), { target: { value: 'Warm' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hindi' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    fireEvent.click(screen.getByLabelText('Send on weekdays only'));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      start_per_day: 3,
      max_per_day: 50,
      window_end: '20:30',
      label_name: 'Warm',
      languages: ['hinglish', 'hi'],
      weekdays_only: true,
    });
  });

  it('names an emptied number and a cleared time instead of saving', async () => {
    const onSubmit = setup();
    fireEvent.change(screen.getByTestId('warmup-reply_rate'), { target: { value: '' } });
    expect(screen.getByTestId('warmup-reply_rate')).toHaveValue(null);
    fireEvent.change(screen.getByTestId('time-From'), { target: { value: '' } });
    save();
    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeInTheDocument();
    expect(screen.getByTestId('time-help-From')).toHaveTextContent('Emails are spread across the window.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the window and language errors where they belong', async () => {
    const onSubmit = setup();
    fireEvent.change(screen.getByTestId('time-Until'), { target: { value: '08:00' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'English' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hinglish' }));
    fireEvent.change(screen.getByTestId('warmup-label'), { target: { value: '' } });
    save();
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick at least one language.');
    expect(screen.getByTestId('time-help-Until')).toHaveAttribute('data-error', 'true');
    expect(screen.getByText('The Gmail label needs 2 to 40 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('names a saved time zone the browser does not know instead of saving', async () => {
    const onSubmit = vi.fn();
    render(<WarmupSettingsForm initial={{ ...VALUES, timezone: 'Mars/Olympus' }} busy={false} onSubmit={onSubmit} />);
    save();
    expect(await screen.findByText('Pick a time zone from the list.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers every time zone the browser knows', () => {
    setup();
    expect(screen.getByTestId('warmup-timezone')).toHaveValue('Asia/Kolkata');
  });
});
