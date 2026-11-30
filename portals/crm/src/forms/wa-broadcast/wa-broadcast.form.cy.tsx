import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { waBroadcastDefaults, WaBroadcastForm, waBroadcastSchema, type WaBroadcastValues } from '.';

interface Media {
  kind: string;
  media_url: string;
  file_name: string;
  mime_type: string;
}

// The file field and the AI dialog are tested on their own; here they only hand values over.
vi.mock('../../components/wa-shared/WaMediaField', () => ({
  default: ({ value, onChange, error }: { value: Media; onChange: (v: Media) => void; error?: string }) => (
    <div>
      <span data-testid="media-kind">{value.kind}</span>
      {error && <span>{error}</span>}
      <button type="button" onClick={() => onChange({ kind: 'IMAGE', media_url: 'https://cdn.test/a.jpg', file_name: 'a.jpg', mime_type: 'image/jpeg' })}>
        attach
      </button>
      <button type="button" onClick={() => onChange({ kind: 'VIDEO', media_url: '', file_name: '', mime_type: '' })}>
        attach nothing
      </button>
      <button type="button" onClick={() => onChange({ kind: 'SOMETHING', media_url: '', file_name: '', mime_type: '' })}>
        detach
      </button>
    </div>
  ),
}));
vi.mock('../../components/wa-shared/WaAiWriteDialog', () => ({
  default: ({ open, onUse, onClose }: { open: boolean; onUse: (text: string) => void; onClose: () => void }) =>
    open ? (
      <div>
        <button type="button" onClick={() => onUse('Written by AI')}>
          use
        </button>
        <button type="button" onClick={onClose}>
          close ai
        </button>
      </div>
    ) : null,
}));

const echo = ((key: string) => key) as Parameters<typeof waBroadcastSchema>[0];
const messages = (values: Partial<WaBroadcastValues>) => {
  const result = waBroadcastSchema(echo).safeParse({ ...waBroadcastDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const setup = (defaultValues: Partial<WaBroadcastValues> = {}) => {
  const onSubmit = vi.fn();
  render(
    <>
      <WaBroadcastForm formId="send" defaultValues={{ ...waBroadcastDefaults, ...defaultValues }} onSubmit={onSubmit} />
      <button type="submit" form="send">
        Next
      </button>
    </>,
  );
  return { onSubmit, next: () => fireEvent.click(screen.getByRole('button', { name: 'Next' })) };
};
const textBox = (name: RegExp) => screen.getByRole('textbox', { name }) as HTMLTextAreaElement;

describe('waBroadcastSchema', () => {
  it('needs a name and a message', () => {
    expect(messages({})).toEqual(['crmWa.form.nameRequired', 'crmWa.form.messageRequired']);
    expect(messages({ name: 'Walk', text: 'Hi' })).toEqual([]);
  });

  it('needs the file of a picture, and a short caption', () => {
    expect(messages({ name: 'Walk', kind: 'IMAGE' })).toEqual(['crmWa.form.fileRequired']);
    expect(messages({ name: 'Walk', kind: 'IMAGE', media_url: 'https://cdn.test/a.jpg' })).toEqual([]);
    expect(messages({ name: 'Walk', kind: 'IMAGE', media_url: 'https://cdn.test/a.jpg', text: 'x'.repeat(1025) })).toEqual(['crmWa.form.captionTooLong']);
  });

  it('refuses a message past the limit and a name past the limit', () => {
    expect(messages({ name: 'Walk', text: 'x'.repeat(4097) })).toEqual(['crmWa.form.messageTooLong']);
    expect(messages({ name: 'n'.repeat(121), text: 'Hi' })).toEqual(['crmWa.form.tooLong']);
  });
});

describe('WaBroadcastForm', () => {
  it('hands over the name and the message, trimmed', async () => {
    const { onSubmit, next } = setup();
    fireEvent.change(textBox(/^Name of this bulk send/), { target: { value: ' Diwali walk ' } });
    fireEvent.change(textBox(/^Message/), { target: { value: ' Hello ' } });
    next();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Diwali walk', kind: 'TEXT', text: 'Hello', media_url: '', file_name: '', mime_type: '' });
  });

  it('says what is missing and stays on the step', async () => {
    const { onSubmit, next } = setup();
    next();
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    expect(screen.getByText('Write a message.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('puts a placeholder where the cursor is', () => {
    setup({ text: 'Hi , join us' });
    const box = textBox(/^Message/);
    box.focus();
    box.setSelectionRange(3, 3);
    fireEvent.click(screen.getByRole('button', { name: 'Insert First name' }));
    expect(box.value).toBe('Hi {{first_name|there}}, join us');
    expect(box).toHaveFocus();
  });

  it('counts the characters against the limit of what is sent', () => {
    setup({ text: 'Hello' });
    expect(screen.getByText('5 of 4096 characters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'attach' }));
    expect(screen.getByText('5 of 1024 characters')).toBeInTheDocument();
    expect(textBox(/^Caption/)).toBeInTheDocument();
  });

  it('sends the attached file, and asks for one when its upload is missing', async () => {
    const { onSubmit, next } = setup({ name: 'Walk' });
    fireEvent.click(screen.getByRole('button', { name: 'attach nothing' }));
    next();
    expect(await screen.findByText('Add the file to send.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'attach' }));
    await waitFor(() => expect(screen.queryByText('Add the file to send.')).toBeNull());
    next();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Walk', kind: 'IMAGE', text: '', media_url: 'https://cdn.test/a.jpg', file_name: 'a.jpg', mime_type: 'image/jpeg' });
  });

  it('goes back to a text message when the file is removed', () => {
    setup({ kind: 'IMAGE', media_url: 'https://cdn.test/a.jpg' });
    expect(screen.getByTestId('media-kind')).toHaveTextContent('IMAGE');
    fireEvent.click(screen.getByRole('button', { name: 'detach' }));
    expect(screen.getByTestId('media-kind')).toHaveTextContent('TEXT');
  });

  it('takes the text AI wrote, without sending the form', async () => {
    const { onSubmit } = setup({ name: 'Walk' });
    fireEvent.click(screen.getByRole('button', { name: 'Write with AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'use' }));
    expect(textBox(/^Message/).value).toBe('Written by AI');
    expect(screen.queryByRole('button', { name: 'use' })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Write with AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'close ai' }));
    expect(screen.queryByRole('button', { name: 'use' })).toBeNull();
  });
});
