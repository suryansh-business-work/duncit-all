/**
 * Sending one warm-up mail: every attempt becomes a row (SENT, FAILED or
 * SKIPPED) with its reason, through Gmail for a pool mailbox and through the
 * Tech portal SMTP sender for an SMTP mailbox.
 */
import { randomInt } from 'node:crypto';
import { sendHtmlEmail } from '@services/email/email.service';
import { composeNewMail } from '../../warmup.compose';
import { sendNewMessage } from '../../warmup.gmail';
import { WarmupMessageModel, type IWarmupMailbox, type IWarmupSettings } from '../../warmup.model';
import { pickOne, sendOne, textToHtml, trackingPhrase, withFooter } from '../../warmup.send';
import { accessTokenFor } from '../../warmup.tokens';

jest.mock('node:crypto', () => ({ ...jest.requireActual('node:crypto'), randomInt: jest.fn(() => 0) }));
jest.mock('@services/email/email.service', () => ({ sendHtmlEmail: jest.fn() }));
jest.mock('../../warmup.compose', () => ({ composeNewMail: jest.fn() }));
jest.mock('../../warmup.gmail', () => ({ sendNewMessage: jest.fn() }));
jest.mock('../../warmup.tokens', () => ({ accessTokenFor: jest.fn() }));
jest.mock('../../warmup.settings', () => ({ newTag: jest.fn(() => 'CODE01') }));
jest.mock('../../warmup.model', () => ({ WarmupMessageModel: { create: jest.fn(async (doc: unknown) => doc) } }));

const rand = randomInt as unknown as jest.Mock;
const smtp = sendHtmlEmail as jest.Mock;
const compose = composeNewMail as jest.Mock;
const gmailSend = sendNewMessage as jest.Mock;
const token = accessTokenFor as jest.Mock;
const create = WarmupMessageModel.create as jest.Mock;

const gmail = { _id: 'g1', email: 'ravi@duncit.com', kind: 'GMAIL' } as unknown as IWarmupMailbox;
const smtpBox = { _id: 's1', email: 'hello@duncit.com', kind: 'SMTP', provider_id: '' } as unknown as IWarmupMailbox;
const asha = { _id: 'g2', email: 'asha@duncit.com', kind: 'GMAIL' } as unknown as IWarmupMailbox;
const neha = { _id: 'g3', email: 'neha@duncit.com', kind: 'GMAIL' } as unknown as IWarmupMailbox;
const settings = { tag: 'WARMTAG', languages: ['en', 'hinglish'] } as unknown as IWarmupSettings;
const NOW = new Date('2026-12-23T06:00:00Z');

beforeEach(() => {
  jest.clearAllMocks();
  rand.mockReturnValue(0);
  compose.mockResolvedValue({ ok: true, subject: 'Lunch plan', body: 'See you at 1.' });
  token.mockResolvedValue('tok');
  gmailSend.mockResolvedValue('gid');
});

describe('helpers', () => {
  it('tracking phrase is the tag and the code, and the footer puts it on its own line', () => {
    expect(trackingPhrase('WARMTAG', 'AB12CD')).toBe('WARMTAG AB12CD');
    expect(withFooter('Hi', 'WARMTAG', 'AB12CD')).toBe('Hi\n\nWARMTAG AB12CD');
  });

  it('turns text into escaped HTML with line breaks kept', () => {
    expect(textToHtml('a <b>\nc & d')).toBe('<div>a &lt;b&gt;<br>c &amp; d</div>');
  });

  it('picks the item at the random index', () => {
    rand.mockReturnValue(2);
    expect(pickOne(['a', 'b', 'c'])).toBe('c');
    expect(rand).toHaveBeenCalledWith(3);
  });
});

describe('sendOne', () => {
  it('sends a Gmail mailbox mail with the tracking footer and keeps a SENT row', async () => {
    rand.mockReturnValueOnce(1).mockReturnValueOnce(1);
    const row = await sendOne(gmail, [asha, neha], settings, NOW);

    expect(compose).toHaveBeenCalledWith('ravi@duncit.com', 'neha@duncit.com', 'hinglish');
    expect(token).toHaveBeenCalledWith('g1');
    expect(gmailSend).toHaveBeenCalledWith('tok', {
      fromEmail: 'ravi@duncit.com',
      toEmail: 'neha@duncit.com',
      subject: 'Lunch plan',
      bodyText: 'See you at 1.\n\nWARMTAG CODE01',
    });
    expect(row).toEqual({
      kind: 'SEND',
      from_mailbox: 'g1',
      from_email: 'ravi@duncit.com',
      to_mailbox: 'g3',
      to_email: 'neha@duncit.com',
      tag: 'WARMTAG',
      code: 'CODE01',
      sent_at: NOW,
      subject: 'Lunch plan',
      status: 'SENT',
    });
    expect(smtp).not.toHaveBeenCalled();
  });

  it('keeps a SKIPPED row with the AI reason and sends nothing when the AI refuses', async () => {
    compose.mockResolvedValue({ ok: false, reason: 'The AI answer was not valid JSON.' });
    const row = await sendOne(gmail, [asha], settings, NOW);
    expect(row).toMatchObject({ status: 'SKIPPED', error: 'The AI answer was not valid JSON.', placement: 'NOT_FOUND' });
    expect(row).not.toHaveProperty('subject');
    expect(gmailSend).not.toHaveBeenCalled();
  });

  it('keeps a FAILED row with the reason when Gmail throws, cut to 500 characters', async () => {
    gmailSend.mockRejectedValue(new Error(`quota ${'x'.repeat(600)}`));
    const row = await sendOne(gmail, [asha], settings, NOW);
    expect(row).toMatchObject({ status: 'FAILED', subject: 'Lunch plan', placement: 'NOT_FOUND' });
    expect(row.error).toHaveLength(500);
  });

  it('records a non-Error failure as text', async () => {
    token.mockRejectedValue('no token');
    await expect(sendOne(gmail, [asha], settings, NOW)).resolves.toMatchObject({ status: 'FAILED', error: 'no token' });
  });

  it('sends an SMTP mailbox mail as HTML through the default sender, without logging the body', async () => {
    smtp.mockResolvedValue({ skipped: false });
    const row = await sendOne(smtpBox, [asha], settings, NOW);
    expect(smtp).toHaveBeenCalledWith({
      to: 'asha@duncit.com',
      subject: 'Lunch plan',
      html: '<div>See you at 1.<br><br>WARMTAG CODE01</div>',
      provider_id: null,
      category: 'transactional',
      source: 'SERVER',
      source_detail: 'email-warmup',
      log_html: false,
    });
    expect(row.status).toBe('SENT');
    expect(token).not.toHaveBeenCalled();
  });

  it('uses the SMTP mailbox own sender when it has one', async () => {
    smtp.mockResolvedValue({ skipped: false });
    await sendOne({ ...smtpBox, provider_id: 'prov-9' } as unknown as IWarmupMailbox, [asha], settings, NOW);
    expect(smtp.mock.calls[0][0].provider_id).toBe('prov-9');
  });

  it('keeps a FAILED row with the sender reason when SMTP skips the mail', async () => {
    smtp.mockResolvedValue({ skipped: true, reason: 'Recipient suppressed' });
    await expect(sendOne(smtpBox, [asha], settings, NOW)).resolves.toMatchObject({ status: 'FAILED', error: 'Recipient suppressed' });
    smtp.mockResolvedValue({ skipped: true, reason: '' });
    await expect(sendOne(smtpBox, [asha], settings, NOW)).resolves.toMatchObject({ status: 'FAILED', error: 'The SMTP sender refused the mail.' });
  });

  it('uses the current time when none is given', async () => {
    const row = await sendOne(gmail, [asha], settings);
    expect(row.sent_at).toBeInstanceOf(Date);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
