/**
 * The receiving side: find each pending mail by its tracking phrase, note where
 * Gmail filed it, rescue and label it, and now and then reply with AI text.
 */
import { randomInt } from 'node:crypto';
import { logs } from '@observability/log';
import { getMessage, sendReply } from '@modules/platform/mailAutomation/gmail.api';
import { composeReply } from '../../warmup.compose';
import { ensureLabel, getMessageMeta, modifyLabels, searchMessageIds } from '../../warmup.gmail';
import { WarmupMessageModel, type IWarmupMailbox, type IWarmupMessage, type IWarmupSettings } from '../../warmup.model';
import { receiveFor, shouldReply } from '../../warmup.receive';
import { accessTokenFor } from '../../warmup.tokens';

jest.mock('node:crypto', () => ({ ...jest.requireActual('node:crypto'), randomInt: jest.fn(() => 0) }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));
jest.mock('@modules/platform/mailAutomation/gmail.api', () => ({ getMessage: jest.fn(), sendReply: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));
jest.mock('@services/email/email.service', () => ({ sendHtmlEmail: jest.fn() }));
jest.mock('../../warmup.compose', () => ({ ...jest.requireActual('../../warmup.compose'), composeReply: jest.fn() }));
jest.mock('../../warmup.gmail', () => ({
  ...jest.requireActual('../../warmup.gmail'),
  ensureLabel: jest.fn(),
  getMessageMeta: jest.fn(),
  modifyLabels: jest.fn(),
  searchMessageIds: jest.fn(),
}));
jest.mock('../../warmup.tokens', () => ({ accessTokenFor: jest.fn() }));
jest.mock('../../warmup.settings', () => ({ newTag: jest.fn(() => 'RPLY01') }));
jest.mock('../../warmup.model', () => ({ WarmupMessageModel: { find: jest.fn(), updateOne: jest.fn(), create: jest.fn() } }));

const rand = randomInt as unknown as jest.Mock;
const search = searchMessageIds as jest.Mock;
const meta = getMessageMeta as jest.Mock;
const modify = modifyLabels as jest.Mock;
const label = ensureLabel as jest.Mock;
const token = accessTokenFor as jest.Mock;
const original = getMessage as jest.Mock;
const replySend = sendReply as jest.Mock;
const compose = composeReply as jest.Mock;
const find = WarmupMessageModel.find as jest.Mock;
const updateOne = WarmupMessageModel.updateOne as jest.Mock;
const create = WarmupMessageModel.create as jest.Mock;
const warn = logs.server.warn as jest.Mock;

const NOW = new Date('2026-12-23T10:00:00Z');
const receiver = { _id: 'r1', email: 'asha.k@duncit.com', kind: 'GMAIL' } as unknown as IWarmupMailbox;
const gmailSender = { _id: 's1', email: 'ravi@duncit.com', kind: 'GMAIL' } as unknown as IWarmupMailbox;
const smtpSender = { _id: 's2', email: 'hello@duncit.com', kind: 'SMTP' } as unknown as IWarmupMailbox;
const settings = { tag: 'WARMTAG', languages: ['en'], label_name: 'Warm-up', reply_rate: 30 } as unknown as IWarmupSettings;
const senders = new Map([
  ['s1', gmailSender],
  ['s2', smtpSender],
]);

const row = (over: Partial<Record<string, unknown>> = {}) =>
  ({
    _id: 'row1',
    kind: 'SEND',
    from_mailbox: 's1',
    from_email: 'ravi@duncit.com',
    tag: 'WARMTAG',
    code: 'AB12CD',
    sent_at: new Date(NOW.getTime() - 60_000),
    ...over,
  }) as unknown as IWarmupMessage;

const pendingRows = (rows: IWarmupMessage[]) => {
  const lean = jest.fn().mockResolvedValue(rows);
  const limit = jest.fn(() => ({ lean }));
  const sort = jest.fn(() => ({ limit }));
  find.mockReturnValue({ sort });
  return { sort, limit };
};

const foundMeta = { id: 'gm1', threadId: 'th1', labelIds: ['SPAM'], subject: 'Lunch', messageIdHeader: '<m@x>', referencesHeader: '<r@x>', fromEmail: 'ravi@duncit.com' };

beforeEach(() => {
  jest.clearAllMocks();
  rand.mockReturnValue(99);
  token.mockResolvedValue('tok');
  label.mockResolvedValue('LBL');
  search.mockResolvedValue(['gm1']);
  meta.mockResolvedValue(foundMeta);
  original.mockResolvedValue({ subject: 'Lunch', bodyText: 'See you at 1.' });
  compose.mockResolvedValue({ ok: true, subject: 'Re: Lunch', body: 'Sure, see you.' });
});

describe('shouldReply', () => {
  it('replies only to SEND mail from a Gmail sender, below the reply rate', () => {
    rand.mockReturnValue(29);
    expect(shouldReply(row(), gmailSender, 30)).toBe(true);
    rand.mockReturnValue(30);
    expect(shouldReply(row(), gmailSender, 30)).toBe(false);
    expect(shouldReply(row({ kind: 'REPLY' }), gmailSender, 100)).toBe(false);
    expect(shouldReply(row(), smtpSender, 100)).toBe(false);
    expect(shouldReply(row(), undefined, 100)).toBe(false);
  });
});

describe('receiveFor', () => {
  it('does nothing, not even a token refresh, when no mail is pending', async () => {
    const { sort, limit } = pendingRows([]);
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 0, missing: 0, replied: 0, failed: 0 });
    expect(find).toHaveBeenCalledWith({ to_mailbox: 'r1', status: 'SENT', placement: 'PENDING' });
    expect(sort).toHaveBeenCalledWith({ sent_at: 1 });
    expect(limit).toHaveBeenCalledWith(25);
    expect(token).not.toHaveBeenCalled();
  });

  it('finds mail in Spam, rescues it, labels it important and records where it was', async () => {
    pendingRows([row()]);
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 1, missing: 0, replied: 0, failed: 0 });
    expect(label).toHaveBeenCalledWith('tok', 'Warm-up');
    expect(search).toHaveBeenCalledWith('tok', '"WARMTAG AB12CD"', 1);
    expect(modify).toHaveBeenCalledWith('tok', 'gm1', ['LBL', 'IMPORTANT'], ['UNREAD', 'SPAM', 'INBOX', 'CATEGORY_PROMOTIONS']);
    expect(updateOne).toHaveBeenCalledWith(
      { _id: 'row1' },
      { $set: { gmail_id: 'gm1', thread_id: 'th1', placement: 'SPAM', opened: true, rescued: true, important: true, checked_at: NOW } }
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('does not count inbox mail as rescued', async () => {
    pendingRows([row()]);
    meta.mockResolvedValue({ ...foundMeta, labelIds: ['INBOX'] });
    await receiveFor(receiver, settings, senders, NOW);
    expect(updateOne.mock.calls[0][1].$set).toMatchObject({ placement: 'INBOX', rescued: false });
  });

  it('waits for mail not found yet, and marks it NOT_FOUND after a day', async () => {
    pendingRows([row(), row({ _id: 'row2', sent_at: new Date(NOW.getTime() - 25 * 3600_000) })]);
    search.mockResolvedValue([]);
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 0, missing: 1, replied: 0, failed: 0 });
    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenCalledWith({ _id: 'row2' }, { $set: { placement: 'NOT_FOUND', checked_at: NOW } });
  });

  it('replies in the same thread with AI text and the tracking footer, and marks the mail replied', async () => {
    pendingRows([row()]);
    rand.mockReturnValue(0);
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 1, missing: 0, replied: 1, failed: 0 });
    expect(original).toHaveBeenCalledWith('tok', 'gm1');
    expect(compose).toHaveBeenCalledWith('asha.k@duncit.com', { subject: 'Lunch', body: 'See you at 1.' }, 'en');
    expect(replySend).toHaveBeenCalledWith('tok', {
      fromEmail: 'asha.k@duncit.com',
      fromName: 'Asha',
      toEmail: 'ravi@duncit.com',
      subject: 'Lunch',
      bodyText: 'Sure, see you.\n\nWARMTAG RPLY01',
      threadId: 'th1',
      inReplyTo: '<m@x>',
      references: '<r@x>',
      autoReply: false,
    });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'REPLY', from_mailbox: 'r1', to_mailbox: 's1', code: 'RPLY01', status: 'SENT', sent_at: NOW }));
    expect(updateOne).toHaveBeenLastCalledWith({ _id: 'row1' }, { $set: { replied: true } });
  });

  it('uses the mailbox own reply rate over the settings one', async () => {
    pendingRows([row()]);
    rand.mockReturnValue(50);
    await receiveFor({ ...receiver, reply_rate: 60 } as unknown as IWarmupMailbox, settings, senders, NOW);
    expect(replySend).toHaveBeenCalled();
  });

  it('keeps a SKIPPED reply row and sends nothing when the AI refuses to reply', async () => {
    pendingRows([row()]);
    rand.mockReturnValue(0);
    compose.mockResolvedValue({ ok: false, reason: 'The AI answer had no subject or body.' });
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 1, missing: 0, replied: 0, failed: 0 });
    expect(replySend).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'REPLY', status: 'SKIPPED', error: 'The AI answer had no subject or body.', placement: 'NOT_FOUND' }));
    expect(updateOne).toHaveBeenCalledTimes(1);
  });

  it('logs one failing message and carries on with the rest', async () => {
    pendingRows([row({ _id: 'bad' }), row({ _id: 'good' })]);
    search.mockRejectedValueOnce(new Error('Gmail 500')).mockResolvedValueOnce(['gm1']);
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toEqual({ found: 1, missing: 0, replied: 0, failed: 1 });
    expect(warn).toHaveBeenCalledWith('email-warmup', 'receive-failed', { mailbox: 'asha.k@duncit.com', message: 'bad', reason: 'Gmail 500' });
  });

  it('logs a non-Error failure as text', async () => {
    pendingRows([row()]);
    meta.mockRejectedValue('broken');
    await expect(receiveFor(receiver, settings, senders, NOW)).resolves.toMatchObject({ failed: 1 });
    expect(warn.mock.calls[0][2].reason).toBe('broken');
  });

  it('stops the mailbox when its token is refused', async () => {
    pendingRows([row()]);
    token.mockRejectedValue(new Error('invalid_grant'));
    await expect(receiveFor(receiver, settings, senders, NOW)).rejects.toThrow('invalid_grant');
    expect(search).not.toHaveBeenCalled();
  });

  it('uses the current time by default', async () => {
    pendingRows([row({ sent_at: new Date() })]);
    search.mockResolvedValue([]);
    await expect(receiveFor(receiver, settings, senders)).resolves.toEqual({ found: 0, missing: 0, replied: 0, failed: 0 });
  });
});
