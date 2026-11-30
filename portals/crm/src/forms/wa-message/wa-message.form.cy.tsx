import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import { WA_AI_WRITE_MESSAGE } from '../../components/wa-shared/waOps.gql';
import { WaMessageForm, waMessageDefaults, waMessageSchema } from '.';

const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  useImagekitDirectUpload: () => ({ upload, uploading: false }),
}));

const schema = waMessageSchema(((key: string) => key) as Parameters<typeof waMessageSchema>[0]);
const messages = (values: object) => {
  const result = schema.safeParse({ ...waMessageDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

type Props = Parameters<typeof WaMessageForm>[0];
const setup = (props: Partial<Props> = {}, mocks: MockedResponse[] = []) => {
  const onSubmit = vi.fn<Props['onSubmit']>().mockResolvedValue(true);
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <WaMessageForm onSubmit={onSubmit} {...props} />
    </MockedProvider>,
  );
  return {
    onSubmit,
    text: () => screen.getByTestId<HTMLTextAreaElement>('wa-message-text'),
    send: () => fireEvent.click(screen.getByTestId('wa-message-send')),
    attach: (file: File) => fireEvent.change(screen.getByTestId('wa-media-input'), { target: { files: [file] } }),
  };
};
const photo = () => new File(['x'], 'poster.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  upload.mockReset();
  upload.mockResolvedValue('https://ik.example.test/poster.jpg');
});

describe('waMessageSchema', () => {
  it('needs text for a text message and a file for any other kind', () => {
    expect(messages({ text: '  ' })).toEqual(['crmWa.form.messageRequired']);
    expect(messages({ kind: 'IMAGE' })).toEqual(['crmWa.form.fileRequired']);
    expect(messages({ kind: 'IMAGE', media_url: 'https://ik.example.test/a.jpg' })).toEqual([]);
  });

  it('stops text and captions at WhatsApp’s own lengths', () => {
    expect(messages({ text: 'a'.repeat(WA_FORM_LIMITS.text) })).toEqual([]);
    expect(messages({ text: 'a'.repeat(WA_FORM_LIMITS.text + 1) })).toEqual(['crmWa.form.messageTooLong']);
    const file = { kind: 'VIDEO', media_url: 'https://ik.example.test/a.mp4' };
    expect(messages({ ...file, text: 'a'.repeat(WA_FORM_LIMITS.caption) })).toEqual([]);
    expect(messages({ ...file, text: 'a'.repeat(WA_FORM_LIMITS.caption + 1) })).toEqual(['crmWa.form.captionTooLong']);
  });
});

describe('WaMessageForm', () => {
  it('sends the trimmed text and empties once it went out', async () => {
    const { onSubmit, text, send } = setup();
    fireEvent.change(text(), { target: { value: '  Hi Asha ' } });
    send();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...waMessageDefaults, text: 'Hi Asha' });
    await waitFor(() => expect(text().value).toBe(''));
  });

  it('keeps the text when the message did not go out, and shows why', async () => {
    const { onSubmit, text, send } = setup({ error: 'Today’s sending limit is reached.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Today’s sending limit is reached.');
    onSubmit.mockResolvedValue(false);
    fireEvent.change(text(), { target: { value: 'Hi' } });
    send();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(text().value).toBe('Hi');
  });

  it('refuses an empty message', async () => {
    const { onSubmit, send } = setup();
    send();
    expect(await screen.findByText('Write a message.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('turns the text into the caption of an attached photo, and back when it is removed', async () => {
    const { onSubmit, text, send, attach } = setup();
    attach(photo());
    expect(await screen.findByRole('img', { name: 'Preview of poster.jpg' })).toHaveAttribute('src', 'https://ik.example.test/poster.jpg');
    expect(screen.getByLabelText('Caption')).toBe(text());
    expect(screen.getByText(`0 of ${WA_FORM_LIMITS.caption}`)).toBeInTheDocument();

    fireEvent.change(text(), { target: { value: 'Sunday' } });
    send();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      kind: 'IMAGE',
      text: 'Sunday',
      media_url: 'https://ik.example.test/poster.jpg',
      file_name: 'poster.jpg',
      mime_type: 'image/jpeg',
    });

    attach(photo());
    fireEvent.click(await screen.findByRole('button', { name: 'Remove file' }));
    expect(screen.getByLabelText('Message')).toBe(text());
    expect(screen.queryByRole('img', { name: 'Preview of poster.jpg' })).toBeNull();
  });

  it('turns every control off for a person who cannot be written to', () => {
    const { text } = setup({ disabled: true, leadId: 'l1' });
    expect(text()).toBeDisabled();
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
    expect(screen.getByTestId('wa-media-pick')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Write with AI' })).toBeDisabled();
  });

  it('offers AI only for a lead', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Write with AI' })).toBeNull();
  });

  it('puts the AI draft into the box without sending anything', async () => {
    const { onSubmit, text } = setup({ leadId: 'l1' }, [
      {
        request: { query: WA_AI_WRITE_MESSAGE, variables: { input: { goal: 'Invite to football', tone: 'friendly', language: 'English', lead_id: 'l1' } } },
        result: { data: { waAiWriteMessage: { __typename: 'WaAiMessage', text: 'Hi Asha, football on Sunday?' } } },
      },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Write with AI' }));
    fireEvent.change(await screen.findByTestId('wa-ai-goal'), { target: { value: 'Invite to football' } });
    fireEvent.click(screen.getByTestId('wa-ai-submit'));
    expect(await screen.findByTestId('wa-ai-result')).toHaveValue('Hi Asha, football on Sunday?');
    fireEvent.click(screen.getByRole('button', { name: 'Use this message' }));
    await waitFor(() => expect(text().value).toBe('Hi Asha, football on Sunday?'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('starts from a suggested reply', () => {
    expect(setup({ initialText: 'Sure, see you Sunday' }).text().value).toBe('Sure, see you Sunday');
  });
});
