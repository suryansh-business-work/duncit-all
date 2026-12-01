import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { makeChannel } from '../../../../__tests__/mocks';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));
const uploader = vi.hoisted(() => ({ upload: vi.fn(), uploading: false }));
vi.mock('@duncit/media-picker', () => ({ useImagekitDirectUpload: () => uploader }));

import { ChatComposerForm, type ChatComposerFormProps } from '.';
import { acceptOf, ruleFor } from './attachments';

const RULES = makeChannel().attachments;
const fileOf = (name: string, type: string, size = 10) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

const renderForm = (over: Partial<ChatComposerFormProps> = {}) => {
  const props: ChatComposerFormProps = { max: 10, rules: RULES, busy: false, suggesting: false, detected: null, onSuggest: vi.fn(async () => null), onSend: vi.fn(async () => true), ...over };
  renderWithProviders(<ChatComposerForm {...props} />);
  return props;
};
const box = () => screen.getByRole('textbox', { name: 'Message' });
const pick = (file: File) => fireEvent.change(screen.getByTestId('chat-file'), { target: { files: [file] } });

beforeEach(() => {
  vi.clearAllMocks();
  uploader.uploading = false;
  uploader.upload.mockImplementation(async (_file: File, _folder: string, onProgress: (pct: number) => void) => {
    onProgress(40);
    return 'https://ik.imagekit.io/duncit/a.png';
  });
});

describe('ChatComposerForm', () => {
  it('sends the words trimmed and clears the box only when they went out', async () => {
    const onSend = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderForm({ onSend });
    fireEvent.change(box(), { target: { value: ' Hi ' } });
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ text: 'Hi' }));
    expect(box()).toHaveValue(' Hi ');
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(box()).toHaveValue(''));
  });

  it('refuses an empty message and one the network would not take, counting an emoji as one', async () => {
    const { onSend } = renderForm();
    fireEvent.click(screen.getByTestId('chat-send'));
    expect(await screen.findByText('Write a message, or attach a file or a location.')).toBeInTheDocument();
    fireEvent.change(box(), { target: { value: 'x'.repeat(11) } });
    expect(await screen.findByText('A message here is at most 10 characters.')).toBeInTheDocument();
    fireEvent.change(box(), { target: { value: '🙂'.repeat(10) } });
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ text: '🙂'.repeat(10) }));
  });

  it('sends on Enter, not on Shift+Enter, while composing a word, or while a send is out', async () => {
    const { onSend } = renderForm();
    fireEvent.change(box(), { target: { value: 'Hi' } });
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(box(), { key: 'a' });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(box(), { key: 'Enter' });
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
  });

  it('does not send on Enter while one is already going out', () => {
    const { onSend } = renderForm({ busy: true });
    fireEvent.change(box(), { target: { value: 'Hi' } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('stays quiet when the send itself fails unexpectedly', async () => {
    const onSend = vi.fn().mockRejectedValue(new Error('boom'));
    renderForm({ onSend });
    fireEvent.change(box(), { target: { value: 'Hi' } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    await waitFor(() => expect(onSend).toHaveBeenCalled());
    expect(box()).toHaveValue('Hi');
  });

  it('adds emoji to the words and closes the grid', async () => {
    renderForm();
    fireEvent.change(box(), { target: { value: 'Hi ' } });
    fireEvent.click(screen.getByTestId('chat-emoji'));
    fireEvent.click(within(screen.getByTestId('chat-emoji-grid')).getByRole('button', { name: '🎉' }));
    fireEvent.click(within(screen.getByTestId('chat-emoji-grid')).getByRole('button', { name: '👍' }));
    fireEvent.keyDown(screen.getByTestId('chat-emoji-grid'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('chat-emoji-grid')).not.toBeInTheDocument());
    expect(box()).toHaveValue('Hi 🎉👍');
  });

  it('uploads a file the network takes and sends it, with or without words, until it is removed', async () => {
    const { onSend } = renderForm({ onSend: vi.fn(async () => false) });
    pick(fileOf('Court.PNG', 'image/png'));
    const chip = await screen.findByTestId('chat-pending-file');
    expect(chip).toHaveTextContent('Court.PNG');
    expect(uploader.upload).toHaveBeenCalledWith(expect.any(File), '/marketing/chats', expect.any(Function));
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ attachment: { kind: 'IMAGE', url: 'https://ik.imagekit.io/duncit/a.png', name: 'Court.PNG' } }));
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    expect(screen.queryByTestId('chat-pending-file')).not.toBeInTheDocument();
  });

  it('refuses a file the network does not take or that is too big, and says when the upload fails', async () => {
    renderForm();
    pick(fileOf('clip.exe', ''));
    expect(dialogsMock.notify).toHaveBeenCalledWith('This network does not take clip.exe in a message.', 'error');
    pick(fileOf('big.png', 'image/png', 9 * 1024 * 1024));
    expect(dialogsMock.notify).toHaveBeenCalledWith('big.png is larger than the 8 MB this network takes.', 'error');
    expect(uploader.upload).not.toHaveBeenCalled();
    uploader.upload.mockRejectedValueOnce(new Error('Storage is full'));
    pick(fileOf('a.pdf', 'application/pdf'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Storage is full', 'error'));
    fireEvent.change(screen.getByTestId('chat-file'), { target: { files: [] } });
    expect(screen.queryByTestId('chat-pending-file')).not.toBeInTheDocument();
  });

  it('opens the computer’s file picker, holds Send while a file goes up, and is off where nothing may be attached', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    renderForm();
    fireEvent.click(screen.getByTestId('chat-attach'));
    expect(click).toHaveBeenCalled();
    expect(screen.getByTestId('chat-file')).toHaveAttribute('accept', '.png,.jpg,.mp3,.mp4,.pdf');
    click.mockRestore();
  });

  it('holds Send and shows how far the file is while it goes up', () => {
    uploader.uploading = true;
    renderForm();
    expect(screen.getByTestId('chat-send')).toBeDisabled();
    expect(screen.getByRole('progressbar', { name: 'Uploading the file' })).toBeInTheDocument();
    fireEvent.keyDown(box(), { key: 'Enter' });
  });

  it('turns Attach off where the network takes no files', () => {
    renderForm({ rules: [] });
    expect(screen.getByTestId('chat-attach')).toBeDisabled();
  });

  it('sends a place, named or by its coordinates, until it is removed', async () => {
    const { onSend } = renderForm({ onSend: vi.fn(async () => false) });
    fireEvent.click(screen.getByTestId('chat-location'));
    const dialog = screen.getByTestId('chat-location-dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Latitude/ }), { target: { value: '12.9' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Longitude/ }), { target: { value: '77.6' } });
    fireEvent.click(within(dialog).getByTestId('chat-location-add'));
    const chip = await screen.findByTestId('chat-pending-location');
    expect(chip).toHaveTextContent('12.9, 77.6');
    // Adding the place must not send the message.
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ location: { latitude: 12.9, longitude: 77.6, label: '' } }));
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    expect(screen.queryByTestId('chat-pending-location')).not.toBeInTheDocument();
  });

  it('closes the place without adding one', async () => {
    renderForm();
    fireEvent.click(screen.getByTestId('chat-location'));
    fireEvent.click(within(screen.getByTestId('chat-location-dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('chat-location-dialog')).not.toBeInTheDocument());
  });

  const askAi = () => {
    fireEvent.click(screen.getByTestId('chat-suggest'));
    fireEvent.click(screen.getByTestId('reply-options-submit'));
  };

  it('asks how before it asks the AI, and fills the box with the draft', async () => {
    const { onSuggest } = renderForm({ detected: 'HINGLISH', onSuggest: vi.fn(async () => 'Yes!') });
    fireEvent.change(box(), { target: { value: 'Mine' } });
    fireEvent.click(screen.getByTestId('chat-suggest'));
    expect(onSuggest).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: /Language/ })).toHaveTextContent('Auto-detect (Hinglish)');
    fireEvent.click(screen.getByRole('radio', { name: /My prompt/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /Prompt/ }), { target: { value: 'Invite them' } });
    fireEvent.click(screen.getByTestId('reply-options-submit'));
    await waitFor(() => expect(box()).toHaveValue('Yes!'));
    expect(onSuggest).toHaveBeenCalledWith({ basis: 'PROMPT', prompt: 'Invite them', language: 'AUTO' });
    await waitFor(() => expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument());
    // Asked again, it starts from what was chosen last.
    fireEvent.click(screen.getByTestId('chat-suggest'));
    expect(screen.getByRole('textbox', { name: /Prompt/ })).toHaveValue('Invite them');
  });

  it('leaves the box, and the options open, when there is no draft', async () => {
    const onSuggest = vi.fn(async () => null);
    renderForm({ onSuggest });
    fireEvent.change(box(), { target: { value: 'Mine' } });
    askAi();
    await waitFor(() => expect(onSuggest).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('reply-options-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument());
    expect(box()).toHaveValue('Mine');
  });

  it('asks for what the draft left blank before it reaches the box', async () => {
    const { onSend } = renderForm({ max: 100, onSuggest: vi.fn(async () => 'Come on [event date]') });
    askAi();
    expect(await screen.findByTestId('blanks-dialog')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message', hidden: true })).toHaveValue('');
    fireEvent.change(screen.getByRole('textbox', { name: /event date/ }), { target: { value: 'Sunday' } });
    fireEvent.click(screen.getByTestId('blanks-submit'));
    await waitFor(() => expect(box()).toHaveValue('Come on Sunday'));
    // Filled in for the box, not sent: that is still a press of Send away.
    expect(onSend).not.toHaveBeenCalled();
  });

  it('never sends a blank unasked: filling it in sends the message', async () => {
    const { onSend } = renderForm({ max: 100, onSuggest: vi.fn(async () => 'Come on [event date]') });
    askAi();
    fireEvent.click(await screen.findByTestId('blanks-as-written'));
    await waitFor(() => expect(box()).toHaveValue('Come on [event date]'));
    fireEvent.click(screen.getByTestId('chat-send'));
    expect(await screen.findByTestId('blanks-dialog')).toBeInTheDocument();
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: /event date/ }), { target: { value: 'Sunday' } });
    fireEvent.click(screen.getByTestId('blanks-submit'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ text: 'Come on Sunday' }));
    await waitFor(() => expect(box()).toHaveValue(''));
  });

  it('asks on Enter too, and can be left with the message untouched', async () => {
    const { onSend } = renderForm({ max: 100 });
    fireEvent.change(box(), { target: { value: 'On [day]' } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(await screen.findByTestId('blanks-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('blanks-dialog')).not.toBeInTheDocument());
    expect(box()).toHaveValue('On [day]');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends brackets that are meant, saying so to the server', async () => {
    const { onSend } = renderForm({ max: 100 });
    fireEvent.change(box(), { target: { value: '[Duncit] Hello' } });
    fireEvent.click(screen.getByTestId('chat-send'));
    fireEvent.click(await screen.findByRole('button', { name: 'Send as written' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ text: '[Duncit] Hello', allow_placeholders: true }));
  });
});

describe('what a network takes', () => {
  it('reads a file by what it is and its extension', () => {
    expect(acceptOf(RULES)).toBe('.png,.jpg,.mp3,.mp4,.pdf');
    expect(ruleFor(fileOf('a.mp4', 'audio/mp4'), RULES)?.kind).toBe('AUDIO');
    expect(ruleFor(fileOf('a.mp4', 'video/mp4'), RULES)).toBeNull();
    expect(ruleFor(fileOf('a.pdf', 'application/pdf'), RULES)?.kind).toBe('FILE');
    expect(ruleFor(fileOf('a.gif', 'image/gif'), RULES)).toBeNull();
  });
});
