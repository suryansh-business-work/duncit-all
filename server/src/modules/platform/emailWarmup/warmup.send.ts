import { randomInt } from 'node:crypto';
import { sendHtmlEmail } from '@services/email/email.service';
import { escapeHtml } from '@utils/html';
import { composeNewMail } from './warmup.compose';
import type { WarmupLanguage } from './warmup.constants';
import { sendNewMessage } from './warmup.gmail';
import { WarmupMessageModel, type IWarmupMailbox, type IWarmupMessage, type IWarmupSettings } from './warmup.model';
import { newTag } from './warmup.settings';
import { accessTokenFor } from './warmup.tokens';

/**
 * Sending one warm-up mail: pick a receiver from the pool, have the AI write
 * it, send it as the mailbox (Gmail API, or the Tech portal SMTP sender for an
 * SMTP mailbox) and keep a row of it, sent or not, so the logs show every
 * attempt and the reason for each one that did not go.
 */

/** The search phrase the receiving mailbox looks for: the settings tag and this mail's own code. */
export const trackingPhrase = (tag: string, code: string) => `${tag} ${code}`;

/** The body as sent: the AI's text, then the tracking phrase on its own line. */
export const withFooter = (body: string, tag: string, code: string) => `${body}\n\n${trackingPhrase(tag, code)}`;

/** Plain text as minimal HTML for the SMTP path: escaped, line breaks kept. */
export const textToHtml = (text: string) => `<div>${escapeHtml(text).split('\n').join('<br>')}</div>`;

export function pickOne<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);

async function deliver(sender: IWarmupMailbox, toEmail: string, subject: string, bodyText: string): Promise<string> {
  if (sender.kind === 'GMAIL') {
    const token = await accessTokenFor(String(sender._id));
    await sendNewMessage(token, { fromEmail: sender.email, toEmail, subject, bodyText });
    return '';
  }
  const result = await sendHtmlEmail({
    to: toEmail,
    subject,
    html: textToHtml(bodyText),
    provider_id: sender.provider_id || null,
    category: 'transactional',
    source: 'SERVER',
    source_detail: 'email-warmup',
    log_html: false,
  });
  return result.skipped ? result.reason || 'The SMTP sender refused the mail.' : '';
}

/**
 * Send one new warm-up mail from `sender` to a random other mailbox of the
 * pool. Never throws: every outcome is a row (SENT, FAILED or SKIPPED).
 */
export async function sendOne(sender: IWarmupMailbox, receivers: readonly IWarmupMailbox[], settings: IWarmupSettings, now = new Date()): Promise<IWarmupMessage> {
  const receiver = pickOne(receivers);
  const code = newTag();
  const base = {
    kind: 'SEND' as const,
    from_mailbox: sender._id,
    from_email: sender.email,
    to_mailbox: receiver._id,
    to_email: receiver.email,
    tag: settings.tag,
    code,
    sent_at: now,
  };
  const language = pickOne(settings.languages) as WarmupLanguage;
  const mail = await composeNewMail(sender.email, receiver.email, language);
  if (!mail.ok) {
    return WarmupMessageModel.create({ ...base, status: 'SKIPPED', error: mail.reason, placement: 'NOT_FOUND' });
  }
  try {
    const error = await deliver(sender, receiver.email, mail.subject, withFooter(mail.body, settings.tag, code));
    if (error) return WarmupMessageModel.create({ ...base, subject: mail.subject, status: 'FAILED', error, placement: 'NOT_FOUND' });
    return WarmupMessageModel.create({ ...base, subject: mail.subject, status: 'SENT' });
  } catch (error) {
    return WarmupMessageModel.create({ ...base, subject: mail.subject, status: 'FAILED', error: reasonOf(error), placement: 'NOT_FOUND' });
  }
}
