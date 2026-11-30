import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import DuncitUserBox from '@/components/wa-shared/DuncitUserBox';
import WaAiWriteDialog from '@/components/wa-shared/WaAiWriteDialog';
import WaChipsField, { cleanChips } from '@/components/wa-shared/WaChipsField';
import WaMediaField, { type WaMediaValue } from '@/components/wa-shared/WaMediaField';
import { WA_AI_WRITE_MESSAGE } from '@/components/wa-shared/waOps.gql';

const { upload, state } = vi.hoisted(() => ({ upload: vi.fn(), state: { uploading: false } }));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  useImagekitDirectUpload: () => ({ upload, uploading: state.uploading }),
}));

const NONE: WaMediaValue = { kind: 'TEXT', media_url: '', file_name: '', mime_type: '' };

const renderMedia = (value: WaMediaValue = NONE, props: { error?: string; disabled?: boolean } = {}) => {
  const onChange = vi.fn();
  const { container } = render(
    <MockedProvider>
      <WaMediaField value={value} onChange={onChange} {...props} />
    </MockedProvider>,
  );
  const pick = (file: File) => fireEvent.change(screen.getByTestId('wa-media-input'), { target: { files: [file] } });
  return { onChange, pick, container };
};
const fileOf = (name: string, type: string, bytes = 10) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

beforeEach(() => {
  upload.mockReset();
  upload.mockResolvedValue('https://ik.example.test/file');
  state.uploading = false;
});

describe('WaMediaField', () => {
  it.each([
    ['photo.png', 'image/png', 'IMAGE'],
    ['clip.mp4', 'video/mp4', 'VIDEO'],
    ['voice.ogg', 'audio/ogg', 'AUDIO'],
    ['plan.pdf', 'application/pdf', 'DOCUMENT'],
  ])('uploads %s and hands over a %s message', async (name, type, kind) => {
    const { onChange, pick } = renderMedia();
    pick(fileOf(name, type));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ kind, media_url: 'https://ik.example.test/file', file_name: name, mime_type: type }),
    );
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ name }), 'crm/whatsapp', expect.any(Function));
  });

  it('refuses a kind WhatsApp does not take, before uploading it', async () => {
    const { onChange, pick } = renderMedia();
    pick(fileOf('app.exe', 'application/x-msdownload'));
    expect(await screen.findByText('WhatsApp does not take this kind of file.')).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('takes an image of exactly 5 MB and refuses a larger one', async () => {
    const limit = 5 * 1024 * 1024;
    const { onChange, pick } = renderMedia();
    pick(fileOf('big.jpg', 'image/jpeg', limit + 1));
    expect(await screen.findByText(/too large for WhatsApp/)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();

    pick(fileOf('ok.jpg', 'image/jpeg', limit));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/too large for WhatsApp/)).toBeNull();
  });

  it('says why an upload failed', async () => {
    upload.mockRejectedValue(new Error('Upload is not available right now'));
    const { onChange, pick } = renderMedia();
    pick(fileOf('photo.png', 'image/png'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Upload is not available right now');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does nothing when the file dialog is closed without a choice', () => {
    renderMedia();
    fireEvent.change(screen.getByTestId('wa-media-input'), { target: { files: [] } });
    expect(upload).not.toHaveBeenCalled();
  });

  it('opens the file dialog from its button', () => {
    renderMedia();
    const open = vi.spyOn(screen.getByTestId<HTMLInputElement>('wa-media-input'), 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByTestId('wa-media-pick'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('removes the attached file, back to a text message', () => {
    const { onChange } = renderMedia({ kind: 'DOCUMENT', media_url: 'https://ik.example.test/plan.pdf', file_name: 'plan.pdf', mime_type: 'application/pdf' });
    expect(screen.getByText('Document: plan.pdf')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace file' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
    expect(onChange).toHaveBeenCalledWith(NONE);
  });

  it.each([
    ['VIDEO', 'video'],
    ['AUDIO', 'audio'],
  ] as const)('previews a %s', (kind, tag) => {
    const { container } = renderMedia({ kind, media_url: 'https://ik.example.test/m', file_name: 'm', mime_type: '' });
    expect(container.querySelector(tag)).toHaveAttribute('src', 'https://ik.example.test/m');
  });

  it('shows how far an upload is, and cannot start another', () => {
    state.uploading = true;
    renderMedia();
    expect(screen.getByRole('progressbar', { name: 'Uploading 0%' })).toBeInTheDocument();
    expect(screen.getByTestId('wa-media-pick')).toBeDisabled();
  });

  it('shows the form’s own error, and is off when the form is', () => {
    renderMedia(NONE, { error: 'Add the file to send.', disabled: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Add the file to send.');
    expect(screen.getByTestId('wa-media-pick')).toBeDisabled();
  });
});

describe('WaAiWriteDialog', () => {
  const answer = (text: string, lead_id: string | null): MockedResponse => ({
    request: { query: WA_AI_WRITE_MESSAGE, variables: { input: { goal: 'Invite', tone: null, language: 'English', lead_id } } },
    result: { data: { waAiWriteMessage: { __typename: 'WaAiMessage', text } } },
  });

  function Host({ onUse, leadId }: Readonly<{ onUse: (text: string) => void; leadId?: string }>) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          reopen
        </button>
        <WaAiWriteDialog open={open} leadId={leadId} onClose={() => setOpen(false)} onUse={onUse} />
      </>
    );
  }
  const renderDialog = (mocks: MockedResponse[], leadId?: string) => {
    const onUse = vi.fn();
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        <Host onUse={onUse} leadId={leadId} />
      </MockedProvider>,
    );
    return onUse;
  };
  const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const ask = (goal = 'Invite') => {
    fireEvent.change(screen.getByTestId('wa-ai-goal'), { target: { value: goal } });
    fireEvent.click(screen.getByTestId('wa-ai-submit'));
  };
  const askPlainly = () => {
    fill('Tone', '');
    ask();
  };

  it('writes for nobody in particular without a lead, and hands over the edited text', async () => {
    const onUse = renderDialog([answer('Hi {{name}}', null)]);
    expect(screen.getByRole('button', { name: 'Use this message' })).toBeDisabled();
    askPlainly();
    const result = await screen.findByTestId('wa-ai-result');
    expect(result).toHaveValue('Hi {{name}}');
    fireEvent.change(result, { target: { value: ' Hi {{name|there}} ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this message' }));
    expect(onUse).toHaveBeenCalledWith('Hi {{name|there}}');
  });

  it('writes personally for a lead', async () => {
    renderDialog([answer('Hi Ravi', 'l1')], 'l1');
    askPlainly();
    expect(await screen.findByTestId('wa-ai-result')).toHaveValue('Hi Ravi');
  });

  it('leaves the language to AI when it is emptied', async () => {
    const asked = vi.fn((_variables: Record<string, unknown>) => true);
    renderDialog([
      { request: { query: WA_AI_WRITE_MESSAGE, variables: asked }, result: { data: { waAiWriteMessage: { __typename: 'WaAiMessage', text: 'Namaste' } } } },
    ]);
    fill('Language', '');
    ask();
    expect(await screen.findByTestId('wa-ai-result')).toHaveValue('Namaste');
    expect(asked).toHaveBeenCalledWith({ input: { goal: 'Invite', tone: 'friendly', language: null, lead_id: null } });
  });

  it('offers no draft to use when AI answers with nothing', async () => {
    const answered = vi.fn(() => ({ data: null }));
    renderDialog([{ request: { query: WA_AI_WRITE_MESSAGE, variables: () => true }, result: answered }]);
    ask();
    await waitFor(() => expect(answered).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('wa-ai-submit')).toBeEnabled());
    expect(screen.queryByTestId('wa-ai-result')).toBeNull();
    expect(screen.getByRole('button', { name: 'Write' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this message' })).toBeDisabled();
  });

  it.each(['Tone', 'Language'])('says which of its fields is too long and does not ask: %s', async (label) => {
    const asked = vi.fn((_variables: Record<string, unknown>) => true);
    renderDialog([{ request: { query: WA_AI_WRITE_MESSAGE, variables: asked }, result: { data: null } }]);
    fill(label, 'a'.repeat(WA_FORM_LIMITS.field + 1));
    ask();
    await waitFor(() => expect(screen.getByLabelText(label)).toBeInvalid());
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription('This is too long.');
    expect(asked).not.toHaveBeenCalled();
  });

  it('says why AI could not write, and starts clean when opened again', async () => {
    renderDialog([{ request: { query: WA_AI_WRITE_MESSAGE, variables: () => true }, error: new Error('AI is switched off') }]);
    ask();
    expect(await screen.findByText('AI is switched off')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'reopen' }));
    await screen.findByRole('dialog', { name: 'Write with AI' });
    expect(screen.queryByText('AI is switched off')).toBeNull();
  });
});

describe('DuncitUserBox', () => {
  it('says when no account has the number', () => {
    render(<DuncitUserBox user={null} />);
    expect(screen.getByTestId('duncit-user-none')).toHaveTextContent('No Duncit account has this number.');
  });

  it('names the account and how to reach it', () => {
    render(<DuncitUserBox user={{ user_id: 'u1', full_name: 'Ravi Kumar', email: 'ravi@example.test', phone: '+919000000001' }} />);
    const box = screen.getByTestId('duncit-user-box');
    expect(box).toHaveTextContent('Ravi Kumar uses Duncit');
    expect(box).toHaveTextContent('ravi@example.test · +919000000001');
    expect(box).toHaveTextContent('RK');
  });

  it('copes with an account that holds nothing', () => {
    render(<DuncitUserBox user={{ user_id: 'u1' }} />);
    expect(screen.getByTestId('duncit-user-box')).toHaveTextContent('Duncit user uses Duncit');
    expect(screen.getByText('No email or phone on the account')).toBeInTheDocument();
  });
});

describe('WaChipsField', () => {
  it('keeps one of each text whatever its letter case, trimmed', () => {
    expect(cleanChips([' Lucknow', 'lucknow ', '', '  ', 'Kanpur'])).toEqual(['Lucknow', 'Kanpur']);
  });

  it('adds what is typed, offers the options and shows its error', async () => {
    const onChange = vi.fn();
    render(<WaChipsField label="Tags" value={['Lucknow']} onChange={onChange} options={['Football']} error="Too many" testId="tags" />);
    expect(screen.getByText('Lucknow')).toBeInTheDocument();
    expect(screen.getByText('Too many')).toBeInTheDocument();
    const box = screen.getByRole('combobox', { name: 'Tags' });
    fireEvent.change(box, { target: { value: 'foot' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Football' }));
    expect(onChange).toHaveBeenCalledWith(['Lucknow', 'Football']);
  });
});
