import { describe, expect, it, vi } from 'vitest';
import type { SocialDmAutomationInput } from '@duncit/gql-types';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { makeDmAutomation } from '../../../../../__tests__/mocks';
import type { SocialDmAutomation } from '../queries';
import { AUTOMATION_LIMITS, automationInput, automationValues, dmAutomationSchema, DmAutomationForm, type AutomationNumber, type DmAutomationValues } from '.';

// The picker's own sections are MUI's to test; here it is a box that holds a time of day.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: ({ label, value, disabled, onChange, slotProps }: {
    label: string;
    value: Date;
    disabled: boolean;
    onChange: (time: Date | null) => void;
    slotProps: { textField: { helperText: string; error: boolean; required: boolean } };
  }) => (
    <label>
      <input
        aria-label={label}
        disabled={disabled}
        required={slotProps.textField.required}
        aria-invalid={slotProps.textField.error}
        value={`${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`}
        onChange={(event) => onChange(event.target.value ? new Date(`2026-01-01T${event.target.value}:00`) : null)}
      />
      <span>{slotProps.textField.helperText}</span>
    </label>
  ),
}));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

/** Every field the server takes: one added there and not here does not compile. */
const SERVER_TAKES: Record<keyof SocialDmAutomationInput, true> = {
  ai_reply_enabled: true,
  ai_reply_all_chats: true,
  ai_reply_new_chats: true,
  ai_reply_approval: true,
  ai_reply_delay_seconds: true,
  ai_reply_schedule: true,
  ai_reply_from: true,
  ai_reply_to: true,
  ai_reply_chat_cap: true,
  ai_reply_account_cap: true,
  ai_reply_tone: true,
  ai_reply_basis: true,
  ai_reply_prompt: true,
  ai_reply_language: true,
  ai_reply_knowledge: true,
  ai_reply_disclosure: true,
  ai_reply_handoff_keywords: true,
  ai_reply_handoff_message: true,
  follow_up_enabled: true,
  follow_up_hours: true,
  auto_sentiment: true,
  auto_map_leads: true,
  auto_lead_from_hot: true,
  auto_close_days: true,
};

describe('the values', () => {
  it('go to the form and back as they were, the words as one line', () => {
    const settings = makeDmAutomation({ ai_reply_schedule: 'BETWEEN', ai_reply_basis: 'PROMPT', ai_reply_prompt: 'Invite them to Sunday.', ai_reply_language: 'HINGLISH', auto_close_days: 14 });
    const values = automationValues(settings);
    expect(values.ai_reply_handoff_keywords).toBe('HUMAN, AGENT');
    expect(automationInput(values)).toEqual(settings);
  });

  it('are sent trimmed, each word once and in capitals', () => {
    const sent = automationInput({
      ...automationValues(makeDmAutomation()),
      ai_reply_knowledge: '  Open on Sundays. ',
      ai_reply_disclosure: ' I am an AI. ',
      ai_reply_handoff_message: ' One moment. ',
      ai_reply_handoff_keywords: ' human, Call me ,human,, ',
    });
    expect(sent).toMatchObject({
      ai_reply_knowledge: 'Open on Sundays.',
      ai_reply_disclosure: 'I am an AI.',
      ai_reply_handoff_message: 'One moment.',
      ai_reply_handoff_keywords: ['HUMAN', 'CALL ME'],
    });
  });

  it('carry a prompt only where the replies go by one', () => {
    const typed = { ...automationValues(makeDmAutomation()), ai_reply_prompt: ' Invite them. ' };
    expect(automationInput({ ...typed, ai_reply_basis: 'PROMPT' }).ai_reply_prompt).toBe('Invite them.');
    expect(automationInput({ ...typed, ai_reply_basis: 'HISTORY' }).ai_reply_prompt).toBe('');
  });

  it('keep times the server can read where the hours are not read at all', () => {
    const cleared = { ...automationValues(makeDmAutomation()), ai_reply_from: '', ai_reply_to: '18:00' };
    expect(automationInput(cleared)).toMatchObject({ ai_reply_schedule: 'ALWAYS', ai_reply_from: '00:00', ai_reply_to: '18:00' });
  });
});

describe('dmAutomationSchema', () => {
  const schema = dmAutomationSchema(t);
  const valid = (over: Partial<Record<keyof DmAutomationValues, unknown>> = {}) => ({ ...automationValues(makeDmAutomation()), ...over });
  /** What is wrong, as "field message" lines. */
  const wrong = (over: Partial<Record<keyof DmAutomationValues, unknown>>): string[] => {
    const result = schema.safeParse(valid(over));
    return result.success ? [] : result.error.issues.map(({ path, message }) => `${path.join('.')} ${message}`);
  };
  const NUMBERS: AutomationNumber[] = ['ai_reply_delay_seconds', 'ai_reply_chat_cap', 'ai_reply_account_cap', 'follow_up_hours', 'auto_close_days'];

  it('takes what the server first keeps', () => {
    expect(schema.safeParse(valid()).success).toBe(true);
  });

  it.each(NUMBERS.map((name) => [name, AUTOMATION_LIMITS[name].min, AUTOMATION_LIMITS[name].max] as const))('holds %s to %i up to %i, whole', (name, min, max) => {
    const range = `${name} marketing.socialSettings.numberRange:${JSON.stringify({ min, max })}`;
    expect(wrong({ [name]: min })).toEqual([]);
    expect(wrong({ [name]: String(max) })).toEqual([]);
    expect(wrong({ [name]: min - 1 })).toEqual([range]);
    expect(wrong({ [name]: max + 1 })).toEqual([range]);
    expect(wrong({ [name]: min + 0.5 })).toEqual([`${name} marketing.socialSettings.wholeNumber`]);
    // An emptied box is no number; read as 0 it would close no chat, or every one at once.
    expect(wrong({ [name]: '' })).toEqual([`${name} marketing.socialSettings.wholeNumber`]);
  });

  it('matches the bounds the server holds', () => {
    expect(AUTOMATION_LIMITS).toEqual({
      ai_reply_delay_seconds: { min: 5, max: 600 },
      ai_reply_chat_cap: { min: 1, max: 100 },
      ai_reply_account_cap: { min: 1, max: 1000 },
      follow_up_hours: { min: 1, max: 20 },
      auto_close_days: { min: 0, max: 90 },
      keywords: { max: 20, length: 30 },
      knowledge: 4000,
      disclosure: 200,
      handoffMessage: 500,
    });
  });

  it.each([
    ['ai_reply_knowledge', 4000],
    ['ai_reply_disclosure', 200],
    ['ai_reply_handoff_message', 500],
  ] as const)('holds %s to %i characters', (name, max) => {
    expect(wrong({ [name]: 'k'.repeat(max) })).toEqual([]);
    expect(wrong({ [name]: 'k'.repeat(max + 1) })).toEqual([`${name} marketing.dmAutomation.tooLong:${JSON.stringify({ max })}`]);
  });

  it('refuses too many words, or one too long', () => {
    const words = (count: number) => Array.from({ length: count }, (_, at) => `W${at}`).join(',');
    expect(wrong({ ai_reply_handoff_keywords: words(20) })).toEqual([]);
    expect(wrong({ ai_reply_handoff_keywords: words(21) })).toEqual(['ai_reply_handoff_keywords marketing.socialSettings.tooManyKeywords:{"max":20}']);
    expect(wrong({ ai_reply_handoff_keywords: 'x'.repeat(30) })).toEqual([]);
    expect(wrong({ ai_reply_handoff_keywords: `HUMAN, ${'x'.repeat(31)}` })).toEqual(['ai_reply_handoff_keywords marketing.socialSettings.keywordTooLong:{"max":30}']);
  });

  it.each(['BETWEEN', 'OUTSIDE'])('wants two different times of day for %s', (ai_reply_schedule) => {
    expect(wrong({ ai_reply_schedule })).toEqual([]);
    // Across midnight is as good as any.
    expect(wrong({ ai_reply_schedule, ai_reply_from: '20:00', ai_reply_to: '09:00' })).toEqual([]);
    expect(wrong({ ai_reply_schedule, ai_reply_from: '09:00', ai_reply_to: '09:00' })).toEqual(['ai_reply_to marketing.dmAutomation.timesDiffer']);
    expect(wrong({ ai_reply_schedule, ai_reply_from: '' })).toEqual(['ai_reply_from marketing.dmAutomation.timeInvalid']);
    expect(wrong({ ai_reply_schedule, ai_reply_to: '25:00' })).toEqual(['ai_reply_to marketing.dmAutomation.timeInvalid']);
    expect(wrong({ ai_reply_schedule, ai_reply_from: '', ai_reply_to: '' })).toEqual(['ai_reply_from marketing.dmAutomation.timeInvalid', 'ai_reply_to marketing.dmAutomation.timeInvalid']);
  });

  it('asks for no times that are not read', () => {
    expect(wrong({ ai_reply_from: '09:00', ai_reply_to: '09:00' })).toEqual([]);
    expect(wrong({ ai_reply_from: '', ai_reply_to: '' })).toEqual([]);
  });

  it('wants a prompt where the replies go by one, and reads none where they do not', () => {
    expect(wrong({ ai_reply_basis: 'PROMPT', ai_reply_prompt: 'Say hello' })).toEqual([]);
    expect(wrong({ ai_reply_basis: 'PROMPT', ai_reply_prompt: ' a ' })).toEqual(['ai_reply_prompt marketing.replyOptions.promptRequired:{"min":3}']);
    expect(wrong({ ai_reply_basis: 'PROMPT', ai_reply_prompt: 'a'.repeat(1001) })).toEqual(['ai_reply_prompt marketing.replyOptions.promptTooLong:{"max":1000}']);
    expect(wrong({ ai_reply_basis: 'HISTORY', ai_reply_prompt: '' })).toEqual([]);
  });

  it.each([
    ['ai_reply_schedule', 'SOMETIMES'],
    ['ai_reply_tone', 'RUDE'],
    ['ai_reply_basis', 'GUESS'],
    ['ai_reply_language', 'KLINGON'],
  ])('knows no such %s as %s', (name, value) => {
    expect(wrong({ [name]: value })).toHaveLength(1);
  });
});

describe('DmAutomationForm', () => {
  const renderForm = (over: Partial<SocialDmAutomation> = {}, canEdit = true) => {
    const onSubmit = vi.fn<(input: SocialDmAutomation) => Promise<void>>(async () => undefined);
    // As Apollo keeps it: with the type's name beside the settings.
    const stored = { __typename: 'SocialDmAutomation', ...makeDmAutomation(over) };
    renderWithProviders(<DmAutomationForm settings={stored} canEdit={canEdit} onSubmit={onSubmit} />);
    return onSubmit;
  };
  const number = (name: RegExp) => screen.getByRole('spinbutton', { name });
  const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
  const choose = async (field: string, option: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  };
  const save = async () => {
    const button = screen.getByTestId('dm-automation-save');
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
  };

  it('says what no setting can loosen, and what each one does', () => {
    renderForm();
    expect(screen.getByTestId('dm-automation-safety')).toHaveTextContent('These are not settings and cannot be switched off');
    expect(screen.queryByTestId('dm-automation-read-only')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'AI auto-reply allowed' })).toHaveAccessibleDescription('The master switch. Off stops the AI in every chat at once.');
    expect(screen.getByRole('switch', { name: 'Map chats to leads automatically' })).toHaveAccessibleDescription(/exactly one lead. Never by name/);
    expect(number(/Wait before answering/)).toHaveAccessibleDescription(/5 to 600/);
    expect(screen.getByRole('textbox', { name: 'What the AI may also say' })).toHaveAccessibleDescription(/Up to 4,?000 characters/);
    expect(screen.getByTestId('dm-automation-save')).toBeDisabled();
  });

  it('shows what is kept', () => {
    renderForm({ ai_reply_enabled: true, auto_sentiment: false, ai_reply_chat_cap: 7, ai_reply_tone: 'PLAYFUL' });
    expect(screen.getByRole('switch', { name: 'AI auto-reply allowed' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Read sentiment after each message' })).not.toBeChecked();
    expect(number(/Answers per chat in 24 hours/)).toHaveValue(7);
    expect(screen.getByRole('combobox', { name: 'Tone' })).toHaveTextContent('Playful');
    expect(screen.getByRole('textbox', { name: 'Words that ask for a person' })).toHaveValue('HUMAN, AGENT');
  });

  it('asks for hours only where they are kept to', async () => {
    renderForm();
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    await choose('When the AI answers', 'Only between these times');
    expect(screen.getByLabelText('From')).toHaveValue('09:00');
    expect(screen.getByLabelText('To')).toHaveValue('18:00');
    expect(screen.getByLabelText('From')).toBeRequired();
    await choose('When the AI answers', 'Only outside these times');
    expect(screen.getByLabelText('To')).toBeInTheDocument();
    await choose('When the AI answers', 'At any hour');
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('To')).not.toBeInTheDocument();
  });

  it('asks for a prompt only where the replies go by one', async () => {
    const onSubmit = renderForm();
    expect(screen.queryByRole('textbox', { name: 'Prompt' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /My prompt/ }));
    await save();
    expect(await screen.findByText('Write at least 3 characters on what it should say.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    type(screen.getByRole('textbox', { name: 'Prompt' }), ' Invite them to Sunday. ');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ai_reply_basis: 'PROMPT', ai_reply_prompt: 'Invite them to Sunday.' })));
  });

  it('saves everything the server takes and nothing else, numbers as numbers', async () => {
    const onSubmit = renderForm();
    fireEvent.click(screen.getByRole('switch', { name: 'AI auto-reply allowed' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Ask before sending' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Send one follow-up' }));
    type(number(/Wait before answering/), '45');
    type(number(/Answers per account/), '1000');
    type(number(/Hours of quiet/), '20');
    type(number(/Mark quiet chats done/), '30');
    type(screen.getByRole('textbox', { name: 'Words that ask for a person' }), 'human, call me');
    type(screen.getByRole('textbox', { name: 'What they are told' }), '');
    await choose('When the AI answers', 'Only outside these times');
    type(screen.getByLabelText('From'), '10:30');
    await choose('Tone', 'Short and to the point');
    await choose('Language', 'Hinglish');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      ...makeDmAutomation(),
      ai_reply_enabled: true,
      ai_reply_approval: false,
      follow_up_enabled: true,
      ai_reply_delay_seconds: 45,
      ai_reply_account_cap: 1000,
      follow_up_hours: 20,
      auto_close_days: 30,
      ai_reply_handoff_keywords: ['HUMAN', 'CALL ME'],
      ai_reply_handoff_message: '',
      ai_reply_schedule: 'OUTSIDE',
      ai_reply_from: '10:30',
      ai_reply_tone: 'CONCISE',
      ai_reply_language: 'HINGLISH',
    });
    expect(Object.keys(onSubmit.mock.calls[0][0]).sort((a, b) => a.localeCompare(b))).toEqual(Object.keys(SERVER_TAKES).sort((a, b) => a.localeCompare(b)));
  });

  it('says what is wrong as it is typed, and saves nothing until it is right', async () => {
    const onSubmit = renderForm();
    type(number(/Wait before answering/), '4');
    expect(await screen.findByText('Use a number from 5 to 600.')).toBeInTheDocument();
    expect(number(/Wait before answering/)).toHaveAttribute('aria-invalid', 'true');
    await save();
    await waitFor(() => expect(number(/Wait before answering/)).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
    type(number(/Wait before answering/), '5');
    await waitFor(() => expect(screen.queryByText('Use a number from 5 to 600.')).not.toBeInTheDocument());
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ai_reply_delay_seconds: 5 })));
  });

  it('does not read an emptied number as none', async () => {
    const onSubmit = renderForm({ auto_close_days: 14 });
    type(number(/Mark quiet chats done/), '');
    expect(await screen.findByText('Use a whole number.')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(number(/Mark quiet chats done/)).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses the same time twice, and a time that is missing', async () => {
    const onSubmit = renderForm({ ai_reply_schedule: 'BETWEEN' });
    type(screen.getByLabelText('To'), '09:00');
    await save();
    expect(await screen.findByText('Pick two different times.')).toBeInTheDocument();
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true');
    type(screen.getByLabelText('To'), '');
    expect(await screen.findByText('Pick a time.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is not held up by a time it no longer asks for', async () => {
    const onSubmit = renderForm({ ai_reply_schedule: 'BETWEEN' });
    type(screen.getByLabelText('From'), '');
    await choose('When the AI answers', 'At any hour');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ai_reply_schedule: 'ALWAYS', ai_reply_from: '00:00', ai_reply_to: '18:00' })));
  });

  it('waits while it saves', async () => {
    let finish: () => void = () => undefined;
    const onSubmit = renderForm();
    onSubmit.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole('switch', { name: 'Answer new chats' }));
    await save();
    await waitFor(() => expect(screen.getByTestId('dm-automation-save')).toBeDisabled());
    expect(screen.getByRole('switch', { name: 'Answer new chats' })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Answer new chats' })).toBeEnabled());
  });

  it('can be read and not changed by anyone but a manager', () => {
    renderForm({ ai_reply_schedule: 'BETWEEN', ai_reply_basis: 'PROMPT', ai_reply_prompt: 'Invite them.' }, false);
    expect(screen.getByTestId('dm-automation-read-only')).toHaveTextContent('Only a marketing manager can change these settings. You can read them.');
    expect(screen.queryByTestId('dm-automation-save')).not.toBeInTheDocument();
    for (const role of ['switch', 'spinbutton', 'textbox', 'radio'] as const) {
      const fields = screen.getAllByRole(role);
      expect(fields.length).toBeGreaterThan(0);
      for (const field of fields) expect(field).toBeDisabled();
    }
    const menus = screen.getAllByRole('combobox');
    expect(menus).toHaveLength(3);
    for (const menu of menus) expect(menu).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('From')).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Invite them.');
  });
});
