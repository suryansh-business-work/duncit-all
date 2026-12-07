import { createHmac } from 'node:crypto';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { isFetchable } from '@utils/open-graph';
import { openToken } from '@modules/crm/marketing/social/social.tokens';
import { sendOpenWaMessage } from '@modules/ai/automation/bot/bot.send';
import {
  BACKOFF_BASE_MS,
  BACKOFF_CAP_MS,
  CALLBACK_TIMEOUT_MS,
  EVENT_HEADER,
  IDEMPOTENCY_HEADER,
  MAX_DELIVERY_ATTEMPTS,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
} from './onboardingIntegration.constants';
import {
  OnboardingCallbackHookModel,
  OnboardingDeliveryModel,
  OnboardingIntegrationModel,
  type DeliveryAttempt,
  type IOnboardingDelivery,
} from './onboardingIntegration.model';
import { logIntegration } from './onboardingLog';

/**
 * Sends what `onboardingEvents` queued: a signed POST to a partner's callback
 * hook, or a WhatsApp message through OpenWA. Every attempt is recorded on the
 * delivery and in the Integration Logs. A failure is retried with exponential
 * backoff; after the last attempt the delivery is dead-lettered (DEAD) and
 * waits for a person to retry it from the portal.
 */

const SWEEP_INTERVAL_MS = 60_000;
const SWEEP_FIRST_DELAY_MS = 90_000;
const SWEEP_BATCH = 25;
/** While one worker holds a delivery, no other sweep picks it up. */
const LEASE_MS = 2 * 60_000;
export const BOT_SENDER_NAME = 'Onboarding';

/** 1 min, 2 min, 4 min … never longer than the cap. Pure. */
export function backoffMs(attempt: number): number {
  return Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, attempt - 1), BACKOFF_CAP_MS);
}

/** `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">` — the receiver recomputes it. Pure. */
export function signBody(secret: string, timestamp: number, body: string): string {
  const mac = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

interface AttemptOutcome {
  ok: boolean;
  status_code: number | null;
  error: string;
}

/** A callback URL is https, public by name AND by address, with no credentials in it. */
export async function assertCallbackUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Enter a full https:// address');
  }
  if (url.protocol !== 'https:') throw new Error('Callback addresses must use https://');
  if (!(await isFetchable(url))) throw new Error('That address is not a public host this server may call');
  return url;
}

async function postWebhook(delivery: IOnboardingDelivery): Promise<AttemptOutcome> {
  const hook = delivery.hook_id ? await OnboardingCallbackHookModel.findById(delivery.hook_id).lean() : null;
  if (!hook) return { ok: false, status_code: null, error: 'The callback hook was deleted' };
  if (!hook.enabled && !delivery.test) return { ok: false, status_code: null, error: 'The callback hook is switched off' };
  const url = await assertCallbackUrl(hook.url);
  const body = JSON.stringify(delivery.payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(CALLBACK_TIMEOUT_MS),
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Duncit-Onboarding-Callbacks/1.0',
      [EVENT_HEADER]: delivery.event,
      [IDEMPOTENCY_HEADER]: delivery.idempotency_key,
      [TIMESTAMP_HEADER]: String(timestamp),
      [SIGNATURE_HEADER]: signBody(openToken(hook.secret_sealed), timestamp, body),
    },
    body,
  });
  await res.body?.cancel().catch(() => undefined);
  if (res.status >= 200 && res.status < 300) return { ok: true, status_code: res.status, error: '' };
  return { ok: false, status_code: res.status, error: `The endpoint answered HTTP ${res.status}` };
}

async function sendOpenWa(delivery: IOnboardingDelivery): Promise<AttemptOutcome> {
  const integration = await OnboardingIntegrationModel.findOne({ key: 'OPENWA' }).select('enabled').lean();
  if (integration && !integration.enabled) return { ok: false, status_code: null, error: 'The OpenWA integration is switched off' };
  const { account, phone, text } = delivery.payload as { account?: string; phone?: string; text?: string };
  if (!phone || !text) return { ok: false, status_code: null, error: 'No WhatsApp number or message to send' };
  await sendOpenWaMessage(account ?? '', phone, { kind: 'TEXT', text }, BOT_SENDER_NAME);
  return { ok: true, status_code: null, error: '' };
}

async function attemptOnce(delivery: IOnboardingDelivery): Promise<AttemptOutcome> {
  try {
    return delivery.channel === 'WEBHOOK' ? await postWebhook(delivery) : await sendOpenWa(delivery);
  } catch (error) {
    return { ok: false, status_code: null, error: error instanceof Error ? error.message : String(error) };
  }
}

async function noteHealth(delivery: IOnboardingDelivery, outcome: AttemptOutcome): Promise<void> {
  const at = new Date();
  const stamp = outcome.ok ? { last_success_at: at } : { last_failure_at: at };
  if (delivery.channel === 'WEBHOOK' && delivery.hook_id) {
    await OnboardingCallbackHookModel.updateOne({ _id: delivery.hook_id }, { $set: stamp });
    return;
  }
  await OnboardingIntegrationModel.updateOne(
    { key: 'OPENWA' },
    { $set: outcome.ok ? stamp : { ...stamp, last_error: outcome.error.slice(0, 300) } }
  );
}

/** One attempt of one delivery, then the row moves on: done, retry later, or dead. */
export async function runDelivery(delivery: IOnboardingDelivery): Promise<IOnboardingDelivery | null> {
  const started = Date.now();
  const outcome = await attemptOnce(delivery);
  const attempts = delivery.attempts + 1;
  const attempt: DeliveryAttempt = { at: new Date(), ok: outcome.ok, status_code: outcome.status_code, duration_ms: Date.now() - started, error: outcome.error };
  const dead = !outcome.ok && attempts >= MAX_DELIVERY_ATTEMPTS;
  let status: IOnboardingDelivery['status'] = 'FAILED';
  if (outcome.ok) status = 'SUCCESS';
  else if (dead) status = 'DEAD';
  else if (!delivery.test) status = 'PENDING';
  const next = status === 'PENDING' ? new Date(Date.now() + backoffMs(attempts)) : null;
  const saved = await OnboardingDeliveryModel.findByIdAndUpdate(
    delivery._id,
    { $set: { status, attempts, next_attempt_at: next, last_error: outcome.error }, $push: { history: { $each: [attempt], $slice: -20 } } },
    { new: true }
  ).lean();
  await noteHealth(delivery, outcome).catch((error) => logs.server.warn('onboarding-integration', 'health', { error }));
  let logStatus: 'SUCCESS' | 'RETRYING' | 'FAILED' = 'FAILED';
  if (outcome.ok) logStatus = 'SUCCESS';
  else if (status === 'PENDING') logStatus = 'RETRYING';
  await logIntegration({
    kind: delivery.channel === 'WEBHOOK' ? 'CALLBACK' : 'WHATSAPP_OUT',
    status: logStatus,
    integration: delivery.channel === 'WEBHOOK' ? 'CALLBACK_HOOK' : 'OPENWA',
    event_type: delivery.event,
    correlation_id: delivery.correlation_id,
    meeting_id: delivery.meeting_id ? String(delivery.meeting_id) : '',
    request_no: String((delivery.payload as { request_no?: unknown }).request_no ?? ''),
    duration_ms: attempt.duration_ms,
    retry_count: attempts - 1,
    error: outcome.error,
    summary: dead ? 'Dead-lettered after the last retry' : `Attempt ${attempts}`,
    request: delivery.channel === 'WEBHOOK' ? delivery.payload : { phone: (delivery.payload as { phone?: string }).phone },
    response: { status_code: outcome.status_code },
    delivery_id: delivery._id,
  });
  return saved;
}

/**
 * Take a due delivery for this worker. The lease moves `next_attempt_at` ahead,
 * so a second sweep (another instance, an overlapping tick) skips it.
 */
async function lease(now: Date): Promise<IOnboardingDelivery | null> {
  return OnboardingDeliveryModel.findOneAndUpdate(
    { status: 'PENDING', next_attempt_at: { $lte: now } },
    { $set: { next_attempt_at: new Date(now.getTime() + LEASE_MS) } },
    { sort: { next_attempt_at: 1 }, new: true }
  ).lean();
}

/** One sweep: every due delivery, one at a time, up to a batch. */
export async function sweepDeliveries(now = new Date()): Promise<number> {
  let sent = 0;
  for (let i = 0; i < SWEEP_BATCH; i += 1) {
    // eslint-disable-next-line no-await-in-loop -- leases are taken one at a time on purpose
    const due = await lease(now);
    if (!due) break;
    // eslint-disable-next-line no-await-in-loop -- one send at a time keeps the OpenWA number under its rate
    await runDelivery(due);
    sent += 1;
  }
  return sent;
}

/** A person retries a failed or dead-lettered delivery now. */
export async function retryDelivery(id: string): Promise<IOnboardingDelivery> {
  if (!Types.ObjectId.isValid(id)) throw new Error('Unknown delivery');
  const row = await OnboardingDeliveryModel.findOneAndUpdate(
    { _id: new Types.ObjectId(id), status: { $in: ['FAILED', 'DEAD'] } },
    { $set: { status: 'PENDING', next_attempt_at: new Date(Date.now() + LEASE_MS) } },
    { new: true }
  ).lean();
  if (!row) throw new Error('Only a failed or dead-lettered delivery can be retried');
  const saved = await runDelivery(row);
  return saved ?? row;
}

/** Start the retry loop on the scheduler leader. A no-op under NODE_ENV=test. */
export function startOnboardingDeliveryScheduler(): () => void {
  return startClusterJob({
    component: 'onboarding-deliveries',
    operation: 'sweep',
    firstDelayMs: SWEEP_FIRST_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: () =>
      sweepDeliveries()
        .then(() => undefined)
        .catch((error) => logs.server.error('onboarding-deliveries', 'sweep', { error })),
  });
}
