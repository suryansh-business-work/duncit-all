import { logs } from '@observability/log';
import { enqueue, startWorker } from '@config/queue';
import { whatsappService, type WaSendInput, type WaSendOutcome } from '@modules/platform/whatsapp/whatsapp.service';
import { applyVars } from '@modules/content/emailTemplate/emailTemplate.service';
import { sendEmail, type SendResult } from '@services/email/email.service';
import { currentEmailSource, withEmailSource } from '@modules/content/emailLog/emailLog.service';
import { EMAIL_BY_WA_EVENT } from '@services/email/catalogue';
import { EmailClaimModel } from '@modules/content/emailLog/emailClaim.model';

/**
 * ONE call for a domain event that reaches a person on both channels.
 *
 * Every scenario in `WA_EVENTS` was already wired at the moment it happens —
 * the pod filled, the slot decided, the payout approved — and every one of them
 * was WhatsApp-only. A person with no number, or one who never opted in, got
 * nothing at all; and WhatsApp is the channel that silently stops working when
 * somebody changes phone.
 *
 * The obvious way to add the email leg would be forty `sendEmail` calls beside
 * the forty `whatsappService.send` calls, each rebuilding the same values under
 * different names. That is the duplication rule 34 exists to stop, and it is
 * how the two channels end up disagreeing about what a pod is called.
 *
 * So the values are passed ONCE. The catalogue row for an event lists its email
 * variables in the SAME ORDER as the WhatsApp event's `params`, so the array a
 * call site already builds names itself:
 *
 *   params: [hostName, podTitle, date, time, podUrl, clubAdmin]
 *   vars:   { name, pod, date, time, pod_url, club_admin }
 *
 * Anything the email says that WhatsApp cannot — a deep link, an order number —
 * is passed as `vars` and merged on top.
 *
 * NEITHER LEG THROWS, and neither can stop the other. `whatsappService.send`
 * already returns its outcome as a value, and `sendEmail` files a row for every
 * outcome including the ones that never reached a mail server. A pod
 * cancellation moves money before it tells anybody, so a messaging failure must
 * not take the mutation down with it.
 */

export interface NotifyInput extends WaSendInput {
  /**
   * Where the email leg goes.
   *
   * Omitted falls back to `user.auth.email`, which most call sites already have
   * in hand — the account was loaded for the WhatsApp number. Two things to
   * know: the projection has to SELECT `auth.email` (a narrower one silently
   * yields no address, exactly as a missing `auth.phone` silently yields no
   * number), and a partner contact that is not a Duncit account has to pass the
   * address explicitly because there is no account to read it off.
   *
   * Blank on both sends WhatsApp only.
   */
  email?: string | null;
  /**
   * Email-only variables, merged over the ones derived from `params`. Use it
   * for anything the WhatsApp template has no placeholder for, and to override
   * a positional value the email wants to say differently.
   */
  vars?: Record<string, string>;
  /**
   * Channels the sender has switched off for this message (a host's own
   * "send WhatsApp / send email automatically" toggles). Absent sends both, as
   * every existing call site does.
   */
  skip?: { whatsapp?: boolean; email?: boolean };
}

export interface NotifyOutcome {
  wa: WaSendOutcome;
  /** Null when there was no address, or no email in the catalogue for it. */
  mail: SendResult | null;
}

/** Positional values, named by the catalogue row that mirrors this event. */
function varsFrom(
  keys: readonly string[],
  params: readonly (string | number | null | undefined)[]
): Record<string, string> {
  const out: Record<string, string> = {};
  keys.forEach((key, index) => {
    out[key] = String(params[index] ?? '');
  });
  return out;
}

/**
 * The email leg, or null when there is nothing to send.
 *
 * Guarded whole: a lookup or a render inside `sendEmail` can throw on a
 * database outage, and the WhatsApp message must still go out. The reason is
 * logged rather than swallowed — an email nobody received and nobody can
 * explain is the exact failure the email log was built for.
 */
/** The address on the account the WhatsApp leg was already given. */
const accountEmail = (user: Record<string, any> | null | undefined): string =>
  String(user?.auth?.email ?? '');

/** MongoServerError 11000 — the unique index rejected a second claim. */
const isDuplicate = (error: unknown) => (error as { code?: number })?.code === 11000;

/**
 * Claim this email's slot, keyed the same way as the WhatsApp leg's: the event,
 * the entity and the recipient. False when it was already sent. A send with no
 * entity is not deduplicated, exactly as before.
 */
async function claimMail(event: string, entityId: string, to: string): Promise<string | null | false> {
  if (!entityId) return null;
  const key = `${event}|${entityId}|${to.toLowerCase()}`;
  try {
    await EmailClaimModel.create({ key });
    return key;
  } catch (error) {
    if (isDuplicate(error)) return false;
    // A claim that cannot be written must not lose the email: send unguarded.
    logs.server.warn('notify', 'claim', { error, event });
    return null;
  }
}

async function releaseMail(key: string | null): Promise<void> {
  if (!key) return;
  await EmailClaimModel.deleteOne({ key }).catch((error) =>
    logs.server.warn('notify', 'release', { error, key })
  );
}

async function mailLeg(input: NotifyInput): Promise<SendResult | null> {
  const to = (input.email ?? accountEmail(input.user)).trim();
  if (!to) return null;
  const def = EMAIL_BY_WA_EVENT.get(input.event);
  if (!def) return null;
  const claim = await claimMail(input.event, String(input.entityId ?? '').trim(), to);
  if (claim === false) return null;

  const vars = {
    ...varsFrom(
      def.vars.map((variable) => variable.key),
      input.params
    ),
    ...input.vars,
  };
  try {
    const result = await sendEmail({
      to,
      // The STORED template's subject wins inside sendEmail; this is what a
      // disk-fallback render falls back to, and it carries `{{ }}` of its own,
      // so it is filled here rather than shipped with braces in it.
      subject: applyVars(def.subject, vars),
      template: def.slug,
      category: def.category,
      vars,
    });
    // Nothing delivered: give the slot back so a later trigger can try again.
    if (result.accepted.length === 0) await releaseMail(claim);
    return result;
  } catch (error) {
    await releaseMail(claim);
    logs.server.error('notify', 'mail', { error, event: input.event, template: def.slug });
    return null;
  }
}

/**
 * Send a domain event on both channels.
 *
 * The two run together rather than one after the other: they share no state,
 * and a slow SMTP handshake should not hold up a WhatsApp message about a pod
 * starting in an hour.
 */
export async function notifyEvent(input: NotifyInput): Promise<NotifyOutcome> {
  const { email, vars, skip, ...wa } = input;
  const [waOutcome, mail] = await Promise.all([
    skip?.whatsapp ? WA_SWITCHED_OFF : whatsappService.send(wa),
    skip?.email ? null : mailLeg({ ...wa, email, vars }),
  ]);
  return { wa: waOutcome, mail };
}

/** The WhatsApp leg's outcome when the sender switched that channel off. */
const WA_SWITCHED_OFF: WaSendOutcome = { status: 'SKIPPED', reason: 'Channel switched off by the sender', message_id: '' };

const NOTIFY_QUEUE = 'notify';

/** BullMQ runs jobs with no priority first, so a fan-out waits behind a single message. */
const BULK_PRIORITY = 10;

/** A queued message keeps the surface that caused it, for the email log. */
type NotifyJob = NotifyInput & { emailSource?: ReturnType<typeof currentEmailSource> };

/**
 * The only parts of the account the two legs read: the id the WhatsApp log is
 * filed under, the two numbers `destinationFor` chooses between, and the email
 * address. A job is stored in Redis, so the whole user document — password hash
 * included — must never travel with it.
 */
function recipientOf(user: NotifyInput['user']): NotifyInput['user'] {
  if (!user) return null;
  const pick = (source?: { number?: unknown; extension?: unknown } | null) =>
    source ? { number: source.number ?? null, extension: source.extension ?? null } : null;
  return {
    _id: user._id ? String(user._id) : null,
    auth: { email: user.auth?.email ?? null, phone: pick(user.auth?.phone) },
    communication: { whatsapp: pick(user.communication?.whatsapp) },
  };
}

/**
 * A fan-out, one recipient at a time — off the caller's path when it can be.
 *
 * With the job queue up, every recipient becomes a job and this returns as soon
 * as they are queued: a forty-attendee cancellation no longer holds its request
 * open for eighty provider calls. Without it (no REDIS_QUEUE_URL, or the queue
 * refused them) the sends run here, as they always did.
 *
 * Either way ONE message is in flight at a time, for the reason
 * `whatsappService.sendEach` gives: AiSensy rate-limits the campaign API. The
 * worker enforces that with a global concurrency of 1.
 */
export async function notifyEach(inputs: readonly NotifyInput[]): Promise<void> {
  const emailSource = currentEmailSource();
  const opts = inputs.length > 1 ? { priority: BULK_PRIORITY } : undefined;
  const jobs = inputs.map((input) => ({
    name: input.event,
    data: { ...input, user: recipientOf(input.user), emailSource },
    opts,
  }));
  if (await enqueue(NOTIFY_QUEUE, jobs)) return;
  for (const input of inputs) {
    // eslint-disable-next-line no-await-in-loop
    await notifyEvent(input);
  }
}

/**
 * One message the caller does not need the outcome of: queued, so the request
 * does not wait for AiSensy or SMTP, and sent inline when there is no queue.
 * A caller that reads what happened uses {@link notifyEvent}.
 */
export async function notifyLater(input: NotifyInput): Promise<void> {
  await notifyEach([input]);
}

function runNotifyJob({ emailSource, ...input }: NotifyJob): Promise<NotifyOutcome> {
  return withEmailSource(emailSource ?? currentEmailSource(), () => notifyEvent(input));
}

/** Consume the fan-out queue in this process (a no-op without REDIS_QUEUE_URL). */
export function startNotifyWorker(): void {
  startWorker<NotifyJob>(NOTIFY_QUEUE, (job) => runNotifyJob(job.data), { globalConcurrency: 1 });
}
