import { AisensyApiLogModel, AisensyWebhookLogModel } from '@modules/platform/aisensy/aisensy.logs.model';
import { CAMPAIGN_SEND } from '@modules/platform/aisensy/aisensy.logs.ops';

/**
 * What AiSensy said about one message, from the logs it already keeps (both
 * redacted, 180 days): the webhook posts that named it, and the API calls that
 * carried its id. `provider_response` is AiSensy's own answer to the send, as
 * stored — empty when that call was never logged (older than the log, or not
 * an AiSensy send).
 */

const TRAIL_LIMIT = 50;

export interface TrailWebhook {
  id: string;
  at: string;
  event: string;
  result: string;
  processing_status: string;
  delivery_state: string;
  receipt_status: string;
  failure_code: string;
  failure_reason: string;
  error: string;
  replay_count: number;
}

export interface TrailApiCall {
  id: string;
  at: string;
  operation: string;
  status_code: number | null;
  ok: boolean;
  error: string;
  duration_ms: number;
}

export interface ProviderTrail {
  webhook_events: TrailWebhook[];
  api_calls: TrailApiCall[];
  provider_response: string;
}

export const EMPTY_TRAIL: ProviderTrail = {
  webhook_events: [],
  api_calls: [],
  provider_response: '',
};

export async function providerTrail(messageId: string | null | undefined, wamid: string | null | undefined): Promise<ProviderTrail> {
  const ids = [messageId, wamid].map((id) => (id ?? '').trim()).filter(Boolean);
  if (!ids.length) return EMPTY_TRAIL;
  const [hooks, calls] = await Promise.all([
    AisensyWebhookLogModel.find({
      $or: [{ message_id: { $in: ids } }, { wamid: { $in: ids } }],
    })
      .sort({ at: 1 })
      .limit(TRAIL_LIMIT)
      .lean(),
    AisensyApiLogModel.find({ message_id: { $in: ids } })
      .sort({ at: 1 })
      .limit(TRAIL_LIMIT)
      .lean(),
  ]);
  const send = calls.find((call) => call.operation === CAMPAIGN_SEND);
  return {
    webhook_events: hooks.map((hook) => ({
      id: String(hook._id),
      at: hook.at.toISOString(),
      event: hook.event,
      result: hook.result,
      processing_status: hook.processing_status ?? '',
      delivery_state: hook.delivery_state ?? '',
      receipt_status: hook.receipt_status ?? '',
      failure_code: hook.failure_code ?? '',
      failure_reason: hook.failure_reason ?? '',
      error: hook.error ?? '',
      replay_count: hook.replay_count ?? 0,
    })),
    api_calls: calls.map((call) => ({
      id: String(call._id),
      at: call.at.toISOString(),
      operation: call.operation,
      status_code: call.status_code ?? null,
      ok: call.ok,
      error: call.error ?? '',
      duration_ms: call.duration_ms ?? 0,
    })),
    provider_response: send?.response_body ?? '',
  };
}
