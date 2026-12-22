import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import type { WarmupLanguage } from './warmup.constants';

/**
 * The AI writer of the warm-up pool. Every mail and every reply is written
 * fresh, so no two warm-up mails share a body: identical text across many
 * mailboxes is exactly what spam filters learn to catch.
 *
 * The prompts live in the AI Library (email_warmup.*, editable in the AI
 * portal) and follow what the warm-up vendors do: short, plain, personal mail
 * between colleagues; no links, no images, no sales words, no attachments. The tag the pool finds the mail by is added by the sender, not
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

type WarmupTask = 'communications.warmup_compose' | 'communications.warmup_reply';

async function ask(task: WarmupTask, promptKey: string, vars: Record<string, string>, detail: string): Promise<ComposeResult> {
  const [system, user] = await Promise.all([resolvePrompt(promptKey), resolvePrompt(`${promptKey}.user`, vars)]);
  const res = await openaiChat({
    task,
    detail,
    model: system.model,
    json: true,
    temperature: 0.9,
    messages: [
      { role: 'system', content: system.content },
      { role: 'user', content: user.content },
    ],
  });
  if (!res.ok) return { ok: false, reason: res.message };
  return parseComposed(res.content);
}

/** A new mail from one pool mailbox to another. */
export function composeNewMail(fromEmail: string, toEmail: string, language: WarmupLanguage): Promise<ComposeResult> {
  const vars = {
    language_note: LANGUAGE_NOTE[language],
    from_name: firstNameOf(fromEmail) || 'a colleague',
    to_name: firstNameOf(toEmail) || 'a colleague',
  };
  return ask('communications.warmup_compose', 'email_warmup.compose', vars, `${fromEmail} -> ${toEmail}`);
}

/** A reply in the same thread to a warm-up mail the mailbox received. */
export function composeReply(replierEmail: string, original: ComposedMail, language: WarmupLanguage): Promise<ComposeResult> {
  const vars = {
    language_note: LANGUAGE_NOTE[language],
    replier_name: firstNameOf(replierEmail) || 'a colleague',
    subject: original.subject.slice(0, MAX_SUBJECT),
    body: original.body.slice(0, MAX_BODY),
  };
  return ask('communications.warmup_reply', 'email_warmup.reply', vars, `reply by ${replierEmail}`);
}
