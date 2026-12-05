import { Schema, type Types } from 'mongoose';
import { DELIVERY_STATES, type DeliveryState } from './delivery.lifecycle';

/**
 * What a send row learns about its message after AiSensy took it, kept on the
 * row itself so the log, the drawer, the dashboard and the MCP tools all read
 * one answer.
 *
 * Every field is optional with a default, so rows written before this existed
 * read exactly as they did (their state is worked out from `status` alone, see
 * `delivery.lifecycle`) and no migration is needed.
 */

/** Where a delivery fact came from. */
export const DELIVERY_SOURCES = ['WEBHOOK', 'RECONCILE', 'REPLAY', 'SUBMIT', 'RETRY'] as const;
export type DeliverySource = (typeof DELIVERY_SOURCES)[number];

/** One thing heard about the message, in the order it was heard. */
export interface DeliveryEvent {
  state: DeliveryState;
  /** When the provider says it happened (or when it was heard, if it said nothing). */
  at: Date;
  source: DeliverySource;
  /** The provider's own word or failure text, cut short. */
  detail: string;
  /** The webhook log row it came from, when it came from one. */
  webhook_id: string;
}

/** How many events a row keeps — the newest win. */
export const MAX_DELIVERY_EVENTS = 50;

export interface DeliveryReceiptFields {
  /** When WhatsApp said the message left its servers. */
  wa_sent_at: Date | null;
  failed_at: Date | null;
  expired_at: Date | null;
  /** Meta's own message id, when a receipt carried it. */
  wamid: string;
  /** The provider's last status word, exactly as it wrote it. */
  provider_status: string;
  failure_code: string;
  /** The provider's own failure text — never a sentence we made up. */
  failure_reason: string;
  delivery_events: DeliveryEvent[];
  /** When AiSensy was last asked about this message, and what went wrong asking. */
  last_checked_at: Date | null;
  check_error: string;
}

export interface DeliveryFields extends DeliveryReceiptFields {
  delivered_at: Date | null;
  read_at: Date | null;
  replied_at: Date | null;
  /** How many times a person sent this message again from the console. */
  retry_count: number;
  /** The row this one is a retry of. */
  retry_of: Types.ObjectId | null;
  /** Set while a person's retry of this row is being sent, so a second press waits for it. */
  retrying_at: Date | null;
  /** Who pressed the button, for a message a person sent. Empty for the platform's own. */
  initiated_by_id: string;
  initiated_by_name: string;
  /** What AiSensy says it billed, when it says. Null is "not reported", never zero. */
  actual_cost: number | null;
  /** The values that filled the template's dynamic button links, as sent. Static links are never stored or rewritten. */
  button_values: { index: number; value: string }[];
}

const when = { type: Date, default: null };
const text = { type: String, default: '' };

const deliveryEventSchema = new Schema<DeliveryEvent>(
  {
    state: { type: String, enum: DELIVERY_STATES, required: true },
    at: { type: Date, required: true },
    source: { type: String, enum: DELIVERY_SOURCES, required: true },
    detail: text,
    webhook_id: text,
  },
  { _id: false }
);

/** The receipt fields, for a row that already has its own delivered/read/replied stamps. */
export const deliveryReceiptFieldsSchema = {
  wa_sent_at: when,
  failed_at: when,
  expired_at: when,
  wamid: text,
  provider_status: text,
  failure_code: text,
  failure_reason: text,
  delivery_events: { type: [deliveryEventSchema], default: [] },
  last_checked_at: when,
  check_error: text,
};

export const deliveryFieldsSchema = {
  ...deliveryReceiptFieldsSchema,
  delivered_at: when,
  read_at: when,
  replied_at: when,
  retry_count: { type: Number, default: 0, min: 0 },
  retry_of: { type: Schema.Types.ObjectId, default: null },
  retrying_at: when,
  initiated_by_id: text,
  initiated_by_name: text,
  actual_cost: { type: Number, default: null },
  button_values: {
    type: [new Schema({ index: { type: Number, required: true }, value: text }, { _id: false })],
    default: [],
  },
};
