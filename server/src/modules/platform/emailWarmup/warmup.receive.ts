import { randomInt } from 'node:crypto';
import { logs } from '@observability/log';
import { getMessage, sendReply } from '@modules/platform/mailAutomation/gmail.api';
import { composeReply, firstNameOf } from './warmup.compose';
import { NOT_FOUND_AFTER_MS, type WarmupLanguage } from './warmup.constants';
import { ensureLabel, getMessageMeta, modifyLabels, placementOf, searchMessageIds, type FoundMessage } from './warmup.gmail';
import { WarmupMessageModel, type IWarmupMailbox, type IWarmupMessage, type IWarmupSettings } from './warmup.model';
import { pickOne, trackingPhrase, withFooter } from './warmup.send';
import { newTag } from './warmup.settings';
import { accessTokenFor } from './warmup.tokens';

/**
 * The receiving side of the pool, run for each connected Gmail mailbox: find
 * the warm-up mail sent to it, wherever Gmail filed it, note where that was,
 * then do what a person who wanted the mail would do: open it, take it out of
 * Spam or Promotions, mark it important, and now and then answer it. Each of
 * those is a signal Gmail reads as "this sender is wanted".
 *
 * Found mail is then moved under the warm-up label and out of the inbox, so a
 * person using the mailbox does not see the pool's traffic.
 */

/** Mail looked for per mailbox per run; the rest waits for the next run. */
const BATCH = 25;

export interface ReceiveOutcome {
  found: number;
  missing: number;
  replied: number;
  failed: number;
}

/** Whether this mail gets a reply: SEND mail only, from a Gmail sender (an SMTP sender has no inbox here), at the reply rate. */
export function shouldReply(row: IWarmupMessage, sender: IWarmupMailbox | undefined, replyRate: number): boolean {
  if (row.kind !== 'SEND' || sender?.kind !== 'GMAIL') return false;
  return randomInt(100) < replyRate;
}

async function reply(token: string, receiver: IWarmupMailbox, row: IWarmupMessage, meta: FoundMessage, settings: IWarmupSettings, now: Date): Promise<boolean> {
  const original = await getMessage(token, meta.id);
  const language = pickOne(settings.languages) as WarmupLanguage;
  const written = await composeReply(receiver.email, { subject: original.subject, body: original.bodyText }, language);
  const base = {
    kind: 'REPLY' as const,
    from_mailbox: receiver._id,
    from_email: receiver.email,
    to_mailbox: row.from_mailbox,
    to_email: row.from_email,
    subject: original.subject,
    tag: settings.tag,
    code: newTag(),
    sent_at: now,
  };
  if (!written.ok) {
    await WarmupMessageModel.create({ ...base, status: 'SKIPPED', error: written.reason, placement: 'NOT_FOUND' });
    return false;
  }
  await sendReply(token, {
    fromEmail: receiver.email,
    fromName: firstNameOf(receiver.email),
    toEmail: row.from_email,
    subject: original.subject,
    bodyText: withFooter(written.body, settings.tag, base.code),
    threadId: meta.threadId,
    inReplyTo: meta.messageIdHeader,
    references: meta.referencesHeader,
    autoReply: false,
  });
  await WarmupMessageModel.create({ ...base, status: 'SENT' });
  return true;
}

async function handleOne(
  token: string,
  labelId: string,
  receiver: IWarmupMailbox,
  row: IWarmupMessage,
  ctx: { settings: IWarmupSettings; senders: Map<string, IWarmupMailbox>; now: Date }
): Promise<'found' | 'missing' | 'waiting' | 'replied'> {
  const [id] = await searchMessageIds(token, `"${trackingPhrase(row.tag, row.code)}"`, 1);
  if (!id) {
    if (ctx.now.getTime() - row.sent_at.getTime() < NOT_FOUND_AFTER_MS) return 'waiting';
    await WarmupMessageModel.updateOne({ _id: row._id }, { $set: { placement: 'NOT_FOUND', checked_at: ctx.now } });
    return 'missing';
  }
  const meta = await getMessageMeta(token, id);
  const placement = placementOf(meta.labelIds);
  await modifyLabels(token, id, [labelId, 'IMPORTANT'], ['UNREAD', 'SPAM', 'INBOX', 'CATEGORY_PROMOTIONS']);
  await WarmupMessageModel.updateOne(
    { _id: row._id },
    { $set: { gmail_id: id, thread_id: meta.threadId, placement, opened: true, rescued: placement === 'SPAM', important: true, checked_at: ctx.now } }
  );
  const rate = receiver.reply_rate ?? ctx.settings.reply_rate;
  if (!shouldReply(row, ctx.senders.get(String(row.from_mailbox)), rate)) return 'found';
  const replied = await reply(token, receiver, row, meta, ctx.settings, ctx.now);
  if (replied) await WarmupMessageModel.updateOne({ _id: row._id }, { $set: { replied: true } });
  return replied ? 'replied' : 'found';
}

/**
 * Look for this mailbox's pending warm-up mail. A refused token stops the
 * mailbox (accessTokenFor has already marked it ERROR); one failing message
 * is logged and the rest carry on.
 */
export async function receiveFor(receiver: IWarmupMailbox, settings: IWarmupSettings, senders: Map<string, IWarmupMailbox>, now = new Date()): Promise<ReceiveOutcome> {
  const outcome: ReceiveOutcome = { found: 0, missing: 0, replied: 0, failed: 0 };
  const pending = await WarmupMessageModel.find({ to_mailbox: receiver._id, status: 'SENT', placement: 'PENDING' })
    .sort({ sent_at: 1 })
    .limit(BATCH)
    .lean<IWarmupMessage[]>();
  if (pending.length === 0) return outcome;
  const token = await accessTokenFor(String(receiver._id));
  const labelId = await ensureLabel(token, settings.label_name);
  for (const row of pending) {
    try {
      const result = await handleOne(token, labelId, receiver, row, { settings, senders, now });
      if (result === 'missing') outcome.missing += 1;
      else if (result !== 'waiting') outcome.found += 1;
      if (result === 'replied') outcome.replied += 1;
    } catch (error) {
      outcome.failed += 1;
      logs.server.warn('email-warmup', 'receive-failed', { mailbox: receiver.email, message: String(row._id), reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return outcome;
}
