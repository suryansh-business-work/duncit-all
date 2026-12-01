import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { commentSettingsInputOf, makeCommentSettings, makeInboxAccount } from '../../../../__tests__/mocks';
import { COMMENT_LIMITS, CommentSettingsForm, commentSettingsInput, commentSettingsSchema, commentSettingsValues, holdWordList, templateList, type CommentSettingsFormValues } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const values = (over: Partial<CommentSettingsFormValues> = {}): CommentSettingsFormValues => ({ ...commentSettingsValues(makeCommentSettings()), ...over });

describe('comment settings values', () => {
  it('reads saved replies one per line and held words once each, upper-cased', () => {
    expect(templateList(' Thanks!\n\n  See you \n')).toEqual(['Thanks!', 'See you']);
    expect(holdWordList(' refund, Payment ,refund,, ')).toEqual(['REFUND', 'PAYMENT']);
    expect(templateList('')).toEqual([]);
    expect(holdWordList('')).toEqual([]);
  });

  it('turns the saved settings into the form and back', () => {
    const settings = makeCommentSettings({ reply_source: 'TEMPLATE', positive_templates: ['Thanks {name}!', 'See you'] });
    const form = commentSettingsValues(settings);
    expect(form.positive_templates).toBe('Thanks {name}!\nSee you');
    expect(form.hold_words).toBe('REFUND, PAYMENT');
    expect(commentSettingsInput(form)).toEqual(commentSettingsInputOf(settings));
  });

  it('reads a stored action it has no choice for as leaving it to a person', () => {
    const form = commentSettingsValues(makeCommentSettings({ positive_action: 'DELETE', flagged_action: 'REPLY', negative_action: 'DELETE' }));
    expect(form).toMatchObject({ positive_action: 'NONE', flagged_action: 'NONE', negative_action: 'DELETE' });
  });
});

describe('commentSettingsSchema', () => {
  const schema = commentSettingsSchema(t);
  const messages = (over: Partial<CommentSettingsFormValues>) => {
    const result = schema.safeParse(values(over));
    return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | ');
  };

  it('takes the defaults', () => {
    expect(messages({})).toBe('');
  });

  it('refuses numbers out of bounds or not whole', () => {
    expect(messages({ max_age_hours: 0 })).toBe('marketing.comments.numberRange:{"min":1,"max":168}');
    expect(messages({ delete_daily_cap: 201 })).toBe('marketing.comments.numberRange:{"min":0,"max":200}');
    expect(messages({ reply_daily_cap: 501 })).toBe('marketing.comments.numberRange:{"min":0,"max":500}');
    expect(messages({ reply_delay_minutes: 1.5 })).toBe('marketing.comments.wholeNumber');
    expect(messages({ reply_person_gap_hours: -1 })).toBe('marketing.comments.numberRange:{"min":0,"max":168}');
  });

  it('wants a reason to delete, and a saved reply wherever saved replies answer', () => {
    expect(messages({ delete_categories: [] })).toBe('marketing.comments.categoriesRequired');
    expect(messages({ delete_categories: [], flagged_action: 'NONE' })).toBe('');
    expect(messages({ reply_source: 'TEMPLATE', negative_action: 'REPLY', negative_templates: 'Sorry' })).toBe('marketing.comments.templatesRequired');
    expect(messages({ reply_source: 'TEMPLATE', positive_templates: 'Thanks!' })).toBe('');
  });

  it('refuses too many saved replies or words, and one too long', () => {
    const { templates, hold_words: words } = COMMENT_LIMITS;
    const many = (count: number, separator: string) => Array.from({ length: count }, (_, i) => `w${i}`).join(separator);
    expect(messages({ positive_templates: many(templates.max + 1, '\n') })).toBe('marketing.comments.tooManyTemplates:{"max":10}');
    expect(messages({ neutral_templates: 'x'.repeat(templates.length + 1) })).toBe('marketing.comments.templateTooLong:{"max":250}');
    expect(messages({ hold_words: many(words.max + 1, ',') })).toBe('marketing.comments.tooManyWords:{"max":40}');
    expect(messages({ hold_words: 'x'.repeat(words.length + 1) })).toBe('marketing.comments.wordTooLong:{"max":40}');
  });
});

describe('CommentSettingsForm', () => {
  const renderForm = (over: Partial<Parameters<typeof CommentSettingsForm>[0]> = {}) => {
    const onSubmit = vi.fn(() => Promise.resolve());
    renderWithProviders(<CommentSettingsForm settings={makeCommentSettings()} accounts={[makeInboxAccount()]} canEdit onSubmit={onSubmit} {...over} />);
    return onSubmit;
  };
  const pick = async (name: string | RegExp, option: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
  };
  const optionsOf = async (name: string | RegExp) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name }));
    const found = within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    return found;
  };

  it('never offers to delete praise, nor to answer what is flagged', async () => {
    renderForm();
    expect(await optionsOf('Positive')).toEqual(['Leave it to a person', 'Reply']);
    expect(await optionsOf('Neutral')).toEqual(['Leave it to a person', 'Reply']);
    expect(await optionsOf('Negative')).toEqual(['Leave it to a person', 'Reply', 'Delete']);
    expect(await optionsOf('Flagged')).toEqual(['Leave it to a person', 'Delete']);
  });

  it('saves what was changed, as the server takes it', async () => {
    const onSubmit = renderForm();
    expect(screen.getByTestId('comment-settings-save')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Automation on'));
    await pick('Neutral', 'Reply');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Replies a day per account/ }), { target: { value: '10' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Words and phrases' }), { target: { value: 'refund, call me' } });
    await waitFor(() => expect(screen.getByTestId('comment-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('comment-settings-save'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, neutral_action: 'REPLY', reply_daily_cap: 10, hold_words: ['REFUND', 'CALL ME'], delete_categories: ['ABUSE', 'SPAM'] }))
    );
  });

  it('asks for the saved replies of the sentiments that are answered, and only then', async () => {
    const onSubmit = renderForm();
    expect(screen.queryByRole('textbox', { name: /Saved replies/ })).not.toBeInTheDocument();
    await pick('Who writes the reply', 'Saved replies');
    const positive = await screen.findByRole('textbox', { name: /Saved replies to positive comments/ });
    expect(screen.queryByRole('textbox', { name: /Saved replies to neutral comments/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('comment-settings-save'));
    expect(await screen.findByText('Write at least one saved reply.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(positive, { target: { value: 'Thanks {name}!' } });
    fireEvent.click(screen.getByTestId('comment-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ reply_source: 'TEMPLATE', positive_templates: ['Thanks {name}!'] })));
  });

  it('warns while comments would be deleted with nobody checking', async () => {
    renderForm({ settings: makeCommentSettings({ enabled: true }) });
    expect(screen.queryByTestId('comment-settings-unattended')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText('Wait for approval')[1]);
    expect(await screen.findByTestId('comment-settings-unattended')).toHaveTextContent('Comments will be deleted with nobody checking first.');
    await pick('Flagged', 'Leave it to a person');
    await waitFor(() => expect(screen.queryByTestId('comment-settings-unattended')).not.toBeInTheDocument());
    await pick('Negative', 'Delete');
    expect(await screen.findByTestId('comment-settings-unattended')).toBeInTheDocument();
  });

  it('names the accounts whose comments it must leave to a person, and what they cannot do', () => {
    renderForm({
      accounts: [
        makeInboxAccount({ id: 'ok', name: 'Duncit IG' }),
        makeInboxAccount({ id: 'fb', name: 'Duncit Page', platform: 'FACEBOOK', comment_reply_missing_permission: 'pages_manage_engagement', comment_removal_missing_permission: 'pages_manage_engagement' }),
        makeInboxAccount({ id: 'x', name: 'Duncit X', platform: 'X', comment_removal_missing_permission: 'tweet.moderate.write' }),
      ],
    });
    expect(screen.getByTestId('comment-settings-limited')).toHaveTextContent('Duncit Page: cannot reply, cannot take comments down; Duncit X: cannot take comments down');
  });

  it('is quiet about accounts that may do everything, and read-only for someone who may not change it', () => {
    renderForm({ canEdit: false });
    expect(screen.queryByTestId('comment-settings-limited')).not.toBeInTheDocument();
    expect(screen.getByTestId('comment-settings-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('comment-settings-save')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Automation on')).toBeDisabled();
  });
});
