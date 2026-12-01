import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import WaConversation from '@/components/wa-shared/WaConversation';
import { mergeOlder } from '@/components/wa-shared/WaConversation/useWaMessages';
import {
  WA_CHAT_PAGE_SIZE,
  WA_MESSAGE_MEDIA,
  WA_MESSAGES,
  WA_SEND_MESSAGE,
  WA_SYNC_MESSAGES,
  type WaChatMessage,
} from '@/components/wa-shared/waOps.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { accountsMock, chatMessage, connectedAccount, opsMock, recordingMock, twoAccounts } from './fixtures';

const { download, upload } = vi.hoisted(() => ({ download: vi.fn(), upload: vi.fn() }));
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  downloadBase64File: download,
}));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  useImagekitDirectUpload: () => ({ upload, uploading: false }),
}));

const PHONE = '919000000001';
type Typed = WaChatMessage & { __typename: 'WaLeadMessage' };

/** One page of a chat; `uses` limits how often it answers so a refetch can get the next mock. */
const pageOf = (items: Typed[], options: { page?: number; scope?: string; total?: number; uses?: number } = {}): MockedResponse => ({
  request: {
    query: WA_MESSAGES,
    variables: { phone: PHONE, scope: options.scope ?? 'DIRECT', page: options.page ?? 1, page_size: WA_CHAT_PAGE_SIZE },
  },
  result: { data: { waMessages: { __typename: 'WaLeadMessagePage', total: options.total ?? items.length, page: options.page ?? 1, items } } },
  maxUsageCount: options.uses ?? 1,
});

const renderChat = (mocks: MockedResponse[], props: Partial<Parameters<typeof WaConversation>[0]> = {}, accounts = accountsMock()) =>
  renderWithApollo(
    <>
      <WaConversation phone={PHONE} name="Ravi Kumar" {...props} />
      <NotifyHost />
    </>,
    [opsMock(), accounts, ...mocks],
    { route: '/user-leads/l1' },
  );
const chatLog = () => within(screen.getByRole('log', { name: 'Messages with Ravi Kumar' }));

describe('WaConversation, while no number is connected', () => {
  it('says what to do, step by step, and links to the page that connects one', async () => {
    renderChat([pageOf([chatMessage({ id: 'm1' })])], {}, accountsMock([connectedAccount({ status: 'DISCONNECTED' })]));
    const help = within(await screen.findByTestId('wa-connect-help'));
    expect(help.getByText('WhatsApp is not connected')).toBeInTheDocument();
    expect(help.getAllByRole('listitem')).toHaveLength(4);
    expect(help.getByRole('link', { name: 'Open WhatsApp Lead Generator' })).toHaveAttribute('href', '/tools/whatsapp');
    expect(await screen.findByText('Hello there')).toBeInTheDocument();
  });

  it('says nothing while one of several is connected', async () => {
    const [first, second] = twoAccounts();
    renderChat([pageOf([chatMessage({ id: 'm1' })])], {}, accountsMock([{ ...first, status: 'DISCONNECTED' }, second]));
    expect(await screen.findByText('Hello there')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-connect-help')).toBeNull();
  });
});

describe('WaConversation, reading', () => {
  it('shows the chat oldest first, with how far each sent message got', async () => {
    renderChat([
      pageOf([
        chatMessage({ id: 'm3', direction: 'OUT', status: 'READ', text: 'See you Sunday', sent_by_name: 'Asha Rao' }),
        chatMessage({ id: 'm2', direction: 'OUT', status: 'FAILED', text: 'Are you coming?', error: 'Number is not on WhatsApp', broadcast_id: 'b1' }),
        chatMessage({ id: 'm1', text: 'Hello there' }),
      ]),
    ]);
    expect(await screen.findByText('Hello there')).toBeInTheDocument();
    const bubbles = chatLog().getAllByRole('article');
    expect(bubbles.map((bubble) => bubble.getAttribute('aria-label'))).toEqual(['Ravi Kumar wrote', 'You wrote', 'You wrote']);
    expect(within(bubbles[1]).getByText('Failed')).toBeInTheDocument();
    expect(within(bubbles[1]).getByText('Number is not on WhatsApp')).toBeInTheDocument();
    expect(within(bubbles[1]).getByText('Bulk send')).toBeInTheDocument();
    expect(within(bubbles[2]).getByText('Read')).toBeInTheDocument();
    expect(within(bubbles[2]).getByText('Sent by Asha Rao')).toBeInTheDocument();
    expect(within(bubbles[0]).queryByText('Received')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });

  it('shows a status it does not know as unknown, with a plain tick', async () => {
    renderChat([pageOf([chatMessage({ id: 'm1', direction: 'OUT', status: 'PLAYED', text: 'Voice note' })])]);
    await screen.findByText('Voice note');
    const bubble = within(chatLog().getByRole('article', { name: 'You wrote' }));
    expect(bubble.getByText('Unknown')).toBeInTheDocument();
    expect(bubble.getByTestId('DoneIcon')).toBeInTheDocument();
  });

  it('loads older messages above the ones shown, each once', async () => {
    renderChat([
      pageOf([chatMessage({ id: 'm2', text: 'Newer' })], { total: 2 }),
      pageOf([chatMessage({ id: 'm2', text: 'Newer' }), chatMessage({ id: 'm1', text: 'Older' })], { page: 1, total: 2 }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Load older messages' }));
    expect(await screen.findByText('Older')).toBeInTheDocument();
    expect(chatLog().getAllByRole('article').map((bubble) => within(bubble).getByText(/Older|Newer/).textContent)).toEqual(['Older', 'Newer']);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load older messages' })).toBeNull());
  });

  it('shows what the person wrote in groups, without a composer', async () => {
    renderChat([pageOf([]), pageOf([chatMessage({ id: 'g1', text: 'Anyone for brunch?', group_name: 'Bandra Brunch Club' })], { scope: 'GROUPS' })]);
    expect(await screen.findByText('No messages yet. Write the first one below.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'In groups' }));
    expect(await screen.findByText('Anyone for brunch?')).toBeInTheDocument();
    expect(screen.getByText('Bandra Brunch Club')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-message-form')).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads/l1?selectedtab_chat=groups');
  });

  it('says which account each message is on while several are linked', async () => {
    const page = pageOf([
      chatMessage({ id: 'm3', direction: 'OUT', status: 'SENT', text: 'From Meera', account_phone: '919800000002' }),
      chatMessage({ id: 'm2', text: 'To a number logged out since', account_phone: '910000000000' }),
      chatMessage({ id: 'm1', text: 'Old message', account_phone: null }),
    ]);
    renderChat([page], {}, accountsMock(twoAccounts()));
    expect(await screen.findByText('Account: Meera (+919800000002)')).toBeInTheDocument();
    expect(screen.getByText('Account: +910000000000')).toBeInTheDocument();
    expect(screen.getAllByText(/^Account: /)).toHaveLength(2);
  });

  it('does not name the only account', async () => {
    renderChat([pageOf([chatMessage({ id: 'm1', account_phone: '919812345678' })])]);
    expect(await screen.findByText('Hello there')).toBeInTheDocument();
    expect(screen.queryByText(/^Account: /)).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Send from' })).toBeNull();
  });

  it('sends from the account that is picked, and from the usual one otherwise', async () => {
    const sent = recordingMock(WA_SEND_MESSAGE, { data: { waSendMessage: chatMessage({ id: 'm9', direction: 'OUT', status: 'SENT' }) } });
    renderChat([pageOf([], { uses: Number.POSITIVE_INFINITY }), sent.mock], {}, accountsMock(twoAccounts()));
    const write = async (text: string) => {
      fireEvent.change(await screen.findByRole('textbox', { name: /^Message/ }), { target: { value: text } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    };
    const picker = await screen.findByRole('combobox', { name: 'Send from' });
    expect(picker).toHaveTextContent('The account that already talks with this person');
    await write('One');
    await waitFor(() => expect(sent.seen).toHaveBeenCalledTimes(1));
    expect(sent.seen.mock.calls[0][0].input).not.toHaveProperty('account_id');

    fireEvent.mouseDown(picker);
    fireEvent.click(await screen.findByRole('option', { name: 'Meera (+919800000002)' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
    await write('Two');
    await waitFor(() => expect(sent.seen).toHaveBeenCalledTimes(2));
    expect(sent.seen.mock.calls[1][0].input).toMatchObject({ account_id: 'a1', text: 'Two' });

    fireEvent.mouseDown(picker);
    fireEvent.click(await screen.findByRole('option', { name: 'The account that already talks with this person' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
    await write('Three');
    await waitFor(() => expect(sent.seen).toHaveBeenCalledTimes(3));
    expect(sent.seen.mock.calls[2][0].input).not.toHaveProperty('account_id');
  });

  it('says when no group messages were read', async () => {
    renderChat([pageOf([]), pageOf([], { scope: 'GROUPS' })]);
    fireEvent.click(screen.getByRole('tab', { name: 'In groups' }));
    expect(await screen.findByText('No messages from this person were read in the groups.')).toBeInTheDocument();
  });

  it('says when the chat cannot be read', async () => {
    renderChat([
      {
        request: { query: WA_MESSAGES, variables: { phone: PHONE, scope: 'DIRECT', page: 1, page_size: WA_CHAT_PAGE_SIZE } },
        error: new Error('Enter a valid phone number'),
      },
    ]);
    expect(await screen.findByText('Enter a valid phone number')).toBeInTheDocument();
  });

  it('reads new messages from WhatsApp and says how many there were', async () => {
    const sync = recordingMock(WA_SYNC_MESSAGES, { data: { waSyncMessages: 1 } });
    renderChat([pageOf([]), sync.mock, pageOf([chatMessage({ text: 'Just wrote' })])]);
    await screen.findByText('No messages yet. Write the first one below.');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh from WhatsApp' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('1 new message');
    expect(sync.seen).toHaveBeenCalledWith({ phone: PHONE });
    expect(await screen.findByText('Just wrote')).toBeInTheDocument();
  });

  it.each([0, null])('says when there was nothing new: %s', async (waSyncMessages) => {
    renderChat([pageOf([], { uses: 5 }), { request: { query: WA_SYNC_MESSAGES, variables: () => true }, result: { data: { waSyncMessages } } }]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh from WhatsApp' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('No new messages');
  });

  it('shows why a refresh failed until it is closed', async () => {
    renderChat([pageOf([]), { request: { query: WA_SYNC_MESSAGES, variables: () => true }, error: new Error('The chat could not be read.') }]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh from WhatsApp' }));
    expect(await screen.findByText('The chat could not be read.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('The chat could not be read.')).toBeNull());
  });
});

describe('WaConversation, files', () => {
  it('shows a file we sent straight away, with a link to it', async () => {
    renderChat([
      pageOf([
        chatMessage({ id: 'm1', direction: 'OUT', status: 'SENT', kind: 'IMAGE', text: 'Poster', media_url: 'https://ik.example.test/p.jpg', has_media: true, file_name: 'p.jpg' }),
        chatMessage({ id: 'm2', direction: 'OUT', status: 'SENT', kind: 'DOCUMENT', text: '', media_url: 'https://ik.example.test/d.pdf', has_media: true, file_name: 'plan.pdf' }),
      ]),
    ]);
    expect(await screen.findByRole('img', { name: 'Image sent to Ravi Kumar' })).toHaveAttribute('src', 'https://ik.example.test/p.jpg');
    expect(screen.getByRole('link', { name: 'Open Image' })).toHaveAttribute('href', 'https://ik.example.test/p.jpg');
    expect(screen.getByText('plan.pdf')).toBeInTheDocument();
  });

  it('names a sent file that came without a name after its kind', async () => {
    renderChat([
      pageOf([chatMessage({ id: 'm1', direction: 'OUT', status: 'SENT', kind: 'DOCUMENT', text: '', media_url: 'https://ik.example.test/d.pdf', has_media: true })]),
    ]);
    expect(await screen.findByRole('link', { name: 'Open Document' })).toHaveAttribute('href', 'https://ik.example.test/d.pdf');
    expect(chatLog().getByText('Document')).toBeInTheDocument();
  });

  const received = (over: Partial<WaChatMessage> = {}) => chatMessage({ id: 'm9', kind: 'IMAGE', text: '', has_media: true, ...over });
  const mediaMock = (mime_type: string): MockedResponse => ({
    request: { query: WA_MESSAGE_MEDIA, variables: { id: 'm9' } },
    result: { data: { waMessageMedia: { __typename: 'WaMessageMedia', mime_type, base64: 'aGk=' } } },
  });

  it('opens a received photo on request and downloads it', async () => {
    renderChat([pageOf([received({ file_name: 'selfie.jpg' })]), mediaMock('image/jpeg')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Image' }));
    expect(await screen.findByRole('img', { name: 'Image from Ravi Kumar' })).toHaveAttribute('src', 'data:image/jpeg;base64,aGk=');
    fireEvent.click(screen.getByRole('button', { name: 'Download file' }));
    expect(download).toHaveBeenCalledWith('aGk=', 'selfie.jpg', 'image/jpeg');
  });

  it.each([
    ['VIDEO', 'video/mp4', 'video', 'Video'],
    ['AUDIO', 'audio/ogg; codecs=opus', 'audio', 'Audio'],
  ])('plays a received %s, and calls it what it is', async (kind, mime, tag, label) => {
    const { container } = renderChat([pageOf([received({ kind })]), mediaMock(mime)]);
    fireEvent.click(await screen.findByRole('button', { name: /^Open/ }));
    await waitFor(() => expect(container.querySelector(tag)).toHaveAttribute('src', `data:${mime};base64,aGk=`));
    expect(container.querySelector(tag)).toHaveAttribute('aria-label', label);
  });

  it('offers any other received file as a download named after the message', async () => {
    renderChat([pageOf([received({ kind: 'DOCUMENT' })]), mediaMock('application/pdf')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Document' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Download file' }));
    expect(download).toHaveBeenCalledWith('aGk=', 'whatsapp-m9', 'application/pdf');
  });

  it('says when WhatsApp no longer holds the file', async () => {
    renderChat([pageOf([received()]), { request: { query: WA_MESSAGE_MEDIA, variables: { id: 'm9' } }, result: { data: { waMessageMedia: null } } }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Image' }));
    expect(await screen.findByText('WhatsApp no longer holds this file.')).toBeInTheDocument();
  });

  it('says why a file could not be opened and lets it be tried again', async () => {
    renderChat([pageOf([received()]), { request: { query: WA_MESSAGE_MEDIA, variables: { id: 'm9' } }, error: new Error('Gateway timed out') }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Image' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Gateway timed out');
    expect(screen.getByRole('button', { name: 'Open Image' })).toBeEnabled();
  });
});

describe('WaConversation, writing', () => {
  const write = async (text: string) => {
    fireEvent.change(await screen.findByTestId('wa-message-text'), { target: { value: text } });
    fireEvent.click(screen.getByTestId('wa-message-send'));
  };

  it('sends to this number, reads the chat again and says it went out', async () => {
    const send = recordingMock(WA_SEND_MESSAGE, { data: { waSendMessage: chatMessage({ id: 'm5', direction: 'OUT', status: 'SENT', text: 'Hi Ravi' }) } });
    renderChat([pageOf([]), send.mock, pageOf([chatMessage({ id: 'm5', direction: 'OUT', status: 'SENT', text: 'Hi Ravi' })])]);
    await write('Hi Ravi');
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('Message sent');
    expect(send.seen).toHaveBeenCalledWith({
      input: { phone: PHONE, kind: 'TEXT', text: 'Hi Ravi', media_url: null, file_name: null, mime_type: null },
    });
    expect(await chatLog().findByText('Hi Ravi')).toBeInTheDocument();
    expect(screen.getByTestId('wa-message-text')).toHaveValue('');
  });

  it('sends a photo on its own, without a caption', async () => {
    upload.mockResolvedValue('https://ik.example.test/poster.jpg');
    const send = recordingMock(WA_SEND_MESSAGE, { data: { waSendMessage: chatMessage({ id: 'm6', direction: 'OUT', status: 'SENT', kind: 'IMAGE', text: '' }) } });
    renderChat([pageOf([], { uses: 2 }), send.mock]);
    fireEvent.change(screen.getByTestId('wa-media-input'), { target: { files: [new File(['x'], 'poster.jpg', { type: 'image/jpeg' })] } });
    await screen.findByRole('img', { name: 'Preview of poster.jpg' });
    fireEvent.click(screen.getByTestId('wa-message-send'));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('Message sent');
    expect(send.seen).toHaveBeenCalledWith({
      input: { phone: PHONE, kind: 'IMAGE', text: null, media_url: 'https://ik.example.test/poster.jpg', file_name: 'poster.jpg', mime_type: 'image/jpeg' },
    });
  });

  it('keeps the text and shows the gateway’s reason when it did not go out', async () => {
    const failed = chatMessage({ id: 'm5', direction: 'OUT', status: 'FAILED', text: 'Hi Ravi', error: 'Number is not on WhatsApp' });
    renderChat([
      pageOf([]),
      { request: { query: WA_SEND_MESSAGE, variables: () => true }, result: { data: { waSendMessage: failed } } },
      pageOf([], { uses: 3 }),
    ]);
    await write('Hi Ravi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Number is not on WhatsApp');
    expect(screen.getByTestId('wa-message-text')).toHaveValue('Hi Ravi');
    expect(screen.queryByTestId('notify-success')).toBeNull();
  });

  it('has words of its own when the gateway gave no reason', async () => {
    renderChat([
      pageOf([]),
      { request: { query: WA_SEND_MESSAGE, variables: () => true }, result: { data: { waSendMessage: chatMessage({ status: 'FAILED', direction: 'OUT' }) } } },
      pageOf([], { uses: 3 }),
    ]);
    await write('Hi');
    expect(await screen.findByRole('alert')).toHaveTextContent('The message was not sent.');
  });

  it('shows the server’s refusal, e.g. today’s limit', async () => {
    renderChat([pageOf([]), { request: { query: WA_SEND_MESSAGE, variables: () => true }, error: new Error('Today’s sending limit is reached.') }]);
    await write('Hi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Today’s sending limit is reached.');
  });

  it('cannot write to someone who asked to stop, and says so', async () => {
    renderChat([pageOf([])], { blockedReason: 'They asked not to be messaged.' });
    expect(screen.getByText('You cannot write to this person: They asked not to be messaged.')).toBeInTheDocument();
    expect(screen.getByTestId('wa-message-text')).toBeDisabled();
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
    await screen.findByText('No messages yet. Write the first one below.');
  });

  it('offers Write with AI only for a lead', async () => {
    renderChat([pageOf([])], { leadId: 'l1', initialText: 'Sure, see you there' });
    expect(screen.getByRole('button', { name: 'Write with AI' })).toBeEnabled();
    expect(screen.getByTestId('wa-message-text')).toHaveValue('Sure, see you there');
    await screen.findByText('No messages yet. Write the first one below.');
  });
});

describe('mergeOlder', () => {
  it('adds only messages that are not shown yet, after them', () => {
    const shown = [chatMessage({ id: 'c' }), chatMessage({ id: 'b' })];
    expect(mergeOlder(shown, [chatMessage({ id: 'b' }), chatMessage({ id: 'a' })]).map((message) => message.id)).toEqual(['c', 'b', 'a']);
    expect(mergeOlder([], [])).toEqual([]);
  });
});
