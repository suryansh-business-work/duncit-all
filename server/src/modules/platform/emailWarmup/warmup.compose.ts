import { openaiChat } from '@services/openai/openai.client';
import type { WarmupLanguage } from './warmup.constants';

/**
 * The AI writer of the warm-up pool. Every mail and every reply is written
 * fresh, so no two warm-up mails share a body: identical text across many
 * mailboxes is exactly what spam filters learn to catch.
 *
 * The rules in the prompt follow what the warm-up vendors do: short, plain,
 * personal mail between colleagues; no links, no images, no sales words, no
 * attachments. The tag the pool finds the mail by is added by the sender, not
 * the model, so a model that forgets it cannot lose a mail.
 */

export interface ComposedMail {
  subject: string;
  body: string;
}

export type ComposeResult = ({ ok: true } & ComposedMail) | { ok: false; reason: string };

const MAX_SUBJECT = 120;
const MAX_BODY = 1500;

const LANGUAGE_NOTE: Record<WarmupLanguage, string> = {
  en: 'Write in plain Indian English.',
  hinglish: 'Write in Hinglish: Hindi in Latin script mixed with English, the way colleagues in India text.',
  hi: 'Write in Hindi (Devanagari script).',
};

const RULES = [
  'You write short, natural emails between two colleagues at the same company.',
  'Topics: everyday work, a meeting, a plan for the week, a question about a document, thanks for help, a weekend plan, festivals, food, the weather.',
  'Never include links, email addresses, phone numbers, prices, discounts, offers or words like free, urgent, guarantee, click, buy or winner.',
  'Body: 2 to 5 short sentences and a one-word sign-off with a first name. Subject: 2 to 7 words, no emoji, no ALL CAPS.',
  'Answer only with JSON: {"subject": "...", "body": "..."}.',
].join(' ');

/** The first word of an address's local part, capitalised (ravi.k@… → Ravi); '' when there is none. */
export const firstNameOf = (email: string) => {
  const local = email.split('@')[0].split(/[._-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : '';
};

/** Read the model's JSON; anything without a usable subject and body is refused. */
export function parseComposed(content: string): ComposeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content || '{}');
  } catch {
    return { ok: false, reason: 'The AI answer was not valid JSON.' };
  }
  const { subject, body } = (parsed ?? {}) as { subject?: unknown; body?: unknown };
  if (typeof subject !== 'string' || typeof body !== 'string' || !subject.trim() || !body.trim()) {
    return { ok: false, reason: 'The AI answer had no subject or body.' };
  }
  return { ok: true, subject: subject.replaceAll(/[\r\n]+/g, ' ').trim().slice(0, MAX_SUBJECT), body: body.trim().slice(0, MAX_BODY) };
}

async function ask(task: 'communications.warmup_compose' | 'communications.warmup_reply', detail: string, user: string): Promise<ComposeResult> {
  const res = await openaiChat({
    task,
    detail,
    json: true,
    temperature: 0.9,
    messages: [
      { role: 'system', content: RULES },
      { role: 'user', content: user },
    ],
  });
  if (!res.ok) return { ok: false, reason: res.message };
  return parseComposed(res.content);
}

/** A new mail from one pool mailbox to another. */
export function composeNewMail(fromEmail: string, toEmail: string, language: WarmupLanguage): Promise<ComposeResult> {
  const user = [
    LANGUAGE_NOTE[language],
    `Write a new email from ${firstNameOf(fromEmail) || 'a colleague'} to ${firstNameOf(toEmail) || 'a colleague'}.`,
    'Pick a topic at random so it does not read like the last one.',
  ].join(' ');
  return ask('communications.warmup_compose', `${fromEmail} -> ${toEmail}`, user);
}

/** A reply in the same thread to a warm-up mail the mailbox received. */
export function composeReply(replierEmail: string, original: ComposedMail, language: WarmupLanguage): Promise<ComposeResult> {
  const user = [
    LANGUAGE_NOTE[language],
    `You are ${firstNameOf(replierEmail) || 'a colleague'}. Reply to this email briefly and warmly; keep the same subject.`,
    `Subject: ${original.subject.slice(0, MAX_SUBJECT)}`,
    `Email: ${original.body.slice(0, MAX_BODY)}`,
  ].join('\n');
  return ask('communications.warmup_reply', `reply by ${replierEmail}`, user);
}
