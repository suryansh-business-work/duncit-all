import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { DEFAULT_REPLY_OPTIONS, REPLY_LANGUAGES, REPLY_PROMPT_MAX, ReplyOptionsDialog, ReplyOptionsForm, type ReplyOptionsFormProps } from '.';

const renderForm = (over: Partial<ReplyOptionsFormProps> = {}, Form: typeof ReplyOptionsForm = ReplyOptionsForm) => {
  const props: ReplyOptionsFormProps = { purpose: 'SUGGEST', initial: DEFAULT_REPLY_OPTIONS, detected: null, busy: false, onSubmit: vi.fn(), onCancel: vi.fn(), ...over };
  renderWithProviders(<Form {...props} />);
  return props;
};
const submit = () => fireEvent.click(screen.getByTestId('reply-options-submit'));
const basis = (name: RegExp) => screen.getByRole('radio', { name });
const prompt = () => screen.queryByRole('textbox', { name: /Prompt/ });
const languages = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Language/ }));
  return within(screen.getByRole('listbox')).getAllByRole('option');
};

describe('ReplyOptionsForm', () => {
  it('goes by the chat history in the person’s own language until something else is picked', async () => {
    const { onSubmit } = renderForm();
    expect(basis(/Chat history/)).toBeChecked();
    expect(prompt()).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ basis: 'HISTORY', prompt: '', language: 'AUTO' }));
  });

  it('asks for a prompt only where the reply goes by one, and hands it back trimmed', async () => {
    const { onSubmit } = renderForm();
    fireEvent.click(basis(/My prompt/));
    submit();
    expect(await screen.findByText('Write at least 3 characters on what it should say.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: /Prompt/ }), { target: { value: '  Sunday ke pod ke liye bulao  ' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ basis: 'PROMPT', prompt: 'Sunday ke pod ke liye bulao', language: 'AUTO' }));
  });

  it('refuses a prompt longer than the server takes, and takes the longest one', async () => {
    const { onSubmit } = renderForm({ initial: { basis: 'PROMPT', prompt: 'x'.repeat(REPLY_PROMPT_MAX + 1), language: 'AUTO' } });
    submit();
    expect(await screen.findByText(`Keep it under ${REPLY_PROMPT_MAX} characters.`)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /Prompt/ }), { target: { value: 'x'.repeat(REPLY_PROMPT_MAX) } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('drops a prompt that was typed and then not gone by', async () => {
    const { onSubmit } = renderForm({ initial: { basis: 'PROMPT', prompt: 'Invite them', language: 'HINDI' } });
    fireEvent.click(basis(/Chat history/));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ basis: 'HISTORY', prompt: '', language: 'HINDI' }));
  });

  it('lists every language, says which one it found, and takes another', async () => {
    const { onSubmit } = renderForm({ detected: 'HINGLISH' });
    const options = languages();
    expect(options).toHaveLength(REPLY_LANGUAGES.length);
    expect(options[0]).toHaveTextContent('Auto-detect (Hinglish)');
    fireEvent.click(screen.getByRole('option', { name: 'Hindi (हिन्दी)' }));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ basis: 'HISTORY', prompt: '', language: 'HINDI' }));
  });

  it('only says Auto-detect while the person’s language is not known', () => {
    renderForm();
    expect(languages()[0]).toHaveTextContent(/^Auto-detect$/);
  });

  it('keeps its submit from the message box it is drawn over', async () => {
    const outer = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onSubmit = vi.fn();
    renderWithProviders(
      <form onSubmit={outer}>
        <ReplyOptionsDialog purpose="SUGGEST" initial={DEFAULT_REPLY_OPTIONS} detected={null} busy={false} onSubmit={onSubmit} onCancel={vi.fn()} />
      </form>
    );
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('ReplyOptionsDialog', () => {
  it('is cancelled by its button and by Escape, but not while the AI is at work', () => {
    const { onCancel } = renderForm({}, ReplyOptionsDialog);
    expect(screen.getByRole('dialog', { name: 'Suggest a reply' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('cannot be left while it is busy', () => {
    const { onCancel } = renderForm({ busy: true }, ReplyOptionsDialog);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('warns before the AI starts writing to somebody by itself, and not when only what it goes by changes', () => {
    renderForm({ purpose: 'AUTO_REPLY' }, ReplyOptionsDialog);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('saves a change without that warning', () => {
    renderForm({ purpose: 'CHANGE_AUTO_REPLY' }, ReplyOptionsDialog);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('reply-options-submit')).toHaveTextContent('Save');
  });
});
