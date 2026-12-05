import { logs } from '@observability/log';
import { whatsappService } from '@modules/crm/whatsapp/whatsapp.service';
import { assertMaySend, assertMayWrite, checkContent, deliver } from '@modules/crm/whatsapp/whatsapp.messages';
import { sendSessionText } from '@modules/platform/aisensy/aisensy.session';
import { BOT_SENDER_PREFIX, chatOf, noteSend, providerOfRun, sendMediaStep, sendTextStep } from '../../bot/bot.send';
import { noteBotSent } from '../../bot/bot.state';
import { recordBotEvent } from '../../bot/bot.events';
import type { AutomationNode, IAutomationRun } from '../../automation.model';
import type { StepContext } from '../../automation.types';

jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/crm/whatsapp/whatsapp.service', () => ({ whatsappService: { getConnection: jest.fn() } }));
jest.mock('@modules/crm/whatsapp/whatsapp.messages', () => ({
  assertMaySend: jest.fn(),
  assertMayWrite: jest.fn(),
  checkContent: jest.fn(),
  deliver: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.session', () => ({ sendSessionText: jest.fn() }));
jest.mock('../../bot/bot.state', () => ({ noteBotSent: jest.fn() }));
jest.mock('../../bot/bot.events', () => ({ recordBotEvent: jest.fn() }));
// automation.vars pulls these in for initialVars, which the send steps never call.
jest.mock('@modules/access/user/user.model', () => ({ UserModel: {} }));
jest.mock('@modules/crm/marketing/waCampaign.recipients', () => ({ WA_VARIABLES: [] }));

const mockGetConnection = whatsappService.getConnection as jest.Mock;
const mockMaySend = assertMaySend as jest.Mock;
const mockMayWrite = assertMayWrite as jest.Mock;
const mockCheck = checkContent as jest.Mock;
const mockDeliver = deliver as jest.Mock;
const mockSession = sendSessionText as jest.Mock;
const mockNoteBot = noteBotSent as jest.Mock;
const mockRecord = recordBotEvent as jest.Mock;
const mockWarn = logs.server.warn as jest.Mock;

const PHONE = '919876543210';

const run = (over: Partial<IAutomationRun> = {}) =>
  ({
    _id: 'run-1',
    flow_id: 'flow-9',
    flow_name: 'Welcome bot',
    contact: { name: 'Asha', phone: PHONE, email: '' },
    ...over,
  }) as unknown as IAutomationRun;

const node = (kind: string, data: Record<string, unknown>): AutomationNode => ({ id: 'n1', kind, x: 0, y: 0, data });

const ctx = (kind: string, data: Record<string, unknown>, over: Partial<StepContext> = {}): StepContext => ({
  run: run(),
  node: node(kind, data),
  vars: { contact: { name: 'Asha' }, file: { url: 'https://cdn.duncit.com/menu.pdf' } },
  live: true,
  test: false,
  ...over,
});

beforeEach(() => {
  mockCheck.mockImplementation((input: Record<string, unknown>) => ({ ...input, ready: true }));
  mockMayWrite.mockResolvedValue(undefined);
  mockMaySend.mockResolvedValue(undefined);
  mockGetConnection.mockResolvedValue({ key: 'default', phone: '919800000001', status: 'CONNECTED' });
  mockDeliver.mockResolvedValue({ ok: true });
  mockNoteBot.mockResolvedValue(undefined);
  mockRecord.mockResolvedValue(undefined);
});

describe('chatOf / providerOfRun', () => {
  it('reads a run started before providers existed as the AiSensy main number', () => {
    expect(providerOfRun({})).toBe('AISENSY');
    expect(chatOf(run())).toEqual({ provider: 'AISENSY', account_key: 'default', contact_key: PHONE });
  });

  it('keeps the run’s own provider and number', () => {
    expect(providerOfRun({ provider: 'OPENWA' })).toBe('OPENWA');
    expect(chatOf(run({ provider: 'OPENWA', account_key: 'acc-2' }))).toEqual({
      provider: 'OPENWA',
      account_key: 'acc-2',
      contact_key: PHONE,
    });
  });
});

describe('noteSend', () => {
  it('remembers a sent message and logs it as SENT', async () => {
    await noteSend(run({ provider: 'OPENWA', account_key: 'acc-2' }), true, 'Hi', 'Sent from x');
    expect(mockNoteBot).toHaveBeenCalledWith({ provider: 'OPENWA', account_key: 'acc-2', contact_key: PHONE });
    expect(mockRecord).toHaveBeenCalledWith({
      provider: 'OPENWA',
      account_key: 'acc-2',
      contact_key: PHONE,
      type: 'SENT',
      flow_id: 'flow-9',
      flow_name: 'Welcome bot',
      run_id: 'run-1',
      text: 'Hi',
      detail: 'Sent from x',
    });
  });

  it('logs a failed send as SEND_FAILED without marking the chat as a bot send', async () => {
    await noteSend(run(), false, 'Hi', 'refused');
    expect(mockNoteBot).not.toHaveBeenCalled();
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SEND_FAILED', detail: 'refused' }));
  });

  it('never throws when remembering the send fails: it warns and still logs the send', async () => {
    const error = new Error('db down');
    mockNoteBot.mockRejectedValueOnce(error);
    await expect(noteSend(run(), true, 'Hi', 'ok')).resolves.toBeUndefined();
    expect(mockWarn).toHaveBeenCalledWith('whatsapp-bot', 'bot_at', { error, provider: 'AISENSY', account: 'default' });
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SENT' }));
  });
});

describe('sendTextStep', () => {
  it('skips a message that renders empty', async () => {
    await expect(sendTextStep(ctx('send_text', { text: '   ' }))).resolves.toEqual({
      handle: 'next',
      status: 'SKIPPED',
      detail: 'The message came out empty',
    });
    expect(mockSession).not.toHaveBeenCalled();
  });

  it('skips a contact with no valid WhatsApp number', async () => {
    const result = await sendTextStep(ctx('send_text', { text: 'Hi' }, { run: run({ contact: { name: 'A', phone: '123', email: '' } }) }));
    expect(result).toEqual({ handle: 'next', status: 'SKIPPED', detail: 'The contact has no valid WhatsApp number' });
  });

  it('previews in a test without sending or logging', async () => {
    const result = await sendTextStep(ctx('send_text', { text: 'Hi {{contact.name}}' }, { live: false }));
    expect(result).toEqual({
      handle: 'next',
      status: 'OK',
      detail: 'Previewed (not sent)',
      message: {
        direction: 'OUT',
        kind: 'text',
        text: 'Hi Asha',
        subject: '',
        html: '',
        template_name: '',
        buttons: [],
        delivered: false,
      },
    });
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('sends an AiSensy session message from the run’s number and names the message id', async () => {
    mockSession.mockResolvedValueOnce('wamid.1');
    const result = await sendTextStep(ctx('send_text', { text: 'Hi {{contact.name}}' }, { run: run({ account_key: 'second' }) }));
    expect(mockSession).toHaveBeenCalledWith('second', PHONE, 'Hi Asha');
    expect(result).toMatchObject({ status: 'OK', detail: 'Sent as a session message (wamid.1)', message: { delivered: true } });
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SENT', text: 'Hi Asha' }));
  });

  it('uses the main AiSensy number and a plain detail when AiSensy returns no id', async () => {
    mockSession.mockResolvedValueOnce('');
    const result = await sendTextStep(ctx('send_text', { text: 'Hi' }));
    expect(mockSession).toHaveBeenCalledWith('default', PHONE, 'Hi');
    expect(result.detail).toBe('Sent as a session message');
  });

  it('keeps an AiSensy refusal as the failed step’s reason, including a non-Error rejection', async () => {
    mockSession.mockRejectedValueOnce('outside the 24-hour window');
    const result = await sendTextStep(ctx('send_text', { text: 'Hi' }));
    expect(result).toMatchObject({ status: 'FAILED', detail: 'outside the 24-hour window', message: { delivered: false } });
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SEND_FAILED', detail: 'outside the 24-hour window' }));
    expect(mockNoteBot).not.toHaveBeenCalled();
  });

  it('sends on OpenWA through the CRM’s deliver, under the bot’s name, from the run’s number', async () => {
    const longName = 'B'.repeat(200);
    const openRun = run({ provider: 'OPENWA', account_key: 'acc-2', flow_name: longName });
    const result = await sendTextStep(ctx('send_text', { text: 'Hello' }, { run: openRun }));
    expect(mockCheck).toHaveBeenCalledWith({ kind: 'TEXT', text: 'Hello', media_url: null, file_name: null });
    expect(mockMayWrite).toHaveBeenCalledWith(PHONE);
    expect(mockGetConnection).toHaveBeenCalledWith('acc-2');
    const conn = await mockGetConnection.mock.results[0].value;
    expect(mockMaySend).toHaveBeenCalledWith(conn);
    const [deliverConn, send, by] = mockDeliver.mock.calls[0];
    expect(deliverConn).toBe(conn);
    expect(send).toEqual({ kind: 'TEXT', text: 'Hello', media_url: null, file_name: null, ready: true, phone: PHONE });
    expect(by.id).toBeNull();
    expect(by.name).toHaveLength(120);
    expect(by.name.startsWith(BOT_SENDER_PREFIX)).toBe(true);
    expect(result).toMatchObject({ status: 'OK', detail: 'Sent from 919800000001' });
    expect(mockNoteBot).toHaveBeenCalledWith({ provider: 'OPENWA', account_key: 'acc-2', contact_key: PHONE });
  });

  it('uses the first linked OpenWA number when the run names none, and words a number with no phone', async () => {
    mockGetConnection.mockResolvedValueOnce({ key: 'default', phone: null, status: 'CONNECTED' });
    const result = await sendTextStep(ctx('send_text', { text: 'Hello' }, { run: run({ provider: 'OPENWA' }) }));
    expect(mockGetConnection).toHaveBeenCalledWith('default');
    expect(result.detail).toBe('Sent from the linked number');
  });

  it('fails the step with the gateway’s reason when deliver does not send', async () => {
    mockDeliver.mockResolvedValueOnce({ ok: false, reason: 'Today’s limit is reached' });
    const result = await sendTextStep(ctx('send_text', { text: 'Hello' }, { run: run({ provider: 'OPENWA' }) }));
    expect(result).toMatchObject({ status: 'FAILED', detail: 'Today’s limit is reached' });
    expect(mockNoteBot).not.toHaveBeenCalled();
  });

  it('refuses a person who opted out before touching the number', async () => {
    mockMayWrite.mockRejectedValueOnce(new Error('This person asked not to get messages.'));
    const result = await sendTextStep(ctx('send_text', { text: 'Hello' }, { run: run({ provider: 'OPENWA' }) }));
    expect(result).toMatchObject({ status: 'FAILED', detail: 'This person asked not to get messages.' });
    expect(mockGetConnection).not.toHaveBeenCalled();
    expect(mockDeliver).not.toHaveBeenCalled();
  });
});

describe('sendMediaStep', () => {
  it.each([
    ['an unknown kind', { media_kind: 'STICKER', media_url: 'https://x.com/a.png' }],
    ['no kind', { media_url: 'https://x.com/a.png' }],
    ['a link that renders empty', { media_kind: 'IMAGE', media_url: '  ' }],
  ])('skips %s', async (_label, data) => {
    await expect(sendMediaStep(ctx('send_media', data))).resolves.toEqual({
      handle: 'next',
      status: 'SKIPPED',
      detail: 'The file link came out empty',
    });
  });

  it('sends a file with its caption and name on OpenWA, filling variables', async () => {
    const result = await sendMediaStep(
      ctx(
        'send_media',
        { media_kind: 'DOCUMENT', media_url: '{{file.url}}', caption: 'Menu for {{contact.name}}', file_name: ' menu.pdf ' },
        { run: run({ provider: 'OPENWA' }) }
      )
    );
    expect(mockCheck).toHaveBeenCalledWith({
      kind: 'DOCUMENT',
      text: 'Menu for Asha',
      media_url: 'https://cdn.duncit.com/menu.pdf',
      file_name: 'menu.pdf',
    });
    expect(result).toMatchObject({
      status: 'OK',
      message: { kind: 'media', text: 'Menu for Asha\nhttps://cdn.duncit.com/menu.pdf', delivered: true },
    });
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ text: 'Menu for Asha\nhttps://cdn.duncit.com/menu.pdf' }));
  });

  it('sends a file with no caption or name, and logs the link as the text', async () => {
    const result = await sendMediaStep(
      ctx('send_media', { media_kind: 'IMAGE', media_url: 'https://x.com/a.png' }, { run: run({ provider: 'OPENWA' }) })
    );
    expect(mockCheck).toHaveBeenCalledWith({ kind: 'IMAGE', text: '', media_url: 'https://x.com/a.png', file_name: null });
    expect(result.message?.text).toBe('https://x.com/a.png');
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SENT', text: 'https://x.com/a.png' }));
  });

  it('previews a file without sending it', async () => {
    const result = await sendMediaStep(ctx('send_media', { media_kind: 'VIDEO', media_url: 'https://x.com/v.mp4' }, { live: false }));
    expect(result).toMatchObject({ status: 'OK', detail: 'Previewed (not sent)', message: { kind: 'media', delivered: false } });
    expect(mockCheck).not.toHaveBeenCalled();
  });

  it('refuses a file on AiSensy: files go only inside an approved template', async () => {
    const result = await sendMediaStep(ctx('send_media', { media_kind: 'AUDIO', media_url: 'https://x.com/a.mp3' }));
    expect(result).toMatchObject({ status: 'FAILED', detail: 'An AiSensy bot sends files only inside an approved template' });
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ type: 'SEND_FAILED', text: 'https://x.com/a.mp3' }));
  });
});
