import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/testkit';
import BotSettingsForm from './bot-settings.form';
import { botSettingsInput, botSettingsValuesOf, buildBotSettingsSchema, testNumbersOf, type BotSettingsFormValues } from './bot-settings.types';

/** Reads the key and its vars back, so a message names the rule it came from. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key;
const schema = buildBotSettingsSchema(t);

const values = (over: Partial<BotSettingsFormValues> = {}): BotSettingsFormValues => ({
  numbers: ['acc1'],
  test_mode: false,
  test_numbers_text: '',
  takeover_hours: 4,
  ...over,
});

const errorsOf = (input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
};

describe('buildBotSettingsSchema', () => {
  it('saves no number and test mode without test numbers: the server lists those as issues', () => {
    expect(errorsOf(values({ numbers: [], test_mode: true }))).toEqual({});
  });

  it('takes 0 to 168 quiet hours, whole only', () => {
    expect(errorsOf(values({ takeover_hours: 0 }))).toEqual({});
    expect(errorsOf(values({ takeover_hours: 168 }))).toEqual({});
    for (const hours of [-1, 169, 1.5]) {
      expect(errorsOf(values({ takeover_hours: hours }))).toEqual({ takeover_hours: 'ai.automation.bot.takeoverInvalid({"max":168})' });
    }
  });

  it('takes up to twenty numbers and twenty valid test numbers', () => {
    const keys = Array.from({ length: 21 }, (_value, index) => `n${index}`);
    expect(errorsOf(values({ numbers: keys.slice(0, 20) }))).toEqual({});
    expect(errorsOf(values({ numbers: keys }))).toEqual({ numbers: 'ai.automation.bot.numbersMax({"max":20})' });
    const tests = Array.from({ length: 21 }, (_value, index) => `9198000000${String(index).padStart(2, '0')}`);
    expect(errorsOf(values({ test_numbers_text: tests.slice(0, 20).join('\n') }))).toEqual({});
    expect(errorsOf(values({ test_numbers_text: tests.join('\n') }))).toEqual({ test_numbers_text: 'ai.automation.bot.testNumbersMax({"max":20})' });
    expect(errorsOf(values({ test_numbers_text: '919811111111\n12' }))).toEqual({
      test_numbers_text: 'ai.automation.bot.testNumberInvalid({"number":"12"})',
    });
  });
});

describe('bot settings mappers', () => {
  it('reads one test number per line, blanks and spaces dropped', () => {
    expect(testNumbersOf(' 919811111111 \n\n+919822222222\n')).toEqual(['919811111111', '+919822222222']);
  });

  it('maps a saved bot to the form and back', () => {
    const form = botSettingsValuesOf({ numbers: ['a', 'b'], test_mode: true, test_numbers: ['919811111111', '919822222222'], takeover_hours: 6 });
    expect(form).toEqual(values({ numbers: ['a', 'b'], test_mode: true, test_numbers_text: '919811111111\n919822222222', takeover_hours: 6 }));
    expect(botSettingsInput({ ...form, takeover_hours: 9 })).toEqual({
      numbers: ['a', 'b'],
      test_mode: true,
      test_numbers: ['919811111111', '919822222222'],
      takeover_hours: 9,
    });
  });
});

const NUMBER = { key: 'acc1', label: 'Sales line', phone: '919800000001', status: 'CONNECTED', ready: true };

/** The panel around the form: a save elsewhere hands it new saved settings. */
function Host({ onSubmit }: Readonly<{ onSubmit: (values: BotSettingsFormValues) => void }>) {
  const [saved, setSaved] = useState(values({ numbers: [] }));
  return (
    <>
      <button type="button" onClick={() => setSaved(values({ numbers: ['acc1'] }))}>
        saved elsewhere
      </button>
      <BotSettingsForm defaultValues={saved} numbers={[NUMBER]} showTakeover={false} onSubmit={onSubmit} />
    </>
  );
}

describe('BotSettingsForm', () => {
  it('picks the form up again when the saved settings change', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<Host onSubmit={onSubmit} />);
    const box = screen.getByRole('checkbox', { name: 'Sales line (919800000001)' });
    expect(box).not.toBeChecked();
    expect(screen.queryByTestId('automation-bot-takeover')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'saved elsewhere' }));
    await waitFor(() => expect(box).toBeChecked());
    fireEvent.click(screen.getByTestId('automation-bot-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(values({ numbers: ['acc1'] })));
  });
});
