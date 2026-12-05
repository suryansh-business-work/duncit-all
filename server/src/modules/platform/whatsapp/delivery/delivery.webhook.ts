import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { AisensyWebhookLogModel, type AisensyWebhookLogDoc, type WebhookProcessingStatus } from '@modules/platform/aisensy/aisensy.logs.model';
import { applyReceipt, type ApplyResult } from './delivery.apply';
import type { DeliverySource } from './delivery.fields';
import { stateFromProviderWord } from './delivery.lifecycle';
import { parseDeliveryReceipt, type DeliveryReceipt } from './delivery.receipt';

/**
 * Processing one delivery receipt AiSensy posted, and processing it again.
 *
 * The router answers AiSensy at once and files the post (the webhook log, see
 * `aisensy.logs.service`); this then writes the receipt onto its message and
 * stamps the log row with what happened — so "did the receipt arrive, and did
 * it land" is one row in the console. A receipt is stored as it was read
 * (state, ids, failure), so a replay never depends on the payload, which is
 * redacted and cut to 8 KB.
 *
 * Replaying is always safe: `applyReceipt` is idempotent and never moves a
 * message backwards, and nothing here sends a message.
 */

const ERROR_MAX = 500;

function statusOf(result: ApplyResult): WebhookProcessingStatus {
  if (result.matched === 'NONE') return 'UNMATCHED';
  return result.changed ? 'PROCESSED' : 'DUPLICATE';
}

/** The receipt's own fields, as the log row keeps them. */
function receiptFields(receipt: DeliveryReceipt) {
  return {
    message_id: receipt.message_id,
    receipt_status: receipt.provider_status,
    receipt_at: receipt.at,
    wamid: receipt.wamid,
    failure_code: receipt.failure_code,
    failure_reason: receipt.failure_reason.slice(0, 1000),
    event_id: receipt.event_id,
  };
}

/** Write a receipt onto its message and stamp the log row with the outcome. Never throws. */
export async function processReceipt(receipt: DeliveryReceipt, webhookId: string | null, source: DeliverySource = 'WEBHOOK'): Promise<WebhookProcessingStatus> {
  const startedAt = Date.now();
  let status: WebhookProcessingStatus;
  let set: Record<string, unknown>;
  try {
    const result = await applyReceipt(receipt, {
      source,
      webhook_id: webhookId ?? '',
    });
    status = statusOf(result);
    set = {
      matched_kind: result.matched === 'NONE' ? '' : result.matched,
      matched_id: result.id,
      delivery_state: result.state ?? '',
      error: '',
    };
  } catch (error) {
    status = 'FAILED';
    set = {
      error: (error instanceof Error ? error.message : 'Processing failed').slice(0, ERROR_MAX),
    };
    logs.server.error('whatsapp', 'deliveryReceipt', {
      error,
      message_id: receipt.message_id,
    });
  }
  if (webhookId) {
    await AisensyWebhookLogModel.updateOne(
      { _id: webhookId },
      {
        $set: {
          ...receiptFields(receipt),
          ...set,
          processing_status: status,
          processed_at: new Date(),
          processing_ms: Date.now() - startedAt,
        },
      }
    ).catch((error: unknown) => logs.server.error('whatsapp', 'deliveryReceiptLog', { error, webhookId }));
  }
  return status;
}

/** Mark a freshly filed post as a receipt waiting to be processed, so a crash mid-way leaves it findable. */
export async function markReceived(webhookId: string, receipt: DeliveryReceipt): Promise<void> {
  await AisensyWebhookLogModel.updateOne({ _id: webhookId }, { $set: { ...receiptFields(receipt), processing_status: 'RECEIVED' } }).catch((error: unknown) =>
    logs.server.error('whatsapp', 'deliveryReceiptLog', { error, webhookId })
  );
}

/** The receipt a stored row holds: its own fields when it was read as one, else its payload read again. */
export function receiptOfRow(
  row: Pick<AisensyWebhookLogDoc, 'receipt_status' | 'message_id' | 'wamid' | 'receipt_at' | 'failure_code' | 'failure_reason' | 'event_id' | 'payload'>
): DeliveryReceipt | null {
  const word = row.receipt_status ?? '';
  const state = stateFromProviderWord(word);
  if (state && row.message_id) {
    return {
      message_id: row.message_id,
      wamid: row.wamid ?? '',
      state,
      provider_status: word,
      at: row.receipt_at ?? null,
      failure_code: row.failure_code ?? '',
      failure_reason: row.failure_reason ?? '',
      event_id: row.event_id ?? '',
    };
  }
  // A post filed as "ignored" by an older reading may hold a receipt a newer one understands.
  try {
    return parseDeliveryReceipt(JSON.parse(row.payload || 'null'));
  } catch {
    return null;
  }
}

/** Process a filed post again. Refused when it holds no receipt; safe to repeat. */
export async function replayWebhook(id: string): Promise<AisensyWebhookLogDoc> {
  const row = await AisensyWebhookLogModel.findById(id).lean<AisensyWebhookLogDoc>();
  if (!row) throw new GraphQLError('That webhook post is not in the log (rows are kept 180 days)', { extensions: { code: 'NOT_FOUND' } });
  if (row.result !== 'ACCEPTED')
    throw new GraphQLError('A refused post was never read, so there is nothing to replay', { extensions: { code: 'BAD_USER_INPUT' } });
  const receipt = receiptOfRow(row);
  if (!receipt)
    throw new GraphQLError('This post holds no delivery receipt to process', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  await AisensyWebhookLogModel.updateOne(
    { _id: row._id },
    {
      $inc: { replay_count: 1 },
      $set: { event: `receipt.${receipt.state.toLowerCase()}` },
    }
  );
  await processReceipt(receipt, String(row._id), 'REPLAY');
  const fresh = await AisensyWebhookLogModel.findById(id).lean<AisensyWebhookLogDoc>();
  return fresh ?? row;
}
