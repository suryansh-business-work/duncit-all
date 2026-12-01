import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer } from 'expo-video';

import { uniqueMessages } from '@/features/wa/useWaChat';
import * as ops from '@/graphql/waOps';
import { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { renderWithTheme, waAccount } from '@/test-utils';
import { WaChat } from '../wa/chat/WaChat';
import { extensionOf, kindOfMime } from '../wa/chat/WaBubbleMedia';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));

/** One person's WhatsApp: reading, refreshing, sending text or a file, and Write with AI. */

const request = gqlRequest as jest.Mock;
const upload = uploadFile as jest.Mock;
const pickImage = ImagePicker.launchImageLibraryAsync as jest.Mock;
const pickFile = DocumentPicker.getDocumentAsync as jest.Mock;
const player = { play: jest.fn(), pause: jest.fn() };
let playing: boolean;
const message = (o: Record<string, unknown> = {}) => ({
  id: 'm1',
  account_phone: null as string | null,
  direction: 'IN',
  group_name: null,
  kind: 'TEXT',
  text: 'Hello there',
  media_url: null,
  file_name: null,
  mime_type: null,
  has_media: false,
  status: 'RECEIVED',
  error: null,
  sent_by_name: null,
  broadcast_id: null,
  sent_at: '2026-11-30T10:00:00.000Z',
  ...o,
});
let items: ReturnType<typeof message>[];
let total: number;
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };
const chat = (props: Partial<Parameters<typeof WaChat>[0]> = {}) =>
  renderWithTheme(<WaChat phone="919000000001" name="Ravi" leadId="lead-1" {...props} />);

beforeEach(() => {
  jest.clearAllMocks();
  playing = false;
  (useAudioPlayer as jest.Mock).mockReturnValue(player);
  (useAudioPlayerStatus as jest.Mock).mockImplementation(() => ({ playing }));
  items = [message()];
  total = 1;
  answers = new Map<unknown, Handler>([
    [CrmAppWhatsappAccountsDocument, () => ({ waAccounts: [waAccount()] })],
    [ops.CrmAppWaMessagesDocument, () => ({ waMessages: { total, items } })],
    [
      ops.CrmAppWaSendMessageDocument,
      () => ({ waSendMessage: { id: 'm9', status: 'SENT', error: null } }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('WaChat — while no number is connected', () => {
  it('says what to do, step by step, and opens the screen that connects one', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount({ status: 'DISCONNECTED' })],
    }));
    chat();
    expect(await screen.findByText('WhatsApp is not connected', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText(/^1\. Open Tools/)).toBeOnTheScreen();
    expect(screen.getByText(/^4\. When it shows Connected/)).toBeOnTheScreen();
    await press('wa-connect-open');
    expect(mockNavigate).toHaveBeenCalledWith('WhatsAppGenerator');
  });

  it('says nothing while one is connected', async () => {
    chat();
    expect(await screen.findByText('Hello there', {}, SLOW)).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-connect-help')).toBeNull();
  });
});

describe('WaChat — reading', () => {
  it('shows both sides with the sent ticks, who sent, bulk sends and failures', async () => {
    items = [
      message({
        id: 'm3',
        direction: 'OUT',
        text: 'Failed one',
        status: 'FAILED',
        error: 'Number is not on WhatsApp',
      }),
      message({
        id: 'm2',
        direction: 'OUT',
        text: 'Join us Sunday',
        status: 'READ',
        sent_by_name: 'Asha',
        broadcast_id: 'b1',
      }),
      message(),
    ];
    chat();
    expect(await screen.findByText('Hello there', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByLabelText('Ravi wrote')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('You wrote')).toHaveLength(2);
    expect(screen.getByText('Read')).toBeOnTheScreen();
    expect(screen.getByText('Sent by Asha')).toBeOnTheScreen();
    expect(screen.getByText('Bulk send')).toBeOnTheScreen();
    expect(screen.getByText('Number is not on WhatsApp')).toBeOnTheScreen();
    expect(callsTo(ops.CrmAppWaMessagesDocument)[0]?.[1]).toEqual({
      phone: '919000000001',
      scope: 'DIRECT',
      page: 1,
      page_size: 25,
    });
  });

  it('says which account each message is on, once several are linked', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [
        waAccount(),
        waAccount({ id: 'acc2', status: 'DISCONNECTED', phone: '919800000002', name: null }),
      ],
    }));
    items = [
      message({ id: 'm4', text: 'Old one' }),
      message({ id: 'm3', text: 'From a logged out number', account_phone: '919800000009' }),
      message({ id: 'm2', text: 'Second', account_phone: '919800000002' }),
      message({ text: 'First', account_phone: '919812345678' }),
    ];
    chat();
    expect(await screen.findByText('First', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText('Account: Duncit Sales (+919812345678)')).toBeOnTheScreen();
    expect(screen.getByText('Account: +919800000002')).toBeOnTheScreen();
    expect(screen.getByText('Account: +919800000009')).toBeOnTheScreen();
    expect(screen.getAllByText(/^Account: /)).toHaveLength(3);
    // One of the two is connected: there is nothing to choose from.
    expect(screen.queryByTestId('wa-chat-from')).toBeNull();
  });

  it('says nothing about accounts while there is one', async () => {
    items = [message({ account_phone: '919812345678' })];
    chat();
    expect(await screen.findByText('Hello there', {}, SLOW)).toBeOnTheScreen();
    expect(screen.queryByText(/^Account: /)).toBeNull();
    expect(callsTo(CrmAppWhatsappAccountsDocument)[0]?.[1]).toEqual({ refresh: false });
  });

  it('shows a sent message with a status this build does not know as unknown', async () => {
    items = [message({ direction: 'OUT', text: 'On its way', status: 'QUEUED' })];
    chat();
    expect(await screen.findByText('On its way', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText('Unknown')).toBeOnTheScreen();
  });

  it('switches to what they wrote in groups, where there is no composer', async () => {
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    items = [message({ id: 'g1', group_name: 'Runners', text: 'In a group' })];
    fireEvent.press(screen.getByTestId('wa-chat-scope-GROUPS'));
    expect(await screen.findByText('Runners', {}, SLOW)).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-message-form')).toBeNull();
    expect(screen.getByText(/You answer them in Direct/)).toBeOnTheScreen();
  });

  it('loads older messages, each once', async () => {
    total = 2;
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    items = [message(), message({ id: 'm0', text: 'An older one' })];
    await press('wa-chat-older');
    expect(await screen.findByText('An older one')).toBeOnTheScreen();
    expect(screen.getAllByText('Hello there')).toHaveLength(1);
    expect(callsTo(ops.CrmAppWaMessagesDocument).at(-1)?.[1]).toMatchObject({ page: 2 });
  });

  it('reads WhatsApp again, and says how many messages were new or why it could not', async () => {
    let count = 2;
    answers.set(ops.CrmAppWaSyncMessagesDocument, () => ({ waSyncMessages: count }));
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-chat-sync');
    expect(await screen.findByText('2 new messages')).toBeOnTheScreen();
    count = 0;
    await press('wa-chat-sync');
    expect(await screen.findByText('No new messages')).toBeOnTheScreen();
    answers.set(ops.CrmAppWaSyncMessagesDocument, () => {
      throw new Error('Not connected');
    });
    await press('wa-chat-sync');
    expect(await screen.findByTestId('wa-chat-error')).toHaveTextContent('Not connected');
  });

  it('says when there are no messages, and retries a failed read', async () => {
    items = [];
    total = 0;
    const { unmount } = chat();
    expect(
      await screen.findByText('No messages yet. Write the first one below.', {}, SLOW),
    ).toBeOnTheScreen();
    unmount();
    answers.set(ops.CrmAppWaMessagesDocument, () => {
      throw new Error('offline');
    });
    chat();
    expect(await screen.findByText('offline', {}, SLOW)).toBeOnTheScreen();
  });
});

describe('WaChat — files', () => {
  it('shows a sent picture and opens the file', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    items = [
      message({
        direction: 'OUT',
        kind: 'IMAGE',
        text: '',
        media_url: 'https://cdn.duncit.com/p.jpg',
        file_name: 'p.jpg',
        status: 'SENT',
      }),
    ];
    chat();
    expect(await screen.findByTestId('wa-image', {}, SLOW)).toHaveProp(
      'accessibilityLabel',
      'Image sent to Ravi',
    );
    await press('wa-media-open-m1');
    expect(openURL).toHaveBeenCalledWith('https://cdn.duncit.com/p.jpg');
  });

  it('plays a sent video, and names a sent file without a name by its kind', async () => {
    items = [
      message({
        direction: 'OUT',
        kind: 'VIDEO',
        text: '',
        media_url: 'https://cdn.duncit.com/v.mp4',
        status: 'SENT',
      }),
      message({
        id: 'm2',
        direction: 'OUT',
        kind: 'DOCUMENT',
        text: '',
        media_url: 'https://cdn.duncit.com/f',
        status: 'SENT',
      }),
    ];
    chat();
    // Called what it is, never an image.
    expect(await screen.findByTestId('video-view', {}, SLOW)).toHaveProp(
      'accessibilityLabel',
      'Video',
    );
    expect(useVideoPlayer).toHaveBeenCalledWith('https://cdn.duncit.com/v.mp4');
    expect(screen.getByTestId('wa-document')).toHaveTextContent(/Document$/);
  });

  it('pauses a voice note that is playing', async () => {
    playing = true;
    items = [
      message({
        direction: 'OUT',
        kind: 'AUDIO',
        text: '',
        media_url: 'https://cdn.duncit.com/n.ogg',
        status: 'SENT',
      }),
    ];
    chat();
    fireEvent.press(await screen.findByLabelText('Pause audio', {}, SLOW));
    expect(useAudioPlayer).toHaveBeenCalledWith({ uri: 'https://cdn.duncit.com/n.ogg' });
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.play).not.toHaveBeenCalled();
  });

  it('opens a received file when the gateway still holds it, and says when it does not', async () => {
    let media: { mime_type: string; base64: string } | null = {
      mime_type: 'audio/ogg',
      base64: 'AAAA',
    };
    answers.set(ops.CrmAppWaMessageMediaDocument, () => ({ waMessageMedia: media }));
    items = [
      message({ kind: 'AUDIO', text: '', has_media: true, file_name: 'note.ogg' }),
      message({ id: 'm2', kind: 'DOCUMENT', text: '', has_media: true }),
      message({ id: 'm3', kind: 'IMAGE', text: '', has_media: true }),
      message({ id: 'm4', kind: 'VIDEO', text: '', has_media: true }),
    ];
    total = 4;
    chat();
    await screen.findByTestId('wa-media-open-m1', {}, SLOW);
    await press('wa-media-open-m1');
    expect(await screen.findByLabelText('Play audio')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-audio'));
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(player.pause).not.toHaveBeenCalled();
    await press('wa-media-download-m1');
    expect(FileSystem.writeAsStringAsync).toHaveBeenLastCalledWith(
      'file:///cache/note.ogg',
      'AAAA',
      { encoding: 'base64' },
    );
    expect(Sharing.shareAsync).toHaveBeenLastCalledWith(
      'file:///cache/note.ogg',
      expect.objectContaining({ mimeType: 'audio/ogg' }),
    );
    // A document has no name of its own here: its type gives the file one it opens by.
    media = { mime_type: 'application/pdf', base64: 'JVBERg==' };
    await press('wa-media-open-m2');
    await press('wa-media-download-m2');
    expect(FileSystem.writeAsStringAsync).toHaveBeenLastCalledWith(
      'file:///cache/whatsapp-m2.pdf',
      'JVBERg==',
      { encoding: 'base64' },
    );
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await press('wa-media-download-m2');
    expect(await screen.findByText('This phone cannot share files.')).toBeOnTheScreen();
    media = null;
    await press('wa-media-open-m3');
    expect(await screen.findByText('WhatsApp no longer holds this file.')).toBeOnTheScreen();
    answers.set(ops.CrmAppWaMessageMediaDocument, () => {
      throw new Error('Gateway timeout');
    });
    await press('wa-media-open-m4');
    expect(await screen.findByText('Gateway timeout')).toBeOnTheScreen();
  });

  it('shows a received photo as whose it is', async () => {
    answers.set(ops.CrmAppWaMessageMediaDocument, () => ({
      waMessageMedia: { mime_type: 'image/jpeg', base64: 'AAAA' },
    }));
    items = [message({ kind: 'IMAGE', text: '', has_media: true })];
    chat();
    await screen.findByTestId('wa-media-open-m1', {}, SLOW);
    await press('wa-media-open-m1');
    expect(await screen.findByTestId('wa-image')).toHaveProp(
      'accessibilityLabel',
      'Image from Ravi',
    );
  });

  it('names the kind of a received file by its type', () => {
    expect(kindOfMime('image/webp')).toBe('IMAGE');
    expect(kindOfMime('video/mp4')).toBe('VIDEO');
    expect(kindOfMime('audio/ogg; codecs=opus')).toBe('AUDIO');
    expect(kindOfMime('application/pdf')).toBe('DOCUMENT');
    expect(extensionOf('audio/ogg; codecs=opus')).toBe('.ogg');
    expect(extensionOf('application/vnd.ms-excel')).toBe('');
    expect(extensionOf('')).toBe('');
    expect(uniqueMessages([message(), message()] as never)).toHaveLength(1);
  });
});

describe('WaChat — sending', () => {
  it('refuses an empty message, then sends one and clears the box', async () => {
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-send');
    expect(await screen.findByTestId('wa-message-error')).toHaveTextContent('Write a message.');
    expect(callsTo(ops.CrmAppWaSendMessageDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('wa-message-text'), ' See you Sunday ');
    expect(screen.getByText('16 of 4096')).toBeOnTheScreen();
    await press('wa-message-send');
    expect(callsTo(ops.CrmAppWaSendMessageDocument)[0]?.[1]).toEqual({
      input: {
        phone: '919000000001',
        kind: 'TEXT',
        text: 'See you Sunday',
        media_url: null,
        file_name: null,
        mime_type: null,
      },
    });
    expect(await screen.findByText('Message sent')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('wa-message-text')).toHaveProp('value', ''));
  });

  it('goes out from the account chosen, or the one that already talks with the person', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount(), waAccount({ id: 'acc2', phone: null, name: null })],
    }));
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    expect(await screen.findByTestId('wa-chat-from')).toHaveProp(
      'aria-label',
      'Send from: The account that already talks with this person',
    );
    await press('wa-chat-from');
    expect(screen.getByTestId('wa-chat-from-acc2')).toHaveProp('aria-label', 'WhatsApp account');
    await press('wa-chat-from-acc2');
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'Hi');
    await press('wa-message-send');
    expect(await screen.findByText('Message sent')).toBeOnTheScreen();
    await press('wa-chat-from');
    await press('wa-chat-from-');
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'Hi again');
    await press('wa-message-send');
    const inputs = callsTo(ops.CrmAppWaSendMessageDocument).map(([, vars]) => vars.input);
    expect(inputs[0]).toMatchObject({ account_id: 'acc2', text: 'Hi' });
    expect(inputs[1]).toMatchObject({ text: 'Hi again' });
    expect(inputs[1]).not.toHaveProperty('account_id');
    // Groups are answered nowhere, so there is no account to choose either.
    fireEvent.press(screen.getByTestId('wa-chat-scope-GROUPS'));
    expect(screen.queryByTestId('wa-chat-from')).toBeNull();
  });

  it('keeps a message the gateway refused in the box, with the reason', async () => {
    answers.set(ops.CrmAppWaSendMessageDocument, () => ({
      waSendMessage: { id: 'm9', status: 'FAILED', error: null },
    }));
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'Try me');
    await press('wa-message-send');
    expect(await screen.findByTestId('wa-message-error')).toHaveTextContent(
      'The message was not sent.',
    );
    expect(screen.getByTestId('wa-message-text')).toHaveProp('value', 'Try me');
    answers.set(ops.CrmAppWaSendMessageDocument, () => {
      throw new Error('Today’s limit is reached');
    });
    await press('wa-message-send');
    expect(await screen.findByText('Today’s limit is reached')).toBeOnTheScreen();
  });

  it('attaches a photo, sends it with a caption, and can take it out', async () => {
    pickImage.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: 'file:///a/b/photo.jpg',
          fileName: null,
          mimeType: 'image/jpeg',
          fileSize: 1000,
        },
      ],
    });
    upload.mockResolvedValue('https://cdn.duncit.com/photo.jpg');
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    expect(upload).toHaveBeenCalledWith(
      { uri: 'file:///a/b/photo.jpg', name: 'photo.jpg', type: 'image/jpeg' },
      'crm/whatsapp',
      { onProgress: expect.any(Function) },
    );
    expect(await screen.findByText('Image: photo.jpg')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'Last Sunday');
    expect(screen.getByText('11 of 1024')).toBeOnTheScreen();
    await press('wa-message-send');
    expect(callsTo(ops.CrmAppWaSendMessageDocument)[0]?.[1].input).toMatchObject({
      kind: 'IMAGE',
      text: 'Last Sunday',
      media_url: 'https://cdn.duncit.com/photo.jpg',
      file_name: 'photo.jpg',
      mime_type: 'image/jpeg',
    });
    await waitFor(() => expect(screen.queryByTestId('wa-media-attached')).toBeNull());

    pickFile.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///x.pdf', name: 'menu.pdf', mimeType: 'application/pdf', size: 2000 }],
    });
    upload.mockResolvedValue('https://cdn.duncit.com/menu.pdf');
    await press('wa-message-attach');
    await press('wa-media-sheet-file');
    expect(await screen.findByText('Document: menu.pdf')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-document')).toBeOnTheScreen();
    await press('wa-media-remove');
    expect(screen.queryByTestId('wa-media-attached')).toBeNull();
  });

  it('shows how far an upload is', async () => {
    pickImage.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///p.jpg', fileName: 'p.jpg', mimeType: 'image/jpeg' }],
    });
    let report: (percent: number) => void = () => undefined;
    let done: (url: string) => void = () => undefined;
    upload.mockImplementation((_file, _folder, { onProgress }) => {
      report = onProgress;
      return new Promise((resolve) => (done = resolve));
    });
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    act(() => report(65));
    expect(screen.getByText('Uploading 65%')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-message-attach')).toHaveProp('aria-label', 'Uploading 65%');
    await act(async () => done('https://cdn.duncit.com/p.jpg'));
    expect(screen.queryByTestId('wa-message-progress')).toBeNull();
  });

  it('sends a photo without a caption', async () => {
    pickImage.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///p.jpg', fileName: 'p.jpg', mimeType: 'image/jpeg' }],
    });
    upload.mockResolvedValue('https://cdn.duncit.com/p.jpg');
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-attach');
    // The library did not say how large it is.
    await press('wa-media-sheet-photo');
    expect(await screen.findByText('Image: p.jpg')).toBeOnTheScreen();
    await press('wa-message-send');
    expect(callsTo(ops.CrmAppWaSendMessageDocument)[0]?.[1].input).toMatchObject({
      kind: 'IMAGE',
      text: null,
      media_url: 'https://cdn.duncit.com/p.jpg',
    });
  });

  it('refuses a file the phone knows nothing about', async () => {
    pickFile.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///notes', name: 'notes' }],
    });
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-attach');
    await press('wa-media-sheet-file');
    expect(await screen.findByTestId('wa-message-error')).toHaveTextContent(
      'WhatsApp does not take this kind of file.',
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('refuses a file WhatsApp would not take, before it is uploaded', async () => {
    const pick = (mimeType: string | undefined, fileSize: number) =>
      pickImage.mockResolvedValue({
        canceled: false,
        assets: [{ uri: 'file:///a.gif', fileName: 'a.gif', mimeType, fileSize }],
      });
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    pick(undefined, 10);
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    expect(await screen.findByTestId('wa-message-error')).toHaveTextContent(
      'WhatsApp does not take this kind of file.',
    );
    pick('image/png', 6 * 1024 * 1024);
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    expect(await screen.findByText(/too large for WhatsApp/)).toBeOnTheScreen();
    expect(upload).not.toHaveBeenCalled();
    pick('image/png', 10);
    upload.mockRejectedValue(new Error('Upload failed (HTTP 500)'));
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    expect(await screen.findByText('Upload failed (HTTP 500)')).toBeOnTheScreen();
    // Backing out of the picker changes nothing.
    pickImage.mockResolvedValue({ canceled: true, assets: null });
    pickFile.mockResolvedValue({ canceled: true, assets: null });
    await press('wa-message-attach');
    await press('wa-media-sheet-photo');
    await press('wa-message-attach');
    await press('wa-media-sheet-file');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('writes with AI for the lead, lets the draft be edited, and takes it into the box', async () => {
    answers.set(ops.CrmAppWaAiWriteDocument, () => ({ waAiWriteMessage: { text: 'Hi Ravi!' } }));
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    await press('wa-message-ai');
    await press('wa-ai-write');
    expect(await screen.findByText('Say what the message is for.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-ai-goal'), 'Invite to Sunday football');
    fireEvent.changeText(screen.getByTestId('wa-ai-tone'), '');
    await press('wa-ai-write');
    expect(callsTo(ops.CrmAppWaAiWriteDocument)[0]?.[1]).toEqual({
      input: {
        goal: 'Invite to Sunday football',
        tone: null,
        language: 'English',
        lead_id: 'lead-1',
      },
    });
    fireEvent.changeText(await screen.findByTestId('wa-ai-result-text'), 'Hi Ravi! Sunday? ');
    expect(screen.getByText('Write again')).toBeOnTheScreen();
    await press('wa-ai-use');
    expect(screen.getByTestId('wa-message-text')).toHaveProp('value', 'Hi Ravi! Sunday?');
    // A draft belongs to one opening.
    await press('wa-message-ai');
    expect(screen.queryByTestId('wa-ai-result-text')).toBeNull();
    answers.set(ops.CrmAppWaAiWriteDocument, () => {
      throw new Error('AI is off');
    });
    fireEvent.changeText(screen.getByTestId('wa-ai-goal'), 'Again');
    await press('wa-ai-write');
    expect(await screen.findByTestId('wa-ai-write-error')).toHaveTextContent('AI is off');
  });

  it('lets AI choose the language, and keeps the box as it was when its sheet is closed', async () => {
    answers.set(ops.CrmAppWaAiWriteDocument, () => ({ waAiWriteMessage: { text: 'Hi Ravi!' } }));
    chat();
    await screen.findByText('Hello there', {}, SLOW);
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'My own words');
    await press('wa-message-ai');
    fireEvent.changeText(screen.getByTestId('wa-ai-goal'), 'Invite');
    fireEvent.changeText(screen.getByTestId('wa-ai-language'), '');
    await press('wa-ai-write');
    expect(callsTo(ops.CrmAppWaAiWriteDocument)[0]?.[1].input).toMatchObject({ language: null });
    expect(await screen.findByTestId('wa-ai-result-text')).toHaveProp('value', 'Hi Ravi!');
    await press('wa-ai-sheet-close');
    expect(screen.queryByTestId('wa-ai-sheet')).toBeNull();
    expect(screen.getByTestId('wa-message-text')).toHaveProp('value', 'My own words');
  });

  it('starts from a given text, has no AI without a lead, and is off for someone who opted out', async () => {
    const { unmount } = chat({ initialText: 'A reply', leadId: undefined });
    expect(await screen.findByDisplayValue('A reply')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-message-ai')).toBeNull();
    unmount();
    chat({ blockedReason: 'Asked not to be messaged' });
    expect(await screen.findByTestId('wa-chat-blocked')).toHaveTextContent(
      'You cannot write to this person: Asked not to be messaged',
    );
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
    expect(screen.getByTestId('wa-message-attach')).toBeDisabled();
  });
});
