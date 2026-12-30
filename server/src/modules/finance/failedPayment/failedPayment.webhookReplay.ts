import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { alertStaff } from '@services/notify/staffAlert';
import { applyRazorpayEvent } from './failedPayment.webhookEvents';
import { RazorpayWebhookEventModel, type IRazorpayWebhookEvent } from './razorpayWebhookEvent.model';

/**
 * Razorpay webhook deliveries we took and then could not apply.
 *
 * A recorded delivery is answered 200, so Razorpay never sends it again: a
 * database hiccup at that moment left a refund's end, or a failed payment,
 * unapplied for good. This sweep applies such a delivery again from its stored
 * summary, which holds every field the handlers read and nothing about the
 * buyer. Every handler is idempotent, so one that did half its work is safe to
 * run again. After MAX_REPLAYS Finance is told once and it is left alone.
 */

const MINUTE_MS = 60_000;
const SWEEP_INTERVAL_MS = 5 * MINUTE_MS;
const FIRST_SWEEP_DELAY_MS = 4 * MINUTE_MS;
/** Younger than this, the delivery may still be on its first run. */
const REPLAY_AFTER_MS = 5 * MINUTE_MS;
export const MAX_REPLAYS = 10;
const BATCH_LIMIT = 50;

/** Apply one recorded delivery and keep how it went. Answers whether it is done; never throws. */
export async function applyDelivery(body: Record<string, unknown>, eventId: string): Promise<boolean> {
  try {
    const outcome = await applyRazorpayEvent(body, eventId);
    await RazorpayWebhookEventModel.updateOne({ event_id: eventId }, { $set: { processed_at: new Date(), outcome, error: '' } });
    return true;
  } catch (error) {
    logs.server.error('razorpay', 'webhook', { error, event_id: eventId, event: body.event });
    const message = error instanceof Error ? error.message : String(error);
    await RazorpayWebhookEventModel.updateOne({ event_id: eventId }, { $set: { error: message.slice(0, 1000) } }).catch(
      (saveError: unknown) => logs.server.warn('razorpay', 'webhook', { error: saveError, event_id: eventId })
    );
    return false;
  }
}

/** The delivery as the handlers read it, from what was kept of it. The reverse of `summarize`. Pure. */
export function bodyFromSummary({ event, summary }: Pick<IRazorpayWebhookEvent, 'event' | 'summary'>): Record<string, unknown> {
  const { payment_id, order_id, status, amount, refund_id, refund_receipt } = summary;
  const { error_code, error_description, error_reason, error_source, error_step } = summary;
  return {
    event,
    payload: {
      payment: { entity: { id: payment_id, order_id, status, amount, error_code, error_description, error_reason, error_source, error_step } },
      refund: { entity: { id: refund_id, receipt: refund_receipt, payment_id, status, amount } },
    },
  };
}

async function replayOne(delivery: Pick<IRazorpayWebhookEvent, 'event_id' | 'event' | 'summary' | 'replays'>): Promise<boolean> {
  // Counted before the run, so a delivery that kills the process still uses up its tries.
  await RazorpayWebhookEventModel.updateOne({ event_id: delivery.event_id }, { $inc: { replays: 1 } });
  if (await applyDelivery(bodyFromSummary(delivery), delivery.event_id)) return true;
  if (delivery.replays + 1 >= MAX_REPLAYS) {
    await alertStaff({
      desk: 'FINANCE',
      title: `Razorpay update could not be applied: ${delivery.event}`,
      lines: [
        `Razorpay payment: ${delivery.summary.payment_id || '-'}`,
        `Razorpay refund: ${delivery.summary.refund_id || '-'}`,
        'Check this payment in Finance › Payment Trace.',
      ],
    });
  }
  return false;
}

/** One sweep: apply again what failed, oldest first. Returns how many went through. */
export async function sweepFailedDeliveries(now = Date.now()): Promise<number> {
  // Full documents, not lean: an empty summary is not stored, and only the model fills it back in.
  const waiting = await RazorpayWebhookEventModel.find({
    processed_at: null,
    received_at: { $lt: new Date(now - REPLAY_AFTER_MS) },
    // `$not: $gte`, because a delivery kept before replays existed has no such field.
    replays: { $not: { $gte: MAX_REPLAYS } },
  })
    .sort({ received_at: 1 })
    .limit(BATCH_LIMIT);
  let applied = 0;
  for (const delivery of waiting) {
    if (await replayOne(delivery)) applied += 1;
  }
  return applied;
}

/** Start the replay sweep (no-op under NODE_ENV=test). */
export function startRazorpayWebhookReplay(): void {
  startClusterJob({
    component: 'razorpay-webhook-replay',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: () => sweepFailedDeliveries(),
  });
}
