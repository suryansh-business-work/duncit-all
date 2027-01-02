/**
 * The words about a booking request's deadline: by when the venue must answer
 * and how long is left, in the reader's own language. Email, WhatsApp and the
 * phone push all read these, so they can never name different times.
 */
import { emailTranslationVars, recipientLocale } from '@services/email/email-i18n';
import { appDateTime } from '@utils/app-time';

export type Translate = (key: string) => string;

/** The reader's own wording for a key, the English fallback beneath it. */
export async function translatorFor(email: string): Promise<Translate> {
  const vars = await emailTranslationVars(await recipientLocale(email));
  return (key) => vars?.[`t:${key}`] ?? key;
}

/** `{name}` placeholders filled from `values`. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replaceAll(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ''));

const MINUTE_MS = 60_000;

/** "2 h 54 min", "24 h" or "9 min" — never less than one minute while it is still open. */
export function timeLeftText(t: Translate, deadline: Date, now = new Date()): string {
  const total = Math.max(1, Math.round((deadline.getTime() - now.getTime()) / MINUTE_MS));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return fill(t('email.venueRequest.minutes'), { minutes });
  if (minutes === 0) return fill(t('email.venueRequest.hours'), { hours });
  return fill(t('email.venueRequest.hoursMinutes'), { hours, minutes });
}

/** When a request cancels itself unanswered: the offer's answer time, else the slot's start. */
export const requestDeadline = (slot: { start_at: Date; offer?: { expires_at?: Date | null } | null }) =>
  new Date(slot.offer?.expires_at ?? slot.start_at);

/**
 * A deadline sentence from one of the `email.venueRequest.*` templates, filled
 * with `{answerBy}`, `{left}` and whatever else the template names.
 */
export const deadlineText = (
  t: Translate,
  key: string,
  deadline: Date,
  values: Record<string, string> = {},
  now = new Date()
) =>
  fill(t(`email.venueRequest.${key}`), {
    ...values,
    answerBy: appDateTime(deadline),
    left: timeLeftText(t, deadline, now),
  });
